-- Install only on the approved data destination, using its independently verified project binding.
begin;
set local search_path=pg_catalog;
-- Compare canonical structures on the same Postgres version, including CHECK expressions.
create temporary table installation (
 singleton boolean primary key default true check(singleton),
 agency text not null, project_ref text not null, unique(agency),
 check((agency,project_ref) in (
 ('alislah','qxuxaymcsrjpzjserwzd'),('srp','ubeopzisaiymwguqchvm'),
 ('thawabet','yuiwevtkskpnadgxshoz'),('mahmuda','pkvklrqjievifymscozs'),('ayman','xwrkcgiqbeksczvwqgux')))
) on commit drop;
do $installation$
declare
 marker regclass;
 expected regclass := 'pg_temp.installation'::regclass;
 drift boolean;
 fresh boolean := to_regnamespace('lead_inbox') is null;
begin
 if fresh then
   create schema lead_inbox;
   revoke all on schema lead_inbox from public;
   create table lead_inbox.installation (like pg_temp.installation including all);
   alter table lead_inbox.installation enable row level security;
   revoke all on lead_inbox.installation from public;
 end if;
 marker := to_regclass('lead_inbox.installation');
 if not exists (
   select from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where c.oid=marker and c.relkind='r' and c.relpersistence='p' and c.relrowsecurity
    and not c.relforcerowsecurity and not c.relispartition and not c.relhassubclass
    and c.reloftype=0 and c.reloptions is null and pg_get_userbyid(c.relowner)=current_user
    and pg_get_userbyid(n.nspowner)=current_user
 ) then raise exception 'Unexpected lead inbox installation structure'; end if;
 lock table lead_inbox.installation in share mode;
 with shape as (
   select r.id,
    (select jsonb_agg(jsonb_build_array(a.attname,a.atttypid,a.atttypmod,a.attcollation,
       a.attnotnull,a.attidentity,a.attgenerated,a.attinhcount,a.attislocal,pg_get_expr(d.adbin,d.adrelid))
       order by a.attnum) from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
       where a.attrelid=r.id and a.attnum>0 and not a.attisdropped) as columns,
    (select jsonb_agg(jsonb_build_array(k.conname,k.contype,k.convalidated,pg_get_constraintdef(k.oid))
       order by k.conname) from pg_constraint k where k.conrelid=r.id) as constraints,
    (select jsonb_agg(jsonb_build_array(ic.relname,i.indisvalid,i.indisready,i.indislive,i.indisunique,
       i.indisprimary,i.indisreplident,i.indisclustered,i.indnullsnotdistinct,ic.relam,i.indkey,i.indclass,
       i.indoption,i.indcollation,pg_get_expr(i.indexprs,i.indrelid),pg_get_expr(i.indpred,i.indrelid))
       order by ic.relname) from pg_index i join pg_class ic on ic.oid=i.indexrelid where i.indrelid=r.id) as indexes
   from unnest(array[marker,expected]) r(id)
 )
 select (a.columns,a.constraints,a.indexes) is distinct from (b.columns,b.constraints,b.indexes)
 into strict drift from shape a cross join shape b where a.id=marker and b.id=expected;
 if drift or exists(select from pg_policy where polrelid=marker)
    or exists(select from pg_trigger where tgrelid=marker and not tgisinternal)
    or exists(select from pg_rewrite where ev_class=marker)
    or exists(select from pg_inherits where inhrelid=marker)
 then raise exception 'Unexpected lead inbox installation structure'; end if;
 if exists (select from pg_class c cross join lateral aclexplode(c.relacl) g
     where c.oid=marker and c.relowner<>g.grantee and g.privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER'))
    or exists(select from pg_attribute a join pg_class c on c.oid=a.attrelid
      cross join lateral aclexplode(a.attacl) g where a.attrelid=marker and c.relowner<>g.grantee
      and g.privilege_type in ('INSERT','UPDATE'))
    or exists(select from pg_namespace n cross join lateral aclexplode(n.nspacl) g
      where n.nspname='lead_inbox' and n.nspowner<>g.grantee and g.privilege_type='CREATE')
 then raise exception 'Unexpected lead inbox installation write privilege'; end if;
 -- A fresh install retains the separate operator binding step.
 if not fresh and (select count(*) from lead_inbox.installation)<>1
 then raise exception 'Verified destination binding missing'; end if;
end $installation$;
-- Independently verified destination membership, keyed to the verified central subject.
create table lead_inbox.staff (
 agency text not null references lead_inbox.installation(agency), id text not null,
 central_subject uuid not null, access_until timestamptz not null, enabled boolean not null default false,
 primary key(agency,id),unique(agency,central_subject)
);
create table lead_inbox.assignment (
 account text not null check(account='1316430438228100'), conversation bigint not null,
 agency text not null,staff text not null,owner_version bigint not null check(owner_version>0),
 primary key(account,conversation),
 foreign key(agency,staff) references lead_inbox.staff(agency,id)
);
create table lead_inbox.message (
 account text not null, provider_event text not null, conversation bigint not null,
 occurred_at timestamptz not null, message_text text not null, message_type text not null,
 primary key(account,provider_event), foreign key(account,conversation) references lead_inbox.assignment
);
-- One durable in-app notification for an assignment, even after lost acknowledgements.
create table lead_inbox.notice (
 account text not null,conversation bigint not null,owner_version bigint not null,
 primary key(account,conversation,owner_version),
 foreign key(account,conversation) references lead_inbox.assignment
);
create table lead_inbox.reply_intent (
 account text not null,conversation bigint not null,request_id uuid not null,central_subject uuid not null,
 owner_version bigint not null,body text not null check(length(body) between 1 and 1900),
 primary key(account,conversation,request_id),foreign key(account,conversation) references lead_inbox.assignment
);

create function lead_inbox.receive(p_project text,p_agency text,p_account text,p_id bigint,p_staff text,
 p_version bigint,p_event text,p_at timestamptz,p_text text,p_type text) returns void
language plpgsql set search_path=pg_catalog,lead_inbox as $$
declare current_owner assignment%rowtype; previous message%rowtype;
begin
  if not exists(select 1 from installation where (project_ref,agency)=(p_project,p_agency)) then
    raise exception 'Destination binding mismatch'; end if;
  perform 1 from staff where agency=p_agency and id=p_staff and enabled and access_until>now() for share;
  if not found then raise exception 'Destination membership unverified'; end if;
  insert into assignment values(p_account,p_id,p_agency,p_staff,p_version) on conflict do nothing;
  select * into strict current_owner from assignment where account=p_account and conversation=p_id for share;
  if (current_owner.agency,current_owner.staff,current_owner.owner_version) is distinct from (p_agency,p_staff,p_version) then
    raise exception 'Conflicting owner'; end if;
  insert into message values(p_account,p_event,p_id,p_at,p_text,p_type) on conflict do nothing;
  if not found then
    select * into strict previous from message where account=p_account and provider_event=p_event;
    if (previous.conversation,previous.occurred_at,previous.message_text,previous.message_type)
      is distinct from (p_id,p_at,p_text,p_type) then raise exception 'Conflicting destination message'; end if;
  end if;
  insert into notice values(p_account,p_id,p_version) on conflict do nothing;
end $$;

create function lead_inbox.read_owned(p_subject uuid,p_agency text,p_id bigint,p_version bigint)
returns table(provider_event text,occurred_at timestamptz,body text,kind text)
language sql stable set search_path=pg_catalog,lead_inbox as $$
 select m.provider_event,m.occurred_at,m.message_text,m.message_type
 from assignment a join staff s on (s.agency,s.id)=(a.agency,a.staff)
 join message m on (m.account,m.conversation)=(a.account,a.conversation)
 where a.agency=p_agency and a.conversation=p_id and a.owner_version=p_version
 and s.enabled and s.access_until>now() and s.central_subject=p_subject
 order by m.occurred_at,m.provider_event
$$;

create function lead_inbox.request_reply(p_subject uuid,p_agency text,p_id bigint,p_version bigint,p_key uuid,p_body text)
returns void language plpgsql set search_path=pg_catalog,lead_inbox as $$
declare num text; prior reply_intent%rowtype;
begin
 select a.account into strict num from assignment a join staff s on (s.agency,s.id)=(a.agency,a.staff)
 where a.agency=p_agency and a.conversation=p_id and a.owner_version=p_version and s.enabled and s.access_until>now()
 and s.central_subject=p_subject for share of a,s;
 insert into reply_intent values(num,p_id,p_key,p_subject,p_version,p_body) on conflict do nothing;
 if not found then
   select * into strict prior from reply_intent where account=num and conversation=p_id and request_id=p_key;
   if (prior.central_subject,prior.owner_version,prior.body) is distinct from (p_subject,p_version,p_body)
     then raise exception 'Conflicting reply request'; end if;
 end if;
end $$;

alter table lead_inbox.staff enable row level security;
alter table lead_inbox.assignment enable row level security;
alter table lead_inbox.message enable row level security;
alter table lead_inbox.notice enable row level security;
alter table lead_inbox.reply_intent enable row level security;
revoke all on function lead_inbox.receive(text,text,text,bigint,text,bigint,text,timestamptz,text,text),
 lead_inbox.read_owned(uuid,text,bigint,bigint),lead_inbox.request_reply(uuid,text,bigint,bigint,uuid,text) from public;
commit;
