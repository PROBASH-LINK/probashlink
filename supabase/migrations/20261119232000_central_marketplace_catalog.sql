-- Central project. Public identity is independent from accepting assignments.
begin;
set local search_path = pg_catalog, lead_routing;

create table lead_routing.marketplace_profile (
  agency text primary key references lead_routing.agency(id),
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  registration text not null default '' check (length(registration) <= 80),
  kind text not null check (kind in ('recruiting','travel')),
  published boolean not null default false
);
create table lead_routing.marketplace_service (
  id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(id)<=80),
  campaign text not null check (length(btrim(campaign)) between 1 and 200),
  country text not null check (length(btrim(country)) between 1 and 80),
  work text not null check (length(btrim(work)) between 1 and 80),
  title_bn text not null check (length(btrim(title_bn)) between 1 and 180),
  title_en text not null check (length(btrim(title_en)) between 1 and 180),
  publication_source text not null check (length(btrim(publication_source)) between 1 and 500),
  published_at timestamptz,
  valid_until timestamptz check (valid_until > published_at)
);
create table lead_routing.marketplace_member (
  agency text not null,
  staff text not null,
  subject uuid not null references auth.users(id),
  role text not null check (role in ('admin','manager','staff')),
  active boolean not null default false,
  verified_until timestamptz not null,
  primary key (agency,staff),
  unique (agency,subject),
  foreign key (agency,staff) references lead_routing.staff(agency,id)
);
alter table lead_routing.marketplace_profile enable row level security;
alter table lead_routing.marketplace_service enable row level security;
alter table lead_routing.marketplace_member enable row level security;
revoke all on lead_routing.marketplace_profile, lead_routing.marketplace_service,
  lead_routing.marketplace_member from public, anon, authenticated, service_role;

-- No provisioned membership, service publication, receiving flag or credential is seeded.
lock table lead_routing.agency in share row exclusive mode;
with initial(id,seq) as (values ('alislah',1),('srp',2),('thawabet',3),('mahmuda',4),('ayman',5))
insert into lead_routing.agency(id,position)
 select id, (select coalesce(max(position),0) from lead_routing.agency)+seq from initial
 on conflict(id) do nothing;
insert into lead_routing.marketplace_profile(agency,display_name,registration,kind,published) values
 ('alislah','AL ISLAH INTERNATIONAL','RL-1628','recruiting',true),
 ('srp','SRP INTERNATIONAL','RL-33','recruiting',true),
 ('thawabet','THAWABET RECRUITING AGENCY','RL-1439','recruiting',true),
 ('mahmuda','MAHMUDA GLOBAL','','recruiting',true),
 ('ayman','FLY AYMAN','','travel',true);

create function lead_routing.marketplace_member_role(p_agency text,p_staff text,p_subject uuid)
returns text language sql stable security invoker set search_path='' as $$
 select m.role from lead_routing.marketplace_member m
 join lead_routing.staff s on (s.agency,s.id,s.auth_user_id)=(m.agency,m.staff,m.subject)
 join auth.users u on u.id=m.subject
 where (m.agency,m.staff,m.subject)=(p_agency,p_staff,p_subject)
   and m.active and s.active and not s.suspended and m.verified_until>statement_timestamp()
   and s.membership_verified_until>statement_timestamp()
   and u.confirmed_at is not null and u.deleted_at is null and u.is_anonymous is false
   and (u.banned_until is null or u.banned_until<=statement_timestamp())
$$;
revoke all on function lead_routing.marketplace_member_role(text,text,uuid) from public,anon,authenticated,service_role;
-- A signed-in user may list only their own currently verified tenant memberships.
create function public.app_marketplace_my_agencies() returns table(id text,name text,role text)
language sql stable security definer set search_path='' as $$
 select p.agency,p.display_name,m.role
 from lead_routing.marketplace_member m join lead_routing.marketplace_profile p on p.agency=m.agency
 where m.subject=auth.uid() and coalesce(auth.jwt()->>'aal','') in ('aal1','aal2')
   and app_private.session_is_active() is true
   and lead_routing.marketplace_member_role(m.agency,m.staff,auth.uid())=m.role
 order by p.display_name,p.agency
$$;
revoke all on function public.app_marketplace_my_agencies() from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_my_agencies() to authenticated;
-- Read-only team oversight. Staff retain inquiry-level access through their assigned inbox.
create function public.app_marketplace_agency_team(p_agency text)
returns table(staff text,member_role text,assigned_open bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists (select from public.app_marketplace_my_agencies() m
   where m.id=p_agency and m.role in ('admin','manager')) then
   raise exception 'AGENCY_TEAM_ACCESS_DENIED' using errcode='42501';
 end if;
 return query select m.staff,m.role,(select count(*) from lead_routing.conversation c
   where (c.agency,c.staff)=(m.agency,m.staff) and c.closed_at is null)
 from lead_routing.marketplace_member m
 where m.agency=p_agency and lead_routing.marketplace_member_role(m.agency,m.staff,m.subject)=m.role
 order by m.staff;
end $$;
revoke all on function public.app_marketplace_agency_team(text) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_agency_team(text) to authenticated;
create view lead_routing.published_services with (security_invoker=true) as
 select id,country,work,campaign,title_bn,title_en from lead_routing.marketplace_service
 where published_at<=statement_timestamp() and (valid_until is null or valid_until>statement_timestamp());
create view lead_routing.public_offers with (security_invoker=true) as
 select s.*,p.agency from lead_routing.published_services s
 join lead_routing.campaign_agency ca on ca.campaign=s.campaign and ca.enabled
 join lead_routing.marketplace_profile p on p.agency=ca.agency and p.published;
revoke all on lead_routing.published_services,lead_routing.public_offers from public,anon,authenticated,service_role;
-- Anonymous callers can only read these explicit, public fields. Intake resolves the campaign separately.
create function public.app_marketplace_catalog() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('agencies',coalesce((
   select jsonb_agg(jsonb_build_object('id',p.agency,'name',p.display_name,'registration',p.registration,
      'type',p.kind) order by a.position)
   from lead_routing.marketplace_profile p join lead_routing.agency a on a.id=p.agency where p.published
 ),'[]'::jsonb),'offerings',coalesce((
   select jsonb_agg(jsonb_build_object('serviceId',s.id,'agency',s.agency,'country',s.country,
       'work',s.work,'bn',s.title_bn,'en',s.title_en) order by s.id,s.agency)
   from lead_routing.public_offers s
 ),'[]'::jsonb))
$$;
revoke all on function public.app_marketplace_catalog() from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_catalog() to anon,authenticated;

create table lead_routing.marketplace_control (
  singleton boolean primary key check(singleton),
  registry_writes_enabled boolean not null default false
);
insert into lead_routing.marketplace_control(singleton) values(true);
create table lead_routing.marketplace_registry_audit (
  agency text primary key references lead_routing.marketplace_profile(agency),
  organization_id uuid not null,
  registered_by uuid not null,
  registered_at timestamptz not null default transaction_timestamp()
);
alter table lead_routing.marketplace_control enable row level security;
alter table lead_routing.marketplace_registry_audit enable row level security;
revoke all on lead_routing.marketplace_control, lead_routing.marketplace_registry_audit
 from public,anon,authenticated,service_role;

-- Existing Master authority and the database-bound organization must both match.
create function lead_routing.require_marketplace_master(p_org uuid) returns void
language plpgsql stable security invoker set search_path='' as $$
begin
 if auth.uid() is null or p_org is null or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2')
    or app_private.session_is_active() is not true or app_private.master_identity(auth.uid(),p_org) is not true
    or not exists(select from lead_routing.master_read_control where organization_id=p_org)
 then raise exception 'MASTER_ACCESS_DENIED' using errcode='42501'; end if;
end $$;
revoke all on function lead_routing.require_marketplace_master(uuid) from public,anon,authenticated,service_role;

create function public.app_master_marketplace_agencies(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform lead_routing.require_marketplace_master(p_org);
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',p.display_name,'published',p.published,
   'approved',a.approved,'receiving',a.receiving) order by a.position) from lead_routing.agency a
   left join lead_routing.marketplace_profile p on p.agency=a.id),'[]'::jsonb);
end $$;
create function public.app_register_marketplace_agency(p_org uuid,p_id text,p_name text,p_registration text,p_kind text,p_publish boolean)
returns text language plpgsql security definer set search_path='' as $$
declare existing lead_routing.marketplace_profile;
begin
 perform lead_routing.require_marketplace_master(p_org);
 if (select registry_writes_enabled from lead_routing.marketplace_control where singleton for share) is not true then
   raise exception 'REGISTRY_WRITES_DISABLED' using errcode='42501'; end if;
 if p_id is null or p_id !~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' or length(p_id)>60 or p_id in ('all','new','demo')
    or p_name is null or length(btrim(p_name)) not between 1 and 120
    or p_registration is null or length(p_registration)>80 or p_kind is null or p_kind not in ('recruiting','travel')
    or p_publish is null then raise exception 'INVALID_AGENCY' using errcode='22023'; end if;
 lock table lead_routing.agency in share row exclusive mode;
 select * into existing from lead_routing.marketplace_profile where agency=p_id;
 if found and (existing.display_name,existing.registration,existing.kind,existing.published)
    is not distinct from (btrim(p_name),btrim(p_registration),p_kind,p_publish) then return p_id; end if;
 if exists(select from lead_routing.agency where id=p_id) then
   raise exception 'AGENCY_ID_ALREADY_IN_USE' using errcode='23505'; end if;
 insert into lead_routing.agency(id,position)
   select p_id,coalesce(max(position),0)+1 from lead_routing.agency;
 insert into lead_routing.marketplace_profile values(p_id,btrim(p_name),btrim(p_registration),p_kind,p_publish);
 insert into lead_routing.marketplace_registry_audit(agency,organization_id,registered_by)
   values(p_id,p_org,auth.uid());
 return p_id;
end $$;
revoke all on function public.app_master_marketplace_agencies(uuid),
 public.app_register_marketplace_agency(uuid,text,text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_master_marketplace_agencies(uuid),
 public.app_register_marketplace_agency(uuid,text,text,text,text,boolean) to authenticated;
commit;
