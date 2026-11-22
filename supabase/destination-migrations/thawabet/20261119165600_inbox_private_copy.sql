-- Owner-only historical copies. No native or application tables are populated.
-- Single-install DDL. An existing schema requires independent catalog verification.
begin;
set local lock_timeout = '3s';
do $scope$
begin
  if current_user <> 'postgres'
    or (select system_identifier::text from pg_control_system()) <> '7706653922824905954'
    or (select count(*) from lead_inbox.installation) <> 1
    or not exists(select from lead_inbox.installation where singleton and agency='thawabet'
                  and project_ref='yuiwevtkskpnadgxshoz')
    then raise exception 'THAWABET_PRIVATE_COPY_WRONG_DESTINATION'; end if;
  if to_regnamespace('thawabet_inbox_copy') is not null then
    raise exception 'EXISTING_STAGE_VERIFY_CATALOG_BEFORE_REUSE'; end if;
  if exists(select from pg_publication where puballtables and pubname='supabase_realtime') then
    raise exception 'APPLICATION_REALTIME_ALL_TABLES'; end if;
end $scope$;

create schema thawabet_inbox_copy authorization postgres;
revoke all on schema thawabet_inbox_copy from public,anon,authenticated,service_role;

create table thawabet_inbox_copy.batch (
  id uuid primary key,
  source_snapshot text not null check(length(source_snapshot) between 1 and 4096),
  source_as_of timestamptz not null,
  manifest jsonb not null,
  complete boolean not null default false,
  finished_at timestamptz,
  check (complete = (finished_at is not null))
);
create table thawabet_inbox_copy.record (
  batch_id uuid not null references thawabet_inbox_copy.batch(id),
  kind text not null check (kind in ('staff_refs','leads','conversations','messages','lead_call_logs')),
  record_id text collate "C" not null,
  payload jsonb not null,
  primary key(batch_id,kind,record_id),
  check (jsonb_typeof(payload)='object' and payload->>'id' is not null and record_id=payload->>'id')
);
create table thawabet_inbox_copy.checkpoint (
  singleton boolean primary key check(singleton),
  batch_id uuid references thawabet_inbox_copy.batch(id)
);
insert into thawabet_inbox_copy.checkpoint values(true,null);
alter table thawabet_inbox_copy.batch enable row level security;
alter table thawabet_inbox_copy.record enable row level security;
alter table thawabet_inbox_copy.checkpoint enable row level security;

create function thawabet_inbox_copy.columns_for(p_kind text)
returns text[] language sql immutable security invoker set search_path = '' as $columns$
  select case p_kind
    when 'staff_refs' then array['id','username']
    when 'leads' then array['id','name','mobile','city','assigned_to','status','source','created_at','trade','next_followup_date','target_country']
    when 'conversations' then array['id','channel','account_id','phone_number','contact_name','contact_type','last_message','last_message_at','unread_count','assigned_staff','assigned_at','assignment_source','assignment_issue','lead_id','last_customer_message_at','created_at','updated_at','read_through']
    when 'messages' then array['id','conversation_id','sender_type','sender_name','message_type','content','status','meta_message_id','delivery_error_code','provider_status_at','created_at']
    when 'lead_call_logs' then array['id','lead_id','staff_username','actor_id','request_id','duration_seconds','call_status','note','next_followup_date','country','created_at','visit_date']
  end
$columns$;

-- Used by both the inert CSV landing table and owner-initiated processing.
create function thawabet_inbox_copy.valid_page(p_kind text,p_rows jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $validate$
declare cols text[] := thawabet_inbox_copy.columns_for(p_kind);
begin
  if cols is null or jsonb_typeof(p_rows) is distinct from 'array' then return false; end if;
  if jsonb_array_length(p_rows)>1000 or octet_length(p_rows::text)>16000000 then return false; end if;
  if exists(select from jsonb_array_elements(p_rows) r where jsonb_typeof(r)<>'object') then return false; end if;
  return not exists(select from jsonb_array_elements(p_rows) r where not (r ?& cols) or r - cols <> '{}'::jsonb
      or exists(select from jsonb_each(r) f where jsonb_typeof(f.value) in ('object','array'))
      or case when p_kind in ('messages','conversations') then
           coalesce(r->>'id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         else coalesce(r->>'id','') !~ '^[1-9][0-9]{0,18}$' end)
    and not exists(select from jsonb_array_elements(p_rows) r group by r->>'id' having count(*)>1);
end $validate$;

create table thawabet_inbox_copy.incoming_page (
  batch_id uuid not null references thawabet_inbox_copy.batch(id),
  kind text not null check(kind in ('staff_refs','leads','conversations','messages','lead_call_logs')),
  page_ordinal integer not null check(page_ordinal >= 0),
  rows jsonb not null check(thawabet_inbox_copy.valid_page(kind,rows) and jsonb_array_length(rows)>0),
  drained_at timestamptz,
  primary key(batch_id,kind,page_ordinal)
);
alter table thawabet_inbox_copy.incoming_page enable row level security;

create function thawabet_inbox_copy.assert_private()
returns void language plpgsql stable security invoker set search_path='' as $scope$
declare operator_name text;
begin
  if current_user <> 'postgres'
    or (select system_identifier::text from pg_control_system()) <> '7706653922824905954'
    or (select count(*) from lead_inbox.installation) <> 1
    or not exists(select from lead_inbox.installation where singleton and agency='thawabet' and project_ref='yuiwevtkskpnadgxshoz')
    or exists(select from pg_publication p where p.pubname='supabase_realtime' and
       (p.puballtables or exists(select from pg_publication_tables t where t.pubname=p.pubname and t.schemaname='thawabet_inbox_copy')))
    or exists(select from pg_class c where c.relnamespace='thawabet_inbox_copy'::regnamespace and c.relkind='r'
       and (not c.relrowsecurity or c.relowner <> 'postgres'::regrole))
    or exists(select from pg_trigger t join pg_class c on c.oid=t.tgrelid where not t.tgisinternal
       and c.relnamespace='thawabet_inbox_copy'::regnamespace)
    or exists(select from pg_namespace n where n.oid='thawabet_inbox_copy'::regnamespace and n.nspowner<>'postgres'::regrole)
    or exists(select from pg_proc p where p.pronamespace='thawabet_inbox_copy'::regnamespace
       and (p.prosecdef or p.proowner<>'postgres'::regrole))
    then raise exception 'PRIVATE_STAGE_NOT_VERIFIED'; end if;
  foreach operator_name in array array['anon','authenticated','service_role'] loop
    if has_schema_privilege(operator_name,'thawabet_inbox_copy','USAGE')
      or exists(select from pg_class c where c.relnamespace='thawabet_inbox_copy'::regnamespace and c.relkind='r'
         and has_table_privilege(operator_name,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES'))
      or exists(select from pg_proc p where p.pronamespace='thawabet_inbox_copy'::regnamespace
         and has_function_privilege(operator_name,p.oid,'execute'))
      then raise exception 'PRIVATE_STAGE_PRIVILEGES_CHANGED'; end if;
  end loop;
  if exists (
    with object_acls as (
      select coalesce(n.nspacl,acldefault('n',n.nspowner)) as acl from pg_namespace n
      where n.oid='thawabet_inbox_copy'::regnamespace
      union all select coalesce(c.relacl,acldefault('r',c.relowner)) from pg_class c
      where c.relnamespace='thawabet_inbox_copy'::regnamespace and c.relkind='r'
      union all select coalesce(p.proacl,acldefault('f',p.proowner)) from pg_proc p
      where p.pronamespace='thawabet_inbox_copy'::regnamespace
    ) select from object_acls a cross join lateral aclexplode(a.acl) e where e.grantee<>'postgres'::regrole
  ) then raise exception 'PRIVATE_STAGE_PRIVILEGES_CHANGED'; end if;
end $scope$;

create function thawabet_inbox_copy.begin_batch(p_batch uuid,p_source_system text,p_snapshot text,p_as_of timestamptz,p_manifest jsonb)
returns void language plpgsql security invoker set search_path='' as $start$
declare k text; entry jsonb;
  classes constant text[] := array['staff_refs','leads','conversations','messages','lead_call_logs'];
begin
  perform thawabet_inbox_copy.assert_private();
  if p_source_system is distinct from '7699971176371556995' or p_batch is null
    or p_snapshot is null or btrim(p_snapshot)='' or length(p_snapshot)>4096 or p_as_of is null
    or jsonb_typeof(p_manifest) is distinct from 'object' or not (p_manifest ?& classes) or (p_manifest - classes) <> '{}'::jsonb
    then raise exception 'INVALID_SOURCE_MANIFEST'; end if;
  foreach k in array classes loop
    entry:=p_manifest->k;
    if jsonb_typeof(entry) is distinct from 'object' or not (entry ?& array['count','sha256'])
      or (entry - array['count','sha256']) <> '{}'::jsonb
      or jsonb_typeof(entry->'count') is distinct from 'number' or (entry->>'count') !~ '^(0|[1-9][0-9]{0,12})$'
      or jsonb_typeof(entry->'sha256') is distinct from 'string' or (entry->>'sha256') !~ '^[0-9a-f]{64}$'
      then raise exception 'INVALID_CLASS_MANIFEST'; end if;
  end loop;
  insert into thawabet_inbox_copy.batch(id,source_snapshot,source_as_of,manifest) values(p_batch,p_snapshot,p_as_of,p_manifest)
    on conflict(id) do nothing;
  perform from thawabet_inbox_copy.batch where id=p_batch and source_snapshot=p_snapshot and source_as_of=p_as_of and manifest=p_manifest;
  if not found then raise exception 'BATCH_REPLAY_CONFLICT'; end if;
end $start$;

-- JSON is a transport representation. Every row must contain exactly the fields of
-- its class. Nested records, blobs, unprojected columns and alternate actors are rejected.
create function thawabet_inbox_copy.load_page(p_batch uuid,p_kind text,p_rows jsonb)
returns bigint language plpgsql security invoker set search_path='' as $ingest$
declare
  cols text[] := thawabet_inbox_copy.columns_for(p_kind); closed boolean; inserted bigint; expected bigint;
begin
  perform thawabet_inbox_copy.assert_private();
  if cols is null or jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'INVALID_COPY_PAGE'; end if;
  if jsonb_array_length(p_rows)>1000 or octet_length(p_rows::text)>16000000 then raise exception 'SUBDIVIDE_COPY_PAGE'; end if;
  select complete,(manifest->p_kind->>'count')::bigint into closed,expected from thawabet_inbox_copy.batch where id=p_batch for update;
  if not found then raise exception 'UNKNOWN_COPY_BATCH'; end if;
  if not thawabet_inbox_copy.valid_page(p_kind,p_rows) then raise exception 'COPY_PROJECTION_MISMATCH'; end if;
  if exists(select from jsonb_array_elements(p_rows) r left join thawabet_inbox_copy.record s
    on (s.batch_id,s.kind,s.record_id)=(p_batch,p_kind,r->>'id')
    where (s.batch_id is not null and s.payload<>r) or (closed and s.batch_id is null))
    then raise exception 'IMMUTABLE_SNAPSHOT_REPLAY_CONFLICT'; end if;
  if closed then return 0; end if;
  insert into thawabet_inbox_copy.record(batch_id,kind,record_id,payload)
    select p_batch,p_kind,r->>'id',r from jsonb_array_elements(p_rows) r on conflict do nothing;
  get diagnostics inserted = row_count;
  if (select count(*) from thawabet_inbox_copy.record where batch_id=p_batch and kind=p_kind)>expected then
    raise exception 'SOURCE_COUNT_EXCEEDED'; end if;
  return inserted;
end $ingest$;

-- Compare independently captured source page SHA-256 before repeating a CSV import.
-- A duplicate plain INSERT is a uniqueness error. This check distinguishes a
-- byte-equivalent replay from a conflicting page without returning the payload.
create function thawabet_inbox_copy.page_state(p_batch uuid,p_kind text,p_ordinal integer,p_sha256 text)
returns text language plpgsql stable security invoker set search_path='' as $state$
declare actual text; done boolean;
begin
  perform thawabet_inbox_copy.assert_private();
  if p_batch is null or thawabet_inbox_copy.columns_for(p_kind) is null or p_ordinal is null or p_ordinal<0
     or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'INVALID_PAGE_COMPARISON'; end if;
  select encode(sha256(convert_to(rows::text,'UTF8')),'hex'),drained_at is not null into actual,done
    from thawabet_inbox_copy.incoming_page where batch_id=p_batch and kind=p_kind and page_ordinal=p_ordinal;
  if not found then return 'missing'; end if;
  if actual<>p_sha256 then raise exception 'CSV_PAGE_CONTENT_CONFLICT'; end if;
  return case when done then 'identical_drained' else 'identical_pending' end;
end $state$;

-- Only the database owner starts the drain after reconciling uploaded page digests.
-- A failed transaction leaves both the received page and its prior status intact.
create function thawabet_inbox_copy.drain_pages(p_batch uuid,p_limit integer default 16)
returns integer language plpgsql security invoker set search_path='' as $drain$
declare page thawabet_inbox_copy.incoming_page%rowtype; processed integer:=0;
begin
  perform thawabet_inbox_copy.assert_private();
  if p_limit is null or p_limit not between 1 and 100 then raise exception 'INVALID_DRAIN_LIMIT'; end if;
  perform from thawabet_inbox_copy.batch where id=p_batch for update;
  if not found then raise exception 'UNKNOWN_COPY_BATCH'; end if;
  for page in select * from thawabet_inbox_copy.incoming_page where batch_id=p_batch and drained_at is null
    order by kind,page_ordinal limit p_limit for update loop
    perform thawabet_inbox_copy.load_page(p_batch,page.kind,page.rows);
    update thawabet_inbox_copy.incoming_page set drained_at=clock_timestamp()
      where batch_id=page.batch_id and kind=page.kind and page_ordinal=page.page_ordinal;
    processed:=processed+1;
  end loop;
  return processed;
end $drain$;

create function thawabet_inbox_copy.measured_manifest(p_batch uuid)
returns jsonb language sql stable security invoker set search_path='' as $measure$
  with classes(kind) as (values ('staff_refs'),('leads'),('conversations'),('messages'),('lead_call_logs'))
  select jsonb_object_agg(c.kind,
    (select jsonb_build_object('count',count(*),'sha256',encode(sha256(convert_to(coalesce(
      string_agg(encode(sha256(convert_to(r.payload::text,'UTF8')),'hex'),'' order by r.record_id collate "C"),''),'UTF8')),'hex'))
      from thawabet_inbox_copy.record r where r.batch_id=p_batch and r.kind=c.kind)) from classes c
$measure$;

create function thawabet_inbox_copy.finish_batch(p_batch uuid)
returns void language plpgsql security invoker set search_path='' as $finish$
declare b thawabet_inbox_copy.batch%rowtype; prior_time timestamptz;
begin
  perform thawabet_inbox_copy.assert_private();
  select * into strict b from thawabet_inbox_copy.batch where id=p_batch for update;
  if exists(select from thawabet_inbox_copy.incoming_page where batch_id=p_batch and drained_at is null)
    then raise exception 'UNDRAINED_COPY_PAGES'; end if;
  if b.complete then return; end if;
  perform from thawabet_inbox_copy.checkpoint where singleton for update;
  select bb.source_as_of into prior_time from thawabet_inbox_copy.checkpoint c join thawabet_inbox_copy.batch bb on bb.id=c.batch_id where c.singleton;
  if b.source_as_of<=prior_time then raise exception 'NON_INCREASING_SOURCE_SNAPSHOT'; end if;
  if thawabet_inbox_copy.measured_manifest(p_batch)<>b.manifest then raise exception 'COPY_CONTROL_MISMATCH'; end if;
  update thawabet_inbox_copy.batch set complete=true,finished_at=clock_timestamp() where id=p_batch;
  update thawabet_inbox_copy.checkpoint set batch_id=p_batch where singleton;
end $finish$;

revoke all on all tables in schema thawabet_inbox_copy from public,anon,authenticated,service_role;
revoke all on all functions in schema thawabet_inbox_copy from public,anon,authenticated,service_role;
select thawabet_inbox_copy.assert_private();
commit;
