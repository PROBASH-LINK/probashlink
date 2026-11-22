-- Reviewed Central authority for the immutable 2026-11-19 11:28:13.567768Z snapshot.
-- New rows with later creation timestamps belong to a later batch. A missing, backdated
-- or reparented historical row or a changed native ownership mapping alters the digest.
begin;
do $scope$
begin
  if current_user<>'postgres' or (select system_identifier::text from pg_control_system())<>'7699971176371556995'
    or to_regprocedure('public.app_thawabet_snapshot_ownership()') is not null
    or not exists(select from pg_policy where polname='thawabet_snapshot_confirmed_subject' and polrelid='auth.users'::regclass)
    or not has_column_privilege('thawabet_ownership_attestor','auth.users','id','SELECT')
    or exists(select from pg_class where oid=any(array['auth.users'::regclass,'thawabet.staff_list'::regclass,
       'thawabet_private.memberships'::regclass,'thawabet.leads'::regclass,'thawabet_private.conversations'::regclass,
       'thawabet_private.messages'::regclass,'thawabet_private.lead_call_logs'::regclass]) and not relrowsecurity)
    then raise exception 'CENTRAL_ROLE_POLICIES_OR_TARGET_REQUIRE_REVIEW'; end if;
end $scope$;

create function public.app_thawabet_snapshot_ownership() returns jsonb
language plpgsql stable security definer set search_path='' set timezone='UTC' as $attest$
declare
  actor uuid := auth.uid();
  actor_role text;
  staff_id_text text;
  fingerprint text;
  cutoff constant timestamptz := '2026-11-19T11:28:13.567768Z';
begin
  if actor is null then raise insufficient_privilege; end if;
  -- A request-bound native company subject with exactly one current staff linkage.
  with valid as (
    select m.staff_id,m.auth_user_id,m.access_role,count(*) over(partition by m.staff_id) staff_matches,
      count(*) over(partition by m.auth_user_id) subject_matches,count(*) over(partition by s.username collate "C") name_matches
    from thawabet_private.memberships m join thawabet.staff_list s on s.id=m.staff_id
    join auth.users u on u.id=m.auth_user_id where m.active and m.verified_at is not null
  )
  select access_role,staff_id::text into actor_role,staff_id_text from valid
   where auth_user_id=actor and staff_matches=1 and subject_matches=1 and name_matches=1
     and not exists(select from thawabet.staff_list s join thawabet.staff_list q on q.username collate "C"=s.username collate "C"
       and q.id<>s.id where s.id=valid.staff_id)
     and access_role in ('admin','staff');
  if actor_role is null then raise insufficient_privilege; end if;

  -- BEGIN canonical evidence (also used for operator comparison)
  with valid_subjects as materialized (
    select m.staff_id,m.auth_user_id,count(*) over(partition by m.staff_id) staff_matches,
      count(*) over(partition by m.auth_user_id) subject_matches
    from thawabet_private.memberships m join auth.users u on u.id=m.auth_user_id
    where m.active and m.verified_at is not null
  ), persons as materialized (
    select s.id::text id,s.username collate "C" username,
      case when count(*) over(partition by s.username collate "C")=1 then v.auth_user_id::text end subject
    from thawabet.staff_list s left join valid_subjects v on v.staff_id=s.id and v.staff_matches=1 and v.subject_matches=1
  ), lead_edges as materialized (
    select id::text id,assigned_to collate "C" owner from thawabet.leads where created_at<=cutoff or created_at is null
  ), chat_edges as materialized (
    select id::text id,assigned_staff collate "C" owner,lead_id::text parent,assignment_issue::text issue,public.thawabet_snapshot_held_chat(id::text) held from thawabet_private.conversations where created_at<=cutoff or created_at is null
  ), call_edges as materialized (
    select id::text id,staff_username collate "C" owner,lead_id::text parent,actor_id::text author from thawabet_private.lead_call_logs where created_at<=cutoff or created_at is null
  ), referenced_names as (
    select owner from lead_edges union select owner from chat_edges where not held union select owner from call_edges
  ), edges(kind,id,v) as (
    select 'L',id,jsonb_build_array(owner) from lead_edges
    union all select 'C',id,case when held then jsonb_build_array('WITHHELD'::text) else jsonb_build_array(owner,parent,issue) end from chat_edges
    union all select 'M',id::text,jsonb_build_array(conversation_id::text) from thawabet_private.messages where created_at<=cutoff or created_at is null
    union all select 'H',id,jsonb_build_array(parent,owner,author) from call_edges
    union all select 'S',p.id,jsonb_build_array(p.username,encode(sha256(convert_to(p.subject,'UTF8')),'hex'))
      from persons p where exists(select from referenced_names n where n.owner=p.username)
      or exists(select from call_edges h where h.author=p.subject)
  )
  select encode(sha256(convert_to(string_agg(jsonb_build_array(kind,id,v)::text,E'\n'
    order by kind collate "C",id collate "C"),'UTF8')),'hex') into fingerprint from edges;
  -- END canonical evidence
  if fingerprint is null then raise insufficient_privilege; end if;
  return jsonb_build_object('company','thawabet','role',actor_role,'staff_id',staff_id_text,'sha256',fingerprint);
end $attest$;
grant thawabet_ownership_attestor to postgres;
grant create on schema public to thawabet_ownership_attestor;
alter function public.app_thawabet_snapshot_ownership() owner to thawabet_ownership_attestor;
revoke create on schema public from thawabet_ownership_attestor;
revoke all on function public.app_thawabet_snapshot_ownership() from public,anon,authenticated,service_role;
grant execute on function public.app_thawabet_snapshot_ownership() to authenticated;
revoke thawabet_ownership_attestor from postgres;
commit;
