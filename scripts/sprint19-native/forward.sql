-- Sprint 19 local candidate. Four-eye review, isolated recovery and separate exact-file approval precede hosted use.
begin;
set local search_path=pg_catalog;
set local lock_timeout='3s';
set local statement_timeout='45s';

do $preflight$
declare dep record; obj oid;
begin
  if current_user <> 'postgres' or current_setting('server_version_num')::int / 10000 <> 17 then
    raise exception 'Native work candidate requires reviewed PG17 postgres context';
  end if;
  if to_regclass('lead_routing.marketplace_work_items') is not null or exists(
    select from pg_proc where pronamespace='public'::regnamespace and proname='app_marketplace_save_work') then
    raise exception 'Native work target already present; inspect its provenance' using errcode='55000';
  end if;
  if exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('app_private','public','lead_routing') and p.prokind='f' and
      (p.proname ~ '^s1[3-8]_' or p.prosrc ~* '\m(marketplace_work_items|app_marketplace_save_work)\M')) then
    raise exception 'Unreviewed existing consumer or dependent Sprint already installed' using errcode='55000';
  end if;
  for dep in select * from (values
    ('lead_routing.reply_inbox_staff(text)','230b5e306d80167a2715c09ec736ca6d',false),
    ('lead_routing.require_marketplace_writes()','fcda106eb6ea6ddf946022b2cc59d061',false),
    ('lead_routing.marketplace_work_visible(text,text,bigint)','466fbca7ed8df7662325e911baf88de6',false),
    ('lead_routing.marketplace_directory_staff()','6152b755ae5aa707e163de74b357f0cc',false),
    ('public.routing_my_scope(text,bigint,bigint)','debd9fcc6db92c1fd68d2dc177b3a3ab',true),
    ('public.app_marketplace_staff_scope(text,bigint,bigint)','d43512a06b49d41454b9ff2796b17d79',true),
    ('public.app_marketplace_set_followup(text,bigint,timestamptz,timestamptz)','88c7124ed1c944f617e2672cfce0c932',true),
    ('public.app_marketplace_work_inbox(text,text,text,text,text,bigint,bigint,boolean)','ae9e71d37fcb9bbb16b8cc7f93b82bd4',true),
    ('lead_routing.marketplace_communication_facts(bigint)','55ab19aae0cbc9b8257a9dcd025b29d0',false)
  ) pin(sig,hash,api) loop
    obj:=to_regprocedure(dep.sig);
    if not exists(select from pg_proc p where p.oid=obj and p.proowner='postgres'::regrole
      and md5(pg_get_functiondef(obj))=dep.hash and not has_function_privilege('anon',obj,'execute')
      and not has_function_privilege('service_role',obj,'execute') and has_function_privilege('authenticated',obj,'execute')=dep.api
      and not exists(select from aclexplode(coalesce(proacl,acldefault('f',proowner))) a where a.grantee<>proowner
        and (not dep.api or a.grantee<>'authenticated'::regrole or a.is_grantable))) then
      raise exception 'Unverified native work routine %',dep.sig using errcode='55000';
    end if;
  end loop;
  for dep in select * from (values
    ('audit','02de721dea9e0196c07576f3f6f8725c','f436ddd8b6d1923e6962272f5324512f'),
    ('marketplace_followup','b91d7c1e4ff8c1b9398683906c6d0f61','20f8284d0ed08329f9e989b7730c3889'),
    ('marketplace_inquiry_work','703ea939b46749e30938bc892ff1b0e3','f400cd7d2c2a172c0a98bb61cb41302b')
  ) pin(name,attrs,cons) loop
    obj:=to_regclass('lead_routing.'||dep.name);
    if (select md5(jsonb_agg(jsonb_build_array(a.attname,a.atttypid::regtype::text,a.attnotnull,a.attidentity,pg_get_expr(d.adbin,d.adrelid)) order by a.attnum)::text)
      from pg_attribute a left join pg_attrdef d on (d.adrelid,d.adnum)=(a.attrelid,a.attnum)
      where a.attrelid=obj and a.attnum>0 and not a.attisdropped) is distinct from dep.attrs
      or (select md5(jsonb_agg(pg_get_constraintdef(x.oid) order by pg_get_constraintdef(x.oid))::text) from pg_constraint x
      where x.conrelid=obj) is distinct from dep.cons then
      raise exception 'Native work shape, defaults or constraints changed: %',dep.name using errcode='55000';
    end if;
  end loop;
  -- Every supported assigned conversation must map to exactly one report row. Preserve older authorities if this changes.
  if exists(select from lead_routing.conversation c left join lead_routing.recorded_report_facts f
    on (f.id,f.agency,f.staff)=(c.id,c.agency,c.staff)
    where c.staff is not null and c.agency in ('alislah','srp','thawabet','mahmuda','ayman')
    group by c.id having count(f.id)<>1) then
    raise exception 'Native report assignment coverage changed' using errcode='55000';
  end if;
  for dep in select * from (values
    ('recorded_report_facts','535650a4addc8e7743a29e00eea9d1f1'),
    ('marketplace_assignment_details','e3a3c20b42840349228efcd189b953e6'),
    ('recorded_report_human_replies','ea375374cfb3990c4885aa366bb9ba93'),
    ('conversation',null),('audit',null),('marketplace_followup',null),('marketplace_inquiry_work',null),('marketplace_write_control',null)
  ) pin(name,hash) loop
    obj:=to_regclass('lead_routing.'||dep.name);
    if not exists(select from pg_class c where c.oid=obj and c.relowner='postgres'::regrole
      and not exists(select from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>c.relowner)
      and not exists(select from pg_attribute att cross join lateral aclexplode(att.attacl) a
        where att.attrelid=c.oid and att.attnum>0 and not att.attisdropped and a.grantee<>c.relowner)
      and case when dep.hash is null then c.relkind='r' and c.relrowsecurity else c.relkind='v'
        and c.reloptions=array['security_invoker=true'] and md5(pg_get_viewdef(c.oid))=dep.hash end) then
      raise exception 'Unverified native work relation %',dep.name using errcode='55000';
    end if;
  end loop;
  if exists(select from pg_trigger t where t.tgrelid in ('lead_routing.marketplace_inquiry_work'::regclass,
    'lead_routing.marketplace_followup'::regclass) and not t.tgisinternal)
    or (select array_agg(t.tgenabled::text||':'||md5(pg_get_triggerdef(t.oid))||':'||md5(pg_get_functiondef(t.tgfoid)) order by t.tgname)
        from pg_trigger t where t.tgrelid='lead_routing.audit'::regclass and not t.tgisinternal)
        is distinct from array['O:9c7ab0a176075604c38530f2b6700508:8b8ff18dbe1cab247b433b41342a5b3a']
    or (select array_agg(t.tgenabled::text||':'||md5(pg_get_triggerdef(t.oid))||':'||md5(pg_get_functiondef(t.tgfoid)) order by t.tgname)
        from pg_trigger t where t.tgrelid='lead_routing.conversation'::regclass and not t.tgisinternal)
        is distinct from array['O:f046d5850824b187ee8be70962d42f24:77e4d28620cc623b87ef2def54be3822'] then
    raise exception 'Unreviewed assignment, work, follow-up or audit trigger' using errcode='55000';
  end if;
end $preflight$;

-- Scope/status match Central's recorded Staff inbox. Work, note and revision belong to this assignment epoch.
-- Expose only Sprint columns. A prior assignment's legacy follow-up is never adopted on a new assignment.
create view lead_routing.marketplace_work_items with(security_invoker=true) as
select c.id,c.agency,c.staff,c.version,c.closed_at is null as open,f.channel,f.country,f.work,f.topic as topic_bn,
  facts.status,case when owned.followup_owned then f.followup_at end as followup,
  coalesce(w.note,'') as note,
  encode(sha256(convert_to(jsonb_build_array(c.id,c.agency,c.staff,c.version,w.revision,w.note,facts.status,
    extract(epoch from d.due_at),extract(epoch from d.changed_at),owned.followup_owned, f.handover_state,
    f.has_staff_reply,f.awaiting_reply,c.closed_at is null)::text,'UTF8')),'hex') as revision,
  f.last_customer_at as latest_customer_at,f.awaiting_reply,f.handover_state,f.is_completed as staff_completed,
  owned.followup_owned
from lead_routing.conversation c
join lead_routing.recorded_report_facts f on (f.id,f.agency,f.staff)=(c.id,c.agency,c.staff)
left join lead_routing.marketplace_inquiry_work w on (w.conversation,w.version,w.agency,w.staff)=(c.id,c.version,c.agency,c.staff)
left join lead_routing.marketplace_followup d on d.conversation=c.id
cross join lateral (select case when c.closed_at is not null then 'completed' when f.work_status is not null then f.work_status
  when f.has_staff_reply then 'in_progress' else 'new' end status) facts
cross join lateral (select d.conversation is null or ((d.agency,d.staff)=(c.agency,c.staff) and exists(
    select from lead_routing.audit a where (a.conversation,a.agency,a.staff,a.version)=(c.id,c.agency,c.staff,c.version)
      and (a.decision,a.actor,a.created_at)=('followup_scheduled',d.subject::text,d.changed_at))) as followup_owned) owned
where c.staff is not null and c.agency in ('alislah','srp','thawabet','mahmuda','ayman');

-- Private helper invoked by the permission-checked Sprint RPCs. Native actor and exact record checks run under every caller.
create function public.app_marketplace_save_work(p_agency text,p_id bigint,p_status text,p_due timestamptz,
  p_note text,p_expected text,p_version bigint)
returns jsonb language plpgsql security definer set search_path='' as $work$
declare owner_row lead_routing.conversation%rowtype; previous lead_routing.marketplace_work_items%rowtype;
  stored_due timestamptz; stored_work lead_routing.marketplace_inquiry_work%rowtype; actor uuid:=auth.uid();
begin
  perform lead_routing.require_marketplace_writes();
  p_note:=coalesce(p_note,'');
  if p_status is null or p_status not in ('new','in_progress','waiting_customer','completed') or length(p_note)>2000
    or p_expected is null or p_expected !~ '^[0-9a-f]{64}$' or p_version is null then
    raise exception 'INVALID_INQUIRY_WORK' using errcode='22023';
  end if;
  if actor is null or p_agency is null or p_agency not in ('alislah','ayman','mahmuda','srp','thawabet') then
    raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501';
  end if;
  perform from auth.users u where u.id=actor for share;
  perform from auth.sessions s where s.user_id=actor and s.id::text=auth.jwt()->>'session_id' for share;
  if not found then raise exception 'ACTIVE_SESSION_REQUIRED' using errcode='42501'; end if;
  perform from lead_routing.agency a where a.id=p_agency for share;
  perform from lead_routing.staff s where s.agency=p_agency and s.auth_user_id=actor for share;
  select c.* into owner_row from lead_routing.conversation c where c.id=p_id and c.agency=p_agency
    and c.closed_at is null and c.staff=lead_routing.reply_inbox_staff(p_agency) for update;
  if not found then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
  -- The directory mints eligibility from the original membership, CRM Staff and AL ISLAH organization rows.
  -- Lock matching rows, then re-read the same two native authorization authorities after any revocation waits.
  if p_agency='alislah' then
    perform from public.app_memberships m join public.app_organizations o on o.id=m.organization_id
      join public.staff_list s on s.id::text=m.legacy_id::text where m.user_id=actor and m.legacy_table='staff_list'
        and s.id::text=owner_row.staff for share of o,m,s;
  else
    execute format('select 1 from %I.memberships m join %I.staff_list s on s.id=m.staff_id
      where m.auth_user_id=$1 and s.id::text=$2 for share of m,s',p_agency||'_private',p_agency)
      using actor,owner_row.staff;
  end if;
  if lead_routing.reply_inbox_staff(p_agency) is distinct from owner_row.staff or not exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) s where
    (s.id,s.agency,s.staff,s.version)=(p_id::text,p_agency,owner_row.staff,owner_row.version::text)) then
    raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501';
  end if;
  if p_version<>owner_row.version then raise exception 'STALE_ASSIGNMENT' using errcode='40001'; end if;
  select w.* into stored_work from lead_routing.marketplace_inquiry_work w
    where (w.conversation,w.version)=(p_id,p_version) for update;
  select d.due_at into stored_due from lead_routing.marketplace_followup d where d.conversation=p_id for update;
  select w.* into strict previous from lead_routing.marketplace_work_items w
    where (w.id,w.agency,w.staff,w.version)=(p_id,p_agency,owner_row.staff,p_version);
  if not previous.followup_owned or exists(select from lead_routing.marketplace_inquiry_work w
      where (w.conversation,w.version)=(p_id,p_version) and (w.agency,w.staff)<>(p_agency,owner_row.staff)) then
    raise exception 'AMBIGUOUS_WORK_OWNER' using errcode='55000';
  end if;
  if p_status='completed' or (previous.status='completed' and p_due=stored_due) then p_due:=null; end if;
  if p_due is not null and previous.handover_state='resolved' then raise exception 'RESOLVED_FOLLOWUP' using errcode='55000'; end if;
  if (previous.status,previous.note,stored_due) is distinct from (p_status,p_note,p_due) then
    if previous.revision<>p_expected then raise exception 'STALE_INQUIRY_WORK' using errcode='40001'; end if;
    if (previous.status,previous.note) is distinct from (p_status,p_note) then
      insert into lead_routing.marketplace_inquiry_work(conversation,version,agency,staff,status,note,changed_by)
      values(p_id,p_version,p_agency,owner_row.staff,p_status,p_note,actor)
      on conflict(conversation,version) do update set status=excluded.status,note=excluded.note,
        revision=gen_random_uuid(),changed_by=excluded.changed_by
      where (marketplace_inquiry_work.agency,marketplace_inquiry_work.staff,marketplace_inquiry_work.revision,
        marketplace_inquiry_work.note,marketplace_inquiry_work.status)=
        (p_agency,owner_row.staff,stored_work.revision,stored_work.note,stored_work.status);
      if not found then raise exception 'STALE_INQUIRY_WORK' using errcode='40001'; end if;
      insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
        values(p_id,p_version,p_agency,owner_row.staff,'inquiry_work_updated',actor::text);
      if p_status='completed' and previous.status<>'completed' then
        insert into lead_routing.audit(conversation,version,agency,staff,decision,actor)
          values(p_id,p_version,p_agency,owner_row.staff,'inquiry_completed',actor::text);
      end if;
    end if;
    if stored_due is distinct from p_due then perform public.app_marketplace_set_followup(p_agency,p_id,stored_due,p_due); end if;
  end if;
  return (select jsonb_build_object('status',w.status,'followup',w.followup,'note',w.note,'revision',w.revision)
    from lead_routing.marketplace_work_items w where (w.id,w.agency,w.staff,w.version)=(p_id,p_agency,owner_row.staff,p_version));
end $work$;

revoke all on lead_routing.marketplace_work_items from public,anon,authenticated,service_role;
revoke all on function public.app_marketplace_save_work(text,bigint,text,timestamptz,text,text,bigint) from public,anon,authenticated,service_role;
comment on view lead_routing.marketplace_work_items is 'probashlink:sprint19:native-work:v1';
comment on function public.app_marketplace_save_work(text,bigint,text,timestamptz,text,text,bigint) is 'probashlink:sprint19:native-work:v1';
do $postcheck$
declare v oid:='lead_routing.marketplace_work_items'::regclass;
  f oid:='public.app_marketplace_save_work(text,bigint,text,timestamptz,text,text,bigint)'::regprocedure;
begin
  if md5(pg_get_viewdef(v))<>'3eb744bb4dd70ac35941508c674a1934'
    or md5(pg_get_functiondef(f))<>'fbe34f0a4923ae41b147268fbaf12a60'
    or exists(select from pg_class c, lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
      where c.oid=v and a.grantee<>c.relowner)
    or exists(select from pg_class c join pg_attribute att on att.attrelid=c.oid cross join lateral aclexplode(att.attacl) a
      where c.oid=v and att.attnum>0 and not att.attisdropped and a.grantee<>c.relowner)
    or exists(select from pg_proc p, lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
      where p.oid=f and a.grantee<>p.proowner) then
    raise exception 'Native work result differs from verified private definitions' using errcode='55000';
  end if;
end $postcheck$;
commit;
