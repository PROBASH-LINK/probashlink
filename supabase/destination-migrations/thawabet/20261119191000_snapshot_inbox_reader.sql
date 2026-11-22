-- Dormant, dedicated THAWABET reader. Installation grants no application identity,
-- selects no business rows, and does not modify the protected copy or native tables.
begin;
set local lock_timeout = '3s';
select thawabet_inbox_copy.assert_private();
do $guard$
begin
  if exists (select from pg_roles where rolname='thawabet_snapshot_reader')
     or to_regnamespace('thawabet_snapshot') is not null
     or to_regprocedure('public.thawabet_snapshot_readonly(uuid,text,text,text,jsonb)') is not null
     or exists (select from pg_publication where puballtables) then
    raise exception 'EXISTING_READER_OR_ALL_TABLE_PUBLICATION_REVIEW_REQUIRED';
  end if;
end $guard$;
create role thawabet_snapshot_reader nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant thawabet_snapshot_reader to postgres;
create schema thawabet_snapshot authorization postgres;
revoke all on schema thawabet_snapshot from public,anon,authenticated,service_role;
grant usage on schema thawabet_snapshot to thawabet_snapshot_reader;

create table thawabet_snapshot.release (
  batch_id uuid primary key references thawabet_inbox_copy.batch(id),
  manifest jsonb not null,
  ownership_sha256 text not null check(ownership_sha256 ~ '^[a-f0-9]{64}$'),
  source_as_of timestamptz,
  prepared_at timestamptz,
  check ((source_as_of is null)=(prepared_at is null)),
  -- Only one approved batch may serve. All bounds fail closed when absent/expired.
  enabled_until timestamptz check(enabled_until is null or (isfinite(enabled_until) and prepared_at is not null))
);
create unique index one_snapshot_reader on thawabet_snapshot.release ((true)) where enabled_until is not null;

-- Each proof is an operator-reviewed, batch-specific link from immutable physical
-- Staff ID and historical username to a unique, verified Central THAWABET subject.
-- A roster entry alone never creates such a link, and an owner link never grants login.
create table thawabet_snapshot.owner_identity (
  batch_id uuid not null references thawabet_snapshot.release,
  staff_id bigint not null check(staff_id>0),
  subject uuid not null,
  historical_username text collate "C" not null check(btrim(historical_username)<>''),
  evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
  valid_until timestamptz not null check(isfinite(valid_until)),
  primary key(batch_id,staff_id), unique(batch_id,subject), unique(batch_id,historical_username)
);
create table thawabet_snapshot.actor_grant (
  batch_id uuid not null references thawabet_snapshot.release,
  subject uuid not null,
  staff_id bigint not null check(staff_id>0),
  company_role text not null check(company_role in ('admin','staff')),
  display_username text not null check(btrim(display_username)<>''),
  approval_sha256 text not null check(approval_sha256 ~ '^[a-f0-9]{64}$'),
  valid_until timestamptz not null check(isfinite(valid_until)),
  primary key(batch_id,subject), unique(batch_id,staff_id)
);
-- Only whitelisted display fields from classified rows. The archive keeps full
-- historical payloads, rejected links and identifiers regardless of visibility.
create table thawabet_snapshot.item (
  batch_id uuid not null,
  kind text not null check(kind in ('leads','conversations','messages','lead_call_logs')),
  record_id text collate "C" not null,
  parent_id text collate "C",
  owner_subject uuid not null,
  author_subject uuid,
  sort_at timestamptz not null,
  display jsonb not null,
  primary key(batch_id,kind,record_id),
  foreign key(batch_id,owner_subject) references thawabet_snapshot.owner_identity(batch_id,subject),
  foreign key(batch_id,author_subject) references thawabet_snapshot.owner_identity(batch_id,subject)
);
create index snapshot_by_owner on thawabet_snapshot.item(batch_id,kind,owner_subject,sort_at desc,record_id desc);
create index snapshot_by_parent on thawabet_snapshot.item(batch_id,kind,parent_id,sort_at desc,record_id desc);
create index snapshot_by_time on thawabet_snapshot.item(batch_id,kind,sort_at desc,record_id desc);
alter table thawabet_snapshot.release enable row level security;
alter table thawabet_snapshot.actor_grant enable row level security;
alter table thawabet_snapshot.owner_identity enable row level security;
alter table thawabet_snapshot.item enable row level security;
alter table thawabet_snapshot.release force row level security;
alter table thawabet_snapshot.actor_grant force row level security;
alter table thawabet_snapshot.owner_identity force row level security;
alter table thawabet_snapshot.item force row level security;
-- These three historical chats changed ownership edges after the reviewed watermark.
-- Only their SHA-256 review markers are stored. Hold the whole subtree before
-- making any canonical exception on Central. This immutable reader is batch-specific.
create function thawabet_snapshot.held_chat(p_chat_id text) returns boolean
language sql immutable strict security invoker set search_path='' as $hold$
  select encode(sha256(convert_to('thawabet-read-20261119/' || p_chat_id,'UTF8')),'hex') in (
    '02e5f1b788942484d8cf8fae78275bad94cfc2cb264b6649dd307bbd7f63ee6f',
    '30f4d0c639463eec1db77b6d0123e2001150a64c9c6df4792c9009fdeb6e0984',
    'd1479981ce0c5c373228a1022276642c808fcfbed2e307574575efa499bb36c7'
  )
$hold$;
create policy live_release on thawabet_snapshot.release for select to thawabet_snapshot_reader
  using (prepared_at is not null and enabled_until>statement_timestamp());
create policy current_actor on thawabet_snapshot.actor_grant for select to thawabet_snapshot_reader
  using (subject=nullif(current_setting('thawabet_reader.subject',true),'')::uuid
    and valid_until>statement_timestamp());
create policy verified_owner on thawabet_snapshot.owner_identity for select to thawabet_snapshot_reader
  using (batch_id=nullif(current_setting('thawabet_reader.batch',true),'')::uuid and valid_until>statement_timestamp());
create policy authorized_item on thawabet_snapshot.item for select to thawabet_snapshot_reader
  using (batch_id=nullif(current_setting('thawabet_reader.batch',true),'')::uuid
    and (current_setting('thawabet_reader.scope',true)='admin'
         or owner_subject=nullif(current_setting('thawabet_reader.subject',true),'')::uuid)
    and case kind when 'conversations' then not thawabet_snapshot.held_chat(record_id)
      when 'messages' then not thawabet_snapshot.held_chat(parent_id) else true end
    and owner_subject in (select o.subject from thawabet_snapshot.owner_identity o)
    and (author_subject is null or author_subject in (select o.subject from thawabet_snapshot.owner_identity o)));
revoke all on all tables in schema thawabet_snapshot from public,anon,authenticated,service_role;
grant select on all tables in schema thawabet_snapshot to thawabet_snapshot_reader;

-- Once the projection exists, its digests and owner identities cannot be silently
-- re-attested against a newer source. Revoking/shortening an owner proof remains possible.
create function thawabet_snapshot.keep_reviewed_scope() returns trigger
language plpgsql security invoker set search_path='' as $immutable$
begin
  if tg_table_name='release' then
    if old.prepared_at is not null and (to_jsonb(old)-'enabled_until')<>(to_jsonb(new)-'enabled_until') then
      raise exception 'PREPARED_SNAPSHOT_IMMUTABLE'; end if;
  elsif exists(select from thawabet_snapshot.release where batch_id=old.batch_id and prepared_at is not null)
    and ((to_jsonb(old)-'valid_until')<>(to_jsonb(new)-'valid_until') or new.valid_until>old.valid_until) then
    raise exception 'PREPARED_OWNER_EVIDENCE_IMMUTABLE';
  end if;
  return new;
end $immutable$;
create trigger immutable_snapshot before update on thawabet_snapshot.release
  for each row execute function thawabet_snapshot.keep_reviewed_scope();
create trigger immutable_owner_evidence before update on thawabet_snapshot.owner_identity
  for each row execute function thawabet_snapshot.keep_reviewed_scope();

-- Source copy excluded files and media URLs. Do not re-expose attachments,
-- embedded URLs or token-bearing text via previews or history.
create function thawabet_snapshot.display_text(value text) returns text
language sql immutable security invoker set search_path='' as $$
  select case when value ~* '(https?[:/]|www[.]|/storage/v1/|data:|;base64,|bearer[[:space:]]|sb_secret_|eyJ[[:alnum:]_-]+[.]eyJ|((token|api[_-]?key|password|signature|credential|x-amz-signature)[=:]))'
    then '[Content withheld]' else value end
$$;
-- Compare the independent Central control with the staged graph AND reviewed
-- immutable subject mapping. Only the operator may calculate this digest.
create function thawabet_snapshot.reviewed_digest(p_batch uuid) returns text
language plpgsql stable security invoker set search_path='' as $digest$
declare result text;
begin
  perform thawabet_inbox_copy.assert_private();
  if not exists(select from thawabet_inbox_copy.checkpoint c join thawabet_inbox_copy.batch b on b.id=c.batch_id
    where c.singleton and b.complete and b.id=p_batch) then raise exception 'CURRENT_SEALED_BATCH_REQUIRED'; end if;
  with batch as (select p_batch id),
  rows as materialized (select r.* from thawabet_inbox_copy.record r join batch b on b.id=r.batch_id),
staff as (
  select r.record_id id,r.payload->>'username' username,encode(sha256(convert_to(o.subject::text,'UTF8')),'hex') subject_hash
  from rows r left join thawabet_snapshot.owner_identity o on o.batch_id=r.batch_id and o.staff_id::text=r.record_id
    and o.historical_username=r.payload->>'username' and o.valid_until>statement_timestamp()
  where r.kind='staff_refs'
), edges(kind,id,v) as (
  select 'L',record_id,jsonb_build_array(payload->>'assigned_to') from rows where kind='leads'
  union all select 'C',record_id,case when thawabet_snapshot.held_chat(record_id) then jsonb_build_array('WITHHELD'::text) else jsonb_build_array(payload->>'assigned_staff',payload->>'lead_id',payload->>'assignment_issue') end from rows where kind='conversations'
  union all select 'M',record_id,jsonb_build_array(payload->>'conversation_id') from rows where kind='messages'
  union all select 'H',record_id,jsonb_build_array(payload->>'lead_id',payload->>'staff_username',payload->>'actor_id') from rows where kind='lead_call_logs'
  union all select 'S',s.id,jsonb_build_array(s.username,s.subject_hash) from staff s where
    exists(select from rows r where r.kind in ('leads','conversations','lead_call_logs') and (r.kind<>'conversations' or not thawabet_snapshot.held_chat(r.record_id)) and
      (case r.kind when 'leads' then r.payload->>'assigned_to' when 'conversations' then r.payload->>'assigned_staff' else r.payload->>'staff_username' end) collate "C"=s.username collate "C")
    or exists(select from rows h where h.kind='lead_call_logs' and encode(sha256(convert_to(h.payload->>'actor_id','UTF8')),'hex')=s.subject_hash)
)
select encode(sha256(convert_to(string_agg(jsonb_build_array(kind,id,v)::text,E'\n' order by kind collate "C",id collate "C"),'UTF8')),'hex') into result
from edges;
  return result;
end $digest$;

-- Owner-only single-snapshot materialization. An externally reviewed manifest
-- is pinned when release is staged. Never advance automatically with checkpoint.
create function thawabet_snapshot.prepare(p_batch uuid) returns void
language plpgsql security invoker set search_path='' as $prepare$
declare
  release_row thawabet_snapshot.release%rowtype;
begin
  perform thawabet_inbox_copy.assert_private();
  select * into strict release_row from thawabet_snapshot.release where batch_id=p_batch for update;
  if not exists (select from thawabet_inbox_copy.checkpoint c join thawabet_inbox_copy.batch b on c.batch_id=b.id
     where c.singleton and b.id=p_batch and b.complete and b.manifest=release_row.manifest)
     or thawabet_inbox_copy.measured_manifest(p_batch) is distinct from release_row.manifest then
    raise exception 'RECONCILED_CURRENT_BATCH_REQUIRED';
  end if;
  if thawabet_snapshot.reviewed_digest(p_batch) is distinct from release_row.ownership_sha256 then
    raise exception 'CENTRAL_AND_DESTINATION_OWNERSHIP_DIFFER'; end if;
  if release_row.prepared_at is not null then return; end if;
  if not exists(select from thawabet_snapshot.owner_identity where batch_id=p_batch and valid_until>statement_timestamp())
    or exists(select from thawabet_snapshot.owner_identity o where o.batch_id=p_batch and
      (select count(*)=1 and bool_and(r.record_id=o.staff_id::text)
       from thawabet_inbox_copy.record r where r.batch_id=p_batch and r.kind='staff_refs'
       and r.payload->>'username'=o.historical_username) is not true) then
    raise exception 'VERIFIED_OWNER_ROSTER_REQUIRED';
  end if;

  insert into thawabet_snapshot.item
    select p_batch,r.kind,r.record_id,null,o.subject,null,(r.payload->>'created_at')::timestamptz,r.payload
    from thawabet_inbox_copy.record r join thawabet_snapshot.owner_identity o
      on o.batch_id=r.batch_id and o.historical_username=r.payload->>'assigned_to'
    where r.batch_id=p_batch and r.kind='leads' and o.valid_until>statement_timestamp();

  insert into thawabet_snapshot.item
    select p_batch,r.kind,r.record_id,r.payload->>'lead_id',o.subject,null,
      coalesce(r.payload->>'last_message_at',r.payload->>'created_at')::timestamptz,
      (r.payload - array['account_id','read_through','assignment_issue','assignment_source','last_message'])
        || jsonb_build_object('last_message',thawabet_snapshot.display_text(r.payload->>'last_message'),'is_ai_active',false)
    from thawabet_inbox_copy.record r join thawabet_snapshot.owner_identity o
      on o.batch_id=r.batch_id and o.historical_username=r.payload->>'assigned_staff'
    left join thawabet_snapshot.item l on l.batch_id=r.batch_id and l.kind='leads'
      and l.record_id=r.payload->>'lead_id' and l.owner_subject=o.subject
    where r.batch_id=p_batch and r.kind='conversations' and o.valid_until>statement_timestamp()
      and not thawabet_snapshot.held_chat(r.record_id)
      and nullif(btrim(r.payload->>'assignment_issue'),'') is null
      and (r.payload->>'lead_id' is null or l.record_id is not null);

  insert into thawabet_snapshot.item
    select p_batch,r.kind,r.record_id,c.record_id,c.owner_subject,null,(r.payload->>'created_at')::timestamptz,
      (r.payload - array['conversation_id','meta_message_id','content'])
        || jsonb_build_object('content',coalesce(thawabet_snapshot.display_text(r.payload->>'content'),''))
    from thawabet_inbox_copy.record r join thawabet_snapshot.item c
      on c.batch_id=r.batch_id and c.kind='conversations' and c.record_id=r.payload->>'conversation_id'
    where r.batch_id=p_batch and r.kind='messages';

  insert into thawabet_snapshot.item
    select p_batch,r.kind,r.record_id,l.record_id,l.owner_subject,author.subject,(r.payload->>'created_at')::timestamptz,
      (r.payload - array['actor_id','request_id','lead_id','note']) || jsonb_build_object('note',thawabet_snapshot.display_text(r.payload->>'note'))
    from thawabet_inbox_copy.record r join thawabet_snapshot.item l
      on l.batch_id=r.batch_id and l.kind='leads' and l.record_id=r.payload->>'lead_id'
    join thawabet_snapshot.owner_identity author on author.batch_id=r.batch_id
      and author.subject::text=r.payload->>'actor_id' and author.historical_username=r.payload->>'staff_username'
    where r.batch_id=p_batch and r.kind='lead_call_logs' and author.valid_until>statement_timestamp();
  update thawabet_snapshot.release set prepared_at=clock_timestamp(),
    source_as_of=(select b.source_as_of from thawabet_inbox_copy.batch b where b.id=p_batch) where batch_id=p_batch;
end $prepare$;

create function thawabet_snapshot.chat_page(f jsonb, actor_name text) returns jsonb
language plpgsql stable security invoker set search_path='' as $page$
declare
  lim integer:=coalesce((f->>'limit')::integer,100);
  cur jsonb:=f->'cursor';
  phrase text:=lower(coalesce(f->>'q',''));
  channel text:=coalesce(f->>'channel','all');
  tab text:=coalesce(f->>'inbox','all');
  staff text:=coalesce(f->>'staff','all');
  stage text:=coalesce(f->>'stage','all');
  scope_key text:=md5(jsonb_build_array(current_setting('thawabet_reader.batch'),current_setting('thawabet_reader.subject'),
    current_setting('thawabet_reader.scope'),phrase,channel,tab,staff,stage,lim)::text);
  ceiling timestamptz;
  result jsonb;
begin
  select source_as_of into strict ceiling from thawabet_snapshot.release where batch_id=current_setting('thawabet_reader.batch')::uuid;
  if lim not between 1 and 100 or length(phrase)>1900 or length(staff)>200
     or channel not in ('all','whatsapp','messenger','website','instagram')
     or tab not in ('all','unread','mine','unassigned','followup','closed')
     or stage not in ('all','New','Active','Waiting','Follow-up','Closed')
     or (cur is not null and (jsonb_typeof(cur)<>'object' or cur-array['at','id','key','v','ceiling']<>'{}'::jsonb
       or cur->'v' is distinct from '1'::jsonb or cur->>'key' is distinct from scope_key
       or (cur->>'ceiling')::timestamptz is distinct from ceiling or coalesce(cur->>'at','')='' or coalesce(cur->>'id','')='')) then
    raise exception 'INVALID_FILTER' using errcode='22023';
  end if;
  with visible as materialized (
    select record_id,sort_at,owner_subject,display,coalesce((display->>'unread_count')::integer,0) unread
    from thawabet_snapshot.item where kind='conversations'
  ), filtered as materialized (
    select * from visible where (channel='all' or lower(display->>'channel')=channel)
      and (staff='all' or display->>'assigned_staff'=staff)
      and stage in ('all','New')
      and (tab='all' or (tab='unread' and unread>0) or (tab='mine' and owner_subject=current_setting('thawabet_reader.subject')::uuid))
      and (phrase='' or strpos(lower(concat_ws(' ',display->>'contact_name',display->>'phone_number',display->>'last_message')),phrase)>0)
  ), candidates as materialized (
    select * from filtered where cur is null or (sort_at,record_id)<((cur->>'at')::timestamptz,(cur->>'id')::uuid::text)
    order by sort_at desc, record_id desc limit lim+1
  ), page_rows as (select * from candidates order by sort_at desc,record_id desc limit lim),
  totals as (
    select coalesce((select sum(unread) from visible),0) unread,
      count(*) filter (where display->>'status'='New') new_leads,
      count(*) filter (where display->>'status' in ('New','Contacted','Interested','Will Visit Office')
        and (display->>'next_followup_date')::date<(statement_timestamp() at time zone 'Asia/Dhaka')::date) overdue
    from thawabet_snapshot.item where kind='leads'
  )
  select jsonb_build_object('company','thawabet','rows',coalesce((select jsonb_agg(display order by sort_at desc,record_id desc) from page_rows),'[]'::jsonb),
    'selected',(select display from visible where record_id=(f->>'id')::uuid::text),
    'actor',jsonb_build_object('username',actor_name,'name',actor_name,'admin',current_setting('thawabet_reader.scope')='admin'),
    'draftScope',jsonb_build_object('company','thawabet','userId',current_setting('thawabet_reader.subject')),
    'eligible','[]'::jsonb,'controlsAvailable',false,
    'counts',jsonb_build_object('unread',t.unread,'newLeads',t.new_leads,'overdue',t.overdue,'groupUnread',0,'total',t.unread+t.new_leads+t.overdue),
    'page',jsonb_build_object('hasMore',(select count(*)>lim from candidates),'pageSize',lim,
      'nextCursor',case when (select count(*)>lim from candidates) then
        (select jsonb_build_object('at',sort_at,'id',record_id,'v',1,'key',scope_key,'ceiling',ceiling)::text from page_rows order by sort_at,record_id limit 1) end,
      'total',(select count(*) from filtered),'authorizedTotal',(select count(*) from visible),
      'staffOptions',coalesce((select jsonb_agg(name order by name) from (select distinct display->>'assigned_staff' name from visible) s),'[]'::jsonb),
      'summary',jsonb_build_object('unread',(select count(*) from visible where unread>0),'unassigned',0,'followup',0)))
    into result from totals t;
  return result;
end $page$;

create function thawabet_snapshot.lead_page(f jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $page$
declare
  id text:=(f->>'id')::bigint::text;
  page_index integer:=coalesce((f->>'page')::integer,0);
  tab text:=coalesce(f->>'status','all');
  phrase text:=lower(coalesce(f->>'search',''));
  country text:=coalesce(nullif(f->>'country',''),'All');
  today date:=(statement_timestamp() at time zone 'Asia/Dhaka')::date;
begin
  if page_index not between 0 and 100000 or length(phrase)>1900 or tab not in ('new','today','overdue','all')
    or (f ? 'view' and (f->>'view'<>'history' or id is null)) then
    raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  if f->>'view'='history' then
    return jsonb_build_object('company','thawabet','logs',coalesce((
      select jsonb_agg(display order by sort_at desc,record_id::bigint desc) from
      (select * from thawabet_snapshot.item where kind='lead_call_logs' and parent_id=id
       order by sort_at desc,record_id::bigint desc limit 100) logs),'[]'::jsonb));
  end if;
  return (
    with filtered as materialized (
      select record_id::bigint rid,sort_at,display,(display->>'next_followup_date')::date due
      from thawabet_snapshot.item where kind='leads' and case when id is not null then record_id=id else
        (tab='all' or (tab='new' and display->>'status'='New') or (tab='today' and display->>'status' not in ('Not Interested','Recycled')
          and (display->>'next_followup_date')::date=today) or (tab='overdue' and display->>'status' in ('New','Contacted','Interested','Will Visit Office')
          and (display->>'next_followup_date')::date<today))
        and (coalesce(f->>'lead_status','')='' or display->>'status'=f->>'lead_status')
        and (country='All' or lower(display->>'target_country')=lower(country))
        and (phrase='' or strpos(lower(concat_ws(' ',display->>'name',display->>'mobile',display->>'city')),phrase)>0) end
    ), selected as (
      select * from filtered order by case when tab='overdue' then due end,case when tab='overdue' then rid end,sort_at desc,rid desc
      limit 30 offset case when id is null then page_index*30 else 0 end
    )
    select jsonb_build_object('company','thawabet','today',today,'page',page_index,'total',(select count(*) from filtered),
      'rows',coalesce(jsonb_agg(display order by case when tab='overdue' then due end,case when tab='overdue' then rid end,sort_at desc,rid desc),'[]'::jsonb))
      from selected
  );
end $page$;

create function public.thawabet_snapshot_readonly(p_auth_user_id uuid,p_central_role text,p_central_staff text,p_operation text,p_arguments jsonb)
returns jsonb language plpgsql stable security definer set search_path=''
set thawabet_reader.subject='' set thawabet_reader.scope='' set thawabet_reader.batch='' as $reader$
declare
  grant_row thawabet_snapshot.actor_grant%rowtype;
  chat_id text:=(p_arguments->>'p_conversation_id')::uuid::text;
  lead_id text:=(p_arguments->>'p_lead_id')::bigint::text;
  before_at timestamptz:=(p_arguments->>'p_before')::timestamptz;
  before_id text:=(p_arguments->>'p_before_id')::uuid::text;
  selected_count integer;
  chat_result text;
  watermark jsonb;
begin
  if current_setting('transaction_read_only')<>'on' then raise exception 'READ_ONLY_TRANSACTION_REQUIRED' using errcode='25006'; end if;
  if p_auth_user_id is null or coalesce(p_central_role,'') not in ('admin','staff') or coalesce(p_central_staff,'') !~ '^[1-9][0-9]{0,15}$'
    or jsonb_typeof(p_arguments) is distinct from 'object'
    or (p_arguments ? 'p_auth_user_id' and (p_arguments->>'p_auth_user_id')::uuid is distinct from p_auth_user_id) then
    raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501'; end if;
  perform set_config('thawabet_reader.subject',p_auth_user_id::text,true);
  select g.* into grant_row from thawabet_snapshot.actor_grant g join thawabet_snapshot.release r using(batch_id)
    where g.subject=p_auth_user_id and g.staff_id::text=p_central_staff and g.company_role=p_central_role
      and r.ownership_sha256=p_arguments->>'p_ownership_sha256';
  if not found then raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501'; end if;
  perform set_config('thawabet_reader.batch',grant_row.batch_id::text,true);
  perform set_config('thawabet_reader.scope',grant_row.company_role,true);
  select jsonb_build_object('asOf',r.source_as_of) into watermark from thawabet_snapshot.release r where r.batch_id=grant_row.batch_id;
  if p_operation='company_chat_inbox_page' then return watermark || thawabet_snapshot.chat_page(coalesce(p_arguments->'p_data','{}'),grant_row.display_username);
  elsif p_operation='company_lead_inbox' then return watermark || thawabet_snapshot.lead_page(coalesce(p_arguments->'p_filters','{}'));
  elsif p_operation='company_workspace_overview' then
    return watermark || (select jsonb_build_object('company','thawabet','role',grant_row.company_role,'leads',count(*),
      'newLeads',count(*) filter(where display->>'status'='New')) from thawabet_snapshot.item where kind='leads');
  elsif p_operation='company_lead_conversation' then
    if p_arguments->'p_create' is distinct from 'false'::jsonb then raise exception 'READ_ONLY_LOOKUP_REQUIRED' using errcode='42501'; end if;
    if not exists(select from thawabet_snapshot.item where kind='leads' and record_id=lead_id) then
      raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501'; end if;
    -- Only use original explicit lead links. Never infer identity from a phone/name.
    select count(*),min(record_id) into selected_count,chat_result from thawabet_snapshot.item where kind='conversations' and parent_id=lead_id;
    if selected_count>1 then raise exception 'CONVERSATION_CONFLICT' using errcode='40001'; end if;
    return watermark || jsonb_build_object('company','thawabet','conversationId',chat_result);
  elsif p_operation not in ('company_chat_snapshot','company_chat_receipts','company_chat_context_extras') or p_operation is null then
    raise exception 'INVALID_READ_OPERATION' using errcode='22023';
  end if;
  if chat_id is null or not exists(select from thawabet_snapshot.item where kind='conversations' and record_id=chat_id) then
    raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501'; end if;
  if p_operation='company_chat_context_extras' then
    -- Context from unrelated chats or phone matches was outside the five copied classes.
    return watermark || jsonb_build_object('company','thawabet','conversationId',chat_id,'previousLeads','[]'::jsonb);
  elsif p_operation='company_chat_receipts' then
    if jsonb_typeof(p_arguments->'p_ids') is distinct from 'array' or jsonb_array_length(p_arguments->'p_ids') not between 1 and 100 then
      raise exception 'INVALID_FILTER' using errcode='22023'; end if;
    return watermark || (select jsonb_build_object('company','thawabet','conversationId',chat_id,'messages',coalesce(jsonb_agg(display order by sort_at,record_id),'[]'::jsonb))
      from thawabet_snapshot.item where kind='messages' and parent_id=chat_id and display->>'sender_type' in ('staff','ai','admin','agent','system')
        and record_id in (select value::uuid::text from jsonb_array_elements_text(p_arguments->'p_ids')));
  end if;
  if (before_at is null)<>(before_id is null) then raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  return watermark || (select jsonb_build_object('company','thawabet','conversationId',chat_id,'messages',coalesce(jsonb_agg(display order by sort_at desc,record_id desc),'[]'::jsonb))
    from (select display,sort_at,record_id from thawabet_snapshot.item
      where kind='messages' and parent_id=chat_id and (before_at is null or (sort_at,record_id)<(before_at,before_id))
      order by sort_at desc,record_id desc limit 100) page_rows);
end $reader$;
-- Restrict the definer to SELECT under FORCE RLS, including when the caller is
-- a BYPASSRLS service. The definer owns no schema, table, policy or other routine.
grant create on schema public to thawabet_snapshot_reader;
alter function public.thawabet_snapshot_readonly(uuid,text,text,text,jsonb) owner to thawabet_snapshot_reader;
revoke create on schema public from thawabet_snapshot_reader;
revoke all on all functions in schema thawabet_snapshot from public,anon,authenticated,service_role,thawabet_snapshot_reader;
grant execute on function thawabet_snapshot.chat_page(jsonb,text),thawabet_snapshot.lead_page(jsonb),thawabet_snapshot.held_chat(text) to thawabet_snapshot_reader;
revoke all on function public.thawabet_snapshot_readonly(uuid,text,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.thawabet_snapshot_readonly(uuid,text,text,text,jsonb) to service_role;
do $postflight$
declare role_name text;
begin
  foreach role_name in array array['anon','authenticated','service_role'] loop
    if has_schema_privilege(role_name,'thawabet_snapshot','USAGE')
       or pg_has_role(role_name,'thawabet_snapshot_reader','MEMBER')
       or exists(select from pg_class c where c.relnamespace='thawabet_snapshot'::regnamespace and c.relkind='r'
         and has_any_column_privilege(role_name,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')) then
      raise exception 'SNAPSHOT_PRIVILEGE_DRIFT';
    end if;
  end loop;
  if has_function_privilege('thawabet_snapshot_reader','thawabet_snapshot.reviewed_digest(uuid)','EXECUTE')
    or has_schema_privilege('thawabet_snapshot_reader','public','CREATE')
    or has_schema_privilege('thawabet_snapshot_reader','thawabet_inbox_copy','USAGE')
    or exists(select from pg_roles where rolname='thawabet_snapshot_reader' and (rolbypassrls or rolsuper or rolcanlogin))
    or (select count(*) from pg_policy p join pg_class c on c.oid=p.polrelid
        where c.relnamespace='thawabet_snapshot'::regnamespace)<>4
    or exists(select from pg_policy p join pg_class c on c.oid=p.polrelid where c.relnamespace='thawabet_snapshot'::regnamespace
       and (p.polcmd<>'r' or p.polroles<>array['thawabet_snapshot_reader'::regrole::oid]))
    or exists(select from pg_class c where c.relnamespace='thawabet_snapshot'::regnamespace and c.relkind='r'
      and (not c.relrowsecurity or not c.relforcerowsecurity or c.relowner='thawabet_snapshot_reader'::regrole)) then
    raise exception 'UNSAFE_SNAPSHOT_READER';
  end if;
end $postflight$;
select thawabet_inbox_copy.assert_private();
notify pgrst,'reload schema';
commit;
