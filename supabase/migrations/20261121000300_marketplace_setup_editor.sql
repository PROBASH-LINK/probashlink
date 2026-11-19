-- Master edits information topics and the availability of already-bound directory staff.
begin;
create table lead_routing.marketplace_setup_audit (
  id bigint generated always as identity primary key,
  organization_id uuid not null, actor uuid not null, changed_at timestamptz not null default now(),
  action text not null check(action in ('information_topic','staff_duty')),
  resource text not null, before_state jsonb not null, after_state jsonb not null
);
alter table lead_routing.marketplace_setup_audit enable row level security;
revoke all on lead_routing.marketplace_setup_audit from public,anon,authenticated,service_role;

create view lead_routing.information_setup with (security_invoker=true) as
 select s.id, jsonb_build_object('id',s.id,'country',s.country,'work',s.work,'bn',s.title_bn,'en',s.title_en,
    'publishedAt',s.published_at,'validUntil',s.valid_until,
    'published',coalesce(s.published_at<=statement_timestamp() and (s.valid_until is null or s.valid_until>statement_timestamp()),false),
    'agencies',coalesce((select jsonb_agg(c.agency order by c.agency) from lead_routing.campaign_agency c
       where c.campaign=s.campaign and c.enabled and c.agency in ('alislah','srp','thawabet','mahmuda','ayman')),'[]'::jsonb)) as config
 from lead_routing.marketplace_service s where s.opportunity_type='information' and s.campaign=s.id
   and not exists (select from lead_routing.marketplace_service other where other.campaign=s.campaign and other.id<>s.id);
create view lead_routing.staff_duty_setup with (security_invoker=true) as
 with names(agency,id,name) as (
   select 'alislah',r.id::text,to_jsonb(r)->>'name' from public.staff_list r union all
   select 'srp',r.id::text,to_jsonb(r)->>'name' from srp.staff_list r union all
   select 'thawabet',r.id::text,to_jsonb(r)->>'name' from thawabet.staff_list r union all
   select 'mahmuda',r.id::text,to_jsonb(r)->>'name' from mahmuda.staff_list r union all
   select 'ayman',r.id::text,to_jsonb(r)->>'name' from ayman.staff_list r)
 select s.agency,s.id, jsonb_build_object('agency',s.agency,'id',s.id,'name',nullif(btrim(n.name),''),
   'source',s.availability_source,
   'available',s.available,'start',case when s.availability_source='declared_duty' then lower(s.working_window) end,
   'end',case when s.availability_source='declared_duty' and isfinite(s.duty_until) then s.duty_until end) as config
 from lead_routing.staff s join lead_routing.marketplace_directory_staff() d on
   (d.agency,d.staff,d.subject)=(s.agency,s.id,s.auth_user_id)
 join names n on (n.agency,n.id)=(s.agency,s.id)
 where s.central_directory_member and s.staff_role='Staff' and s.active and s.agency in ('alislah','srp','thawabet','mahmuda','ayman');
revoke all on lead_routing.information_setup,lead_routing.staff_duty_setup from public,anon,authenticated,service_role;
create function lead_routing.setup_with_revision(config jsonb) returns jsonb language sql immutable strict
set search_path='' as $$
 select config||jsonb_build_object('revision',encode(sha256(convert_to(config::text,'UTF8')),'hex'))
$$;
revoke all on function lead_routing.setup_with_revision(jsonb) from public,anon,authenticated,service_role;

create function public.app_master_communication_setup(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
begin
 perform lead_routing.require_marketplace_master(p_org);
 return jsonb_build_object(
   'agencies',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',p.display_name) order by a.position),'[]')
      from lead_routing.agency a join lead_routing.marketplace_profile p on p.agency=a.id
      where a.id in ('alislah','srp','thawabet','mahmuda','ayman')),
   'topics',(select coalesce(jsonb_agg(lead_routing.setup_with_revision(t.config) order by t.config->>'country',t.config->>'en',t.id),'[]')
      from lead_routing.information_setup t),
   'staff',(select coalesce(jsonb_agg(lead_routing.setup_with_revision(s.config) order by s.agency,s.id),'[]') from lead_routing.staff_duty_setup s));
end $$;

create function public.app_master_edit_information_topic(p_org uuid,p_id text,p_expected text,p_bn text,p_en text,p_published boolean,p_agencies text[])
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare initial jsonb; refreshed jsonb; target lead_routing.marketplace_service; selected text[];
begin
 perform lead_routing.require_marketplace_master(p_org);
 perform lead_routing.require_marketplace_writes();
 if p_expected is null or p_published is null or p_agencies is null or cardinality(p_agencies)>5
   or coalesce(length(btrim(p_bn)),0) not between 1 and 180 or coalesce(length(btrim(p_en)),0) not between 1 and 180
   or p_en ~ '[[:cntrl:]]' or p_bn ~ '[[:cntrl:]]' or exists(select from unnest(p_agencies) a
    where a is null or a not in ('alislah','srp','thawabet','mahmuda','ayman') or not exists(select from lead_routing.marketplace_profile where agency=a))
 then raise exception 'INVALID_INFORMATION_TOPIC' using errcode='22023'; end if;
 select coalesce(array_agg(distinct a order by a),array[]::text[]) into selected from unnest(p_agencies) a;
 if cardinality(selected)<>cardinality(p_agencies) then raise exception 'DUPLICATE_AGENCY' using errcode='22023'; end if;
 select * into strict target from lead_routing.marketplace_service where id=p_id and opportunity_type='information' for update;
 perform from lead_routing.campaign_agency where campaign=target.campaign for update;
 select config into strict initial from lead_routing.information_setup where id=p_id;
 if (initial->>'bn',initial->>'en',(initial->>'published')::boolean,initial->'agencies')
   is not distinct from (btrim(p_bn),btrim(p_en),p_published,to_jsonb(selected)) then return lead_routing.setup_with_revision(initial); end if;
 if lead_routing.setup_with_revision(initial)->>'revision'<>p_expected then raise exception 'STALE_SETUP' using errcode='40001'; end if;
 if p_published and target.valid_until<=statement_timestamp() then raise exception 'TOPIC_PUBLICATION_EXPIRED' using errcode='22023'; end if;
 update lead_routing.marketplace_service set title_bn=btrim(p_bn),title_en=btrim(p_en),
   published_at=case when p_published=(initial->>'published')::boolean then published_at
      when p_published then statement_timestamp() else null end where id=p_id;
 update lead_routing.campaign_agency set enabled=false where campaign=target.campaign and enabled
    and agency in ('alislah','srp','thawabet','mahmuda','ayman') and not (agency=any(selected));
 insert into lead_routing.campaign_agency(campaign,agency,enabled)
    select target.campaign,a,true from unnest(selected) a on conflict(campaign,agency) do update set enabled=true;
 select config into strict refreshed from lead_routing.information_setup where id=p_id;
 insert into lead_routing.marketplace_setup_audit(organization_id,actor,action,resource,before_state,after_state)
   values(p_org,auth.uid(),'information_topic',p_id,initial,refreshed);
 return lead_routing.setup_with_revision(refreshed);
exception when no_data_found then raise exception 'INFORMATION_TOPIC_REQUIRED' using errcode='22023';
end $$;

create function public.app_master_edit_communication_duty(p_org uuid,p_agency text,p_staff text,p_expected text,p_source text,
 p_available boolean,p_start timestamptz,p_end timestamptz) returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare initial jsonb; refreshed jsonb;
begin
 perform lead_routing.require_marketplace_master(p_org);
 perform lead_routing.require_marketplace_writes();
 if p_expected is null or p_available is null or p_source is null or p_source not in ('declared_duty','live_crm')
   or (p_source='live_crm' and (p_start is not null or p_end is not null))
   or ((p_start is null)<>(p_end is null)) or (p_start is not null and (not isfinite(p_start) or not isfinite(p_end) or p_end<=p_start))
   or (p_source='declared_duty' and p_available and (p_end is null or p_end<=statement_timestamp()))
 then raise exception 'INVALID_DUTY' using errcode='22023'; end if;
 perform from lead_routing.staff s where (s.agency,s.id)=(p_agency,p_staff) for update;
 select config into strict initial from lead_routing.staff_duty_setup where (agency,id)=(p_agency,p_staff);
 if (initial->>'source',(initial->>'available')::boolean,(initial->>'start')::timestamptz,(initial->>'end')::timestamptz)
   is not distinct from (p_source,p_available,p_start,p_end) then return lead_routing.setup_with_revision(initial); end if;
 if lead_routing.setup_with_revision(initial)->>'revision'<>p_expected then raise exception 'STALE_SETUP' using errcode='40001'; end if;
 update lead_routing.staff set availability_source=p_source,available=p_available,duty_until=p_end,
    working_window=case when p_start is not null then tstzrange(p_start,p_end,'[)') end where (agency,id)=(p_agency,p_staff);
 select config into strict refreshed from lead_routing.staff_duty_setup where (agency,id)=(p_agency,p_staff);
 insert into lead_routing.marketplace_setup_audit(organization_id,actor,action,resource,before_state,after_state)
   values(p_org,auth.uid(),'staff_duty',p_agency||'/'||p_staff,initial,refreshed);
 return lead_routing.setup_with_revision(refreshed);
exception when no_data_found then raise exception 'VERIFIED_STAFF_REQUIRED' using errcode='42501';
end $$;
revoke all on function public.app_master_communication_setup(uuid),
 public.app_master_edit_information_topic(uuid,text,text,text,text,boolean,text[]),
 public.app_master_edit_communication_duty(uuid,text,text,text,text,boolean,timestamptz,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.app_master_communication_setup(uuid),
 public.app_master_edit_information_topic(uuid,text,text,text,text,boolean,text[]),
 public.app_master_edit_communication_duty(uuid,text,text,text,text,boolean,timestamptz,timestamptz) to authenticated;
commit;
