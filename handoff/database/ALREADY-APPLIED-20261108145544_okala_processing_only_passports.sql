-- UNTESTED LOCAL DRAFT. Includes archived re-entry; do not also apply its standalone migration.
-- No production execution authorized for this expanded feature.
begin;
do $projection_baseline$
begin
 if md5(btrim(pg_get_functiondef('okala_private.workspace(text,uuid)'::regprocedure),E' \t\r\n')) is distinct from 'd9e98b53bdd91296ed8898cadfdd035d' then raise exception 'PROCESSING_WORKSPACE_BASELINE_DRIFT';end if;
 if md5(btrim(pg_get_functiondef('okala_private.workspace_before_ec(text,uuid)'::regprocedure),E' \t\r\n')) is distinct from 'dc58063fb2ff177ac092286667656a1a' then raise exception 'PROCESSING_WORKSPACE_BASELINE_DRIFT';end if;
end
$projection_baseline$;

-- LOCAL DRAFT ONLY. Not executed or validated against a database.
-- Captured live function, guard and index fingerprints make schema drift fail closed.
-- Preserve every existing membership, document, upload, issuance and history row.
set local lock_timeout = '5s';
set local statement_timeout = '60s';
lock table okala_private.groups in share row exclusive mode;
lock table okala_private.members in access exclusive mode;

do $precondition$
begin
 if md5(btrim(pg_get_functiondef('okala_private.command(text,text,jsonb)'::regprocedure), E' \t\r\n')) is distinct from '4ae823487ecfea8eea0325d8da39a5ee' then
  raise exception 'OKALA_REENTRY_COMMAND_DRIFT';
 end if;
 if md5(btrim(pg_get_functiondef('okala_private.guard_issued_group()'::regprocedure), E' \t\r\n')) is distinct from 'f509fade83be3bbafddb2ce3d285e966' then
  raise exception 'OKALA_REENTRY_GROUP_GUARD_DRIFT';
 end if;
 if md5(pg_get_indexdef('okala_private.members_company_passport_id_key'::regclass)) is distinct from 'e25559af7222631264bc7d07088f72c2' then
  raise exception 'OKALA_REENTRY_INDEX_DRIFT';
 end if;
 if md5(pg_get_indexdef('okala_private.members_company_passport_no_key'::regclass)) is distinct from '655f50b6e3fbd6f7613dd2fbdd800409' then
  raise exception 'OKALA_REENTRY_INDEX_DRIFT';
 end if;
 if md5(pg_get_indexdef('okala_private.okala_members_passport_normalized'::regclass)) is distinct from '141ea997bc7b193e149b2d2182e044de' then
  raise exception 'OKALA_REENTRY_INDEX_DRIFT';
 end if;
end
$precondition$;

alter table okala_private.members
 add column assignment_active boolean not null default false;
comment on column okala_private.members.assignment_active is
 'Internal derived reservation flag: member and parent group are both unarchived. Never client supplied.';

-- Recompute only the derived flag. Existing dates, identities, revisions,
-- archive states, files and audit history remain untouched.
update okala_private.members m
set assignment_active = (m.archived_at is null and g.archived_at is null)
from okala_private.groups g
where g.id=m.group_id;

-- Install current-assignment protection before removing historical uniqueness.
create unique index okala_members_active_passport_id
 on okala_private.members(company,passport_id) where assignment_active;
create unique index okala_members_active_passport_no
 on okala_private.members(company,passport_no) where assignment_active;
create unique index okala_members_active_passport_normalized
 on okala_private.members(company,upper(btrim(passport_no))) where assignment_active;
alter table okala_private.members drop constraint members_company_passport_id_key;
alter table okala_private.members drop constraint members_company_passport_no_key;
drop index okala_private.okala_members_passport_normalized;

create function okala_private.derive_member_assignment_active()
returns trigger language plpgsql volatile security definer set search_path='' as $derive$
declare g okala_private.groups; activating boolean;
begin
 -- Commands already lock group before member. Holding the same parent lock
 -- serializes insertion/reactivation against parent archive/restore.
 select * into g from okala_private.groups
 where id=new.group_id and company=new.company for update;
 if not found then raise exception 'OKALA_NOT_FOUND' using errcode='PT404';end if;
 new.assignment_active := new.archived_at is null and g.archived_at is null;
 activating := new.assignment_active;
 if tg_op='UPDATE' then activating := activating and not old.assignment_active;end if;
 -- Visa commit inserts an issuance before updating its OWN member status.
 -- Keep that writer valid; reject only a different issued membership.
 if activating and exists(
  select 1 from okala_private.issuances i
  where i.member_id is distinct from new.id
   and (i.passport_id=new.passport_id or upper(btrim(i.passport_no))=upper(btrim(new.passport_no)))
 ) then raise exception 'OKALA_VISA_EXISTS' using errcode='PT409';end if;
 return new;
end
$derive$;
revoke all on function okala_private.derive_member_assignment_active() from public,anon,authenticated,service_role;
create trigger okala_member_assignment_active
 before insert or update on okala_private.members
 for each row execute function okala_private.derive_member_assignment_active();

create function okala_private.sync_group_assignment_active()
returns trigger language plpgsql volatile security definer set search_path='' as $sync$
begin
 -- Only the flag changes: individual archive state and history remain intact.
 -- Restoring a conflicting group fails its unique index and rolls back the
 -- whole parent update. It never steals an existing current assignment.
 update okala_private.members
 set assignment_active=(archived_at is null and new.archived_at is null)
 where group_id=new.id
  and assignment_active is distinct from (archived_at is null and new.archived_at is null);
 return new;
end
$sync$;
revoke all on function okala_private.sync_group_assignment_active() from public,anon,authenticated,service_role;
create trigger okala_group_assignment_active
 after update of archived_at on okala_private.groups
 for each row when(old.archived_at is distinct from new.archived_at)
 execute function okala_private.sync_group_assignment_active();

-- Exact captured command, with only active membership / issuance prechecks and
-- membership-constraint error mapping changed. CREATE OR REPLACE retains grants.
CREATE OR REPLACE FUNCTION okala_private.command(p_country text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g okala_private.groups;m okala_private.members;p public.passport_list;gid uuid;mid uuid;rev integer;v text;cap integer;zero_count integer;used integer;st text;price_extras jsonb;conflict_constraint text;
begin
 perform okala_private.check_country(p_country);perform workflow_private.editor();perform medical_payments_private.authorize('alislah');
 if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>10000 or p_action is null then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
 if p_action='group_save' then
  price_extras:=coalesce(p_data->'extras','{}'::jsonb);
  if jsonb_typeof(price_extras)<>'object' or octet_length(price_extras::text)>4096 then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  if exists(select 1 from jsonb_object_keys(p_data) k where k not in('id','revision','identity','office','provider','profession','visaNumber','sponsor','capacity','extras','zeroVisaCount')) then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  foreach v in array array['identity','office','provider','profession','visaNumber'] loop if nullif(btrim(p_data->>v),'') is null or length(p_data->>v)>200 then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;end loop;
  cap:=(p_data->>'capacity')::integer;if cap is null or cap not between 1 and 24 or length(coalesce(p_data->>'sponsor',''))>200 then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  gid:=coalesce(nullif(p_data->>'id','')::uuid,gen_random_uuid());
  perform pg_advisory_xact_lock(hashtextextended('okala-group:'||gid::text,0));
  select * into g from okala_private.groups where id=gid for update;
  if found then
   perform okala_private.checked_group(gid,p_country,true);if g.archived_at is not null then raise exception 'OKALA_ARCHIVED' using errcode='PT409';end if;
   rev:=(p_data->>'revision')::integer;if rev is distinct from g.revision then raise exception 'OKALA_CHANGED' using errcode='PT409';end if;
   if okala_private.group_price_has_been_set(g.extras) then
    if price_extras->'perVisaPrice' is distinct from g.extras->'perVisaPrice' then raise exception 'OKALA_GROUP_SAVED_LOCKED' using errcode='PT409';end if;
   else price_extras:=okala_private.normalize_group_price_extras(price_extras);end if;
   if cap is distinct from g.capacity or p_data->>'identity' is distinct from g.identity or p_data->>'office' is distinct from g.office or p_data->>'provider' is distinct from g.provider or p_data->>'profession' is distinct from g.profession or p_data->>'visaNumber' is distinct from g.visa_number or coalesce(p_data->>'sponsor','') is distinct from g.sponsor or (price_extras-'perVisaPrice') is distinct from (g.extras-'perVisaPrice') then raise exception 'OKALA_GROUP_SAVED_LOCKED' using errcode='PT409';end if;
   if jsonb_typeof(p_data->'zeroVisaCount') is distinct from 'number' or (p_data->>'zeroVisaCount')!~'^[0-9]+$' then raise exception 'INVALID_OKALA_ZERO_COUNT' using errcode='22023';end if;
   zero_count:=(p_data->>'zeroVisaCount')::integer;
   if zero_count not between 0 and g.capacity then raise exception 'INVALID_OKALA_ZERO_COUNT' using errcode='22023';end if;
   update okala_private.groups set zero_visa_count=zero_count,extras=price_extras,revision=revision+1,updated_at=clock_timestamp() where id=gid;
  else
   price_extras:=okala_private.normalize_group_price_extras(price_extras);
   if coalesce((p_data->>'revision')::integer,0)<>0 then raise exception 'OKALA_CHANGED' using errcode='PT409';end if;
   if p_data?'zeroVisaCount' and p_data->'zeroVisaCount' is distinct from '0'::jsonb then raise exception 'INVALID_OKALA_ZERO_COUNT' using errcode='22023';end if;
   insert into okala_private.groups(id,country,identity,office,provider,profession,visa_number,sponsor,capacity,extras,created_by)values(gid,p_country,btrim(p_data->>'identity'),btrim(p_data->>'office'),btrim(p_data->>'provider'),btrim(p_data->>'profession'),btrim(p_data->>'visaNumber'),btrim(coalesce(p_data->>'sponsor','')),cap,price_extras,auth.uid());
  end if;
 elsif p_action in('group_archive','group_restore') then
  if exists(select 1 from jsonb_object_keys(p_data) k where k not in('id','revision')) then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  gid:=(p_data->>'id')::uuid;g:=okala_private.checked_group(gid,p_country,true);select * into g from okala_private.groups where id=gid for update;
  if (p_data->>'revision')::integer is distinct from g.revision then raise exception 'OKALA_CHANGED' using errcode='PT409';end if;
  update okala_private.groups set archived_at=case when p_action='group_archive' then clock_timestamp() else null end,revision=revision+1,updated_at=clock_timestamp() where id=gid;
 elsif p_action='member_add' then
  if exists(select 1 from jsonb_object_keys(p_data) k where k not in('groupId','passportId','status','medicalDate','medicalExpiry','applicationNo','notes')) then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  gid:=(p_data->>'groupId')::uuid;g:=okala_private.checked_group(gid,p_country,true);select * into g from okala_private.groups where id=gid for update;if g.archived_at is not null then raise exception 'OKALA_ARCHIVED' using errcode='PT409';end if;
  select * into p from public.passport_list where id=(p_data->>'passportId')::bigint and country=p_country for update;
  if not found or nullif(btrim(p.passport_no),'') is null then raise exception 'PASSPORT_NOT_FOUND' using errcode='PT404';end if;perform medical_payments_private.authorize('alislah',p.id);
  -- Historical memberships remain attached to their original group. Only a
  -- current assignment reserves this passport, but an issuance is permanent.
  if exists(select 1 from okala_private.issuances i where i.passport_id=p.id or upper(btrim(i.passport_no))=upper(btrim(p.passport_no))) then raise exception 'OKALA_VISA_EXISTS' using errcode='PT409';end if;
  if exists(select 1 from okala_private.members where company='alislah' and assignment_active and(passport_id=p.id or upper(btrim(passport_no))=upper(btrim(p.passport_no)))) then raise exception 'OKALA_DUPLICATE_PASSPORT' using errcode='PT409';end if;
  if(select count(*) from okala_private.members where group_id=gid and archived_at is null)>=g.capacity then raise exception 'OKALA_CAPACITY_EXCEEDED' using errcode='PT409';end if;
  st:=coalesce(p_data->>'status','ready');if st='visa issue' then raise exception 'VISA_DOCUMENT_REQUIRED' using errcode='22023';end if;
  insert into okala_private.members(group_id,passport_id,passport_no,status,medical_date,medical_expiry,application_no,notes,created_by)values(gid,p.id,p.passport_no,st,nullif(p_data->>'medicalDate','')::date,nullif(p_data->>'medicalExpiry','')::date,coalesce(p_data->>'applicationNo',''),coalesce(p_data->>'notes',''),auth.uid()) returning id into mid;
  insert into workflow_private.records(company,country,stage,passport_id,candidate_name,passport_no,staff_name,status,created_by)values('alislah',p_country,'okala',p.id,p.name,p.passport_no,p.staff,'Pending',auth.uid()) on conflict(company,stage,passport_id) do nothing;
 elsif p_action in('member_update','member_archive','member_restore') then
  if exists(select 1 from jsonb_object_keys(p_data) k where k not in('id','revision','status','medicalDate','medicalExpiry','applicationNo','notes')) then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  mid:=(p_data->>'id')::uuid;m:=okala_private.checked_member(mid,p_country,true);gid:=m.group_id;select * into g from okala_private.groups where id=gid for update;select * into m from okala_private.members where id=mid for update;
  perform okala_private.checked_member(mid,p_country,true);if g.archived_at is not null then raise exception 'OKALA_ARCHIVED' using errcode='PT409';end if;
  if (p_data->>'revision')::integer is distinct from m.revision then raise exception 'OKALA_CHANGED' using errcode='PT409';end if;
  if p_action='member_restore' then
   if m.archived_at is not null and(select count(*) from okala_private.members where group_id=gid and archived_at is null)>=g.capacity then raise exception 'OKALA_CAPACITY_EXCEEDED' using errcode='PT409';end if;
   update okala_private.members set archived_at=null,revision=revision+1,updated_at=clock_timestamp() where id=mid;
  elsif p_action='member_archive' then
   -- An issued visa's reservation cannot silently disappear or free a seat.
   if exists(select 1 from okala_private.issuances where member_id=mid) then raise exception 'VISA_ALREADY_ISSUED' using errcode='PT409';end if;
   update okala_private.members set archived_at=clock_timestamp(),revision=revision+1,updated_at=clock_timestamp() where id=mid;
  else
   if m.archived_at is not null then raise exception 'OKALA_ARCHIVED' using errcode='PT409';end if;
   if exists(select 1 from okala_private.issuances where member_id=mid) then raise exception 'VISA_ALREADY_ISSUED' using errcode='PT409';end if;
   st:=p_data->>'status';if st is null or st='visa issue' then raise exception 'VISA_DOCUMENT_REQUIRED' using errcode='22023';end if;
   update okala_private.members set status=st,medical_date=case when p_data?'medicalDate' then nullif(p_data->>'medicalDate','')::date else medical_date end,medical_expiry=case when p_data?'medicalExpiry' then nullif(p_data->>'medicalExpiry','')::date else medical_expiry end,application_no=case when p_data?'applicationNo' then coalesce(p_data->>'applicationNo','') else application_no end,notes=case when p_data?'notes' then coalesce(p_data->>'notes','') else notes end,revision=revision+1,updated_at=clock_timestamp() where id=mid;
  end if;
 else raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
 insert into okala_private.history(group_id,member_id,actor_id,action,details)values(gid,mid,auth.uid(),p_action,jsonb_build_object('revision',p_data->'revision')||case when p_action='group_save' then jsonb_build_object('zeroVisaCount',coalesce(zero_count,0),'perVisaPrice',price_extras->'perVisaPrice','previousPerVisaPrice',g.extras->'perVisaPrice') else '{}'::jsonb end);
 return okala_private.workspace(p_country,null);
exception when unique_violation then
 get stacked diagnostics conflict_constraint = CONSTRAINT_NAME;
 if conflict_constraint in('okala_members_active_passport_id','okala_members_active_passport_no','okala_members_active_passport_normalized') then
  raise exception 'OKALA_DUPLICATE_PASSPORT' using errcode='PT409';
 end if;
 raise exception 'OKALA_DUPLICATE' using errcode='PT409';
when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';
end$function$;


-- LOCAL DRAFT ONLY: no database execution or validation performed.
-- Assemble AFTER archived-passport-reentry, BEFORE external EC, in ONE transaction.
-- The final workspace projection hook is supplied separately in CORE-NOTES.md.
set local lock_timeout='5s';
set local statement_timeout='60s';
lock table okala_private.groups in share row exclusive mode;
lock table okala_private.members,okala_private.uploads,okala_private.documents,okala_private.issuances in access exclusive mode;

do $baseline$
begin
 if md5(btrim(pg_get_functiondef('okala_private.checked_group(uuid,text,boolean)'::regprocedure),E' \t\r\n')) is distinct from '04b1ba78bdcf20304f04f157aba74dd8' then raise exception 'PROCESSING_BASELINE_DRIFT: checked_group';end if;
 if md5(btrim(pg_get_functiondef('okala_private.checked_member(uuid,text,boolean)'::regprocedure),E' \t\r\n')) is distinct from 'bb8536c73bbdb5f32b08803a9dfece9a' then raise exception 'PROCESSING_BASELINE_DRIFT: checked_member';end if;
 if md5(btrim(pg_get_functiondef('okala_private.group_json(uuid)'::regprocedure),E' \t\r\n')) is distinct from 'c86b7a42d9abc7f5561ba6b1a5d598c6' then raise exception 'PROCESSING_BASELINE_DRIFT: group_json';end if;
 if md5(btrim(pg_get_functiondef('okala_private.member_json(uuid)'::regprocedure),E' \t\r\n')) is distinct from '03e1af61dc426ba562b714ec50649f00' then raise exception 'PROCESSING_BASELINE_DRIFT: member_json';end if;
 if md5(btrim(pg_get_functiondef('okala_private.intent_json(okala_private.uploads)'::regprocedure),E' \t\r\n')) is distinct from 'f237c29b09809c5af4b75938e0427222' then raise exception 'PROCESSING_BASELINE_DRIFT: intent_json';end if;
 if md5(btrim(pg_get_functiondef('okala_private.upload_context(text,uuid)'::regprocedure),E' \t\r\n')) is distinct from 'f469c6148a1765b1dcedaaf0cd4d8e48' then raise exception 'PROCESSING_BASELINE_DRIFT: upload_context';end if;
 if md5(btrim(pg_get_functiondef('okala_private.upload_prepare(text,uuid,uuid,uuid,text,text,text,integer,text,date)'::regprocedure),E' \t\r\n')) is distinct from 'e7801ba3cec43b802cda9d7e443b6059' then raise exception 'PROCESSING_BASELINE_DRIFT: upload_prepare';end if;
 if md5(btrim(pg_get_functiondef('okala_private.commit_upload(text,uuid,boolean)'::regprocedure),E' \t\r\n')) is distinct from '737389ab3935cc978acbdb1bcf9b5e91' then raise exception 'PROCESSING_BASELINE_DRIFT: commit_upload';end if;
 if md5(btrim(pg_get_functiondef('okala_private.document(text,uuid)'::regprocedure),E' \t\r\n')) is distinct from 'bbf946e25ae5133e34b2b7cf58c33e79' then raise exception 'PROCESSING_BASELINE_DRIFT: document';end if;
 if md5(btrim(pg_get_functiondef('okala_private.workspace_before_manpower(text,uuid)'::regprocedure),E' \t\r\n')) is distinct from '703479bc60cd3e289e455660833e9219' then raise exception 'PROCESSING_BASELINE_DRIFT: workspace_before_manpower';end if;
 if md5(btrim(pg_get_functiondef('okala_private.manpower_after_visa_commit()'::regprocedure),E' \t\r\n')) is distinct from '83058737dc610a43bd95c12b043bc7d7' then raise exception 'PROCESSING_BASELINE_DRIFT: manpower_after_visa_commit';end if;
 if md5(btrim(pg_get_functiondef('okala_private.command(text,text,jsonb)'::regprocedure),E' \t\r\n')) is distinct from 'ce9bbe8bfebf99c8aafb638220a7cc91' then raise exception 'PROCESSING_REENTRY_PREREQUISITE_DRIFT';end if;
end
$baseline$;


create schema processing_private;
revoke all on schema processing_private from public,anon,authenticated,service_role;
create table processing_private.passports(
 id uuid primary key default gen_random_uuid(),
 company text not null default 'alislah' check(company='alislah'),
 country text not null,
 name text not null check(length(btrim(name)) between 1 and 200),
 passport_no text not null check(passport_no=upper(btrim(passport_no)) and passport_no~'^[A-Z0-9]{4,32}$'),
 source_office text not null check(length(btrim(source_office)) between 1 and 200),
 date_of_birth date check(date_of_birth is null or (isfinite(date_of_birth) and date_of_birth>=date '1900-01-01')),
 passport_expiry date check(passport_expiry is null or (isfinite(passport_expiry) and passport_expiry>=date '1900-01-01')),
 takamol_trade text check(takamol_trade is null or length(takamol_trade) between 1 and 200),
 created_by uuid not null references auth.users(id),created_at timestamptz not null default clock_timestamp(),
 revision integer not null default 1 check(revision>0),
 unique(company,passport_no)
);
alter table processing_private.passports enable row level security;
revoke all on processing_private.passports from public,anon,authenticated,service_role;

alter table okala_private.members alter column passport_id drop not null;
alter table okala_private.members add column processing_passport_id uuid references processing_private.passports(id);
alter table okala_private.members add constraint members_passenger_identity_check
 check((passport_id is not null)::integer+(processing_passport_id is not null)::integer=1);
create unique index okala_members_active_processing_passport
 on okala_private.members(company,processing_passport_id) where assignment_active and processing_passport_id is not null;
create index okala_members_processing_passport on okala_private.members(processing_passport_id) where processing_passport_id is not null;

alter table okala_private.uploads add column processing_passport_id uuid references processing_private.passports(id);
create index okala_uploads_processing_passport on okala_private.uploads(processing_passport_id) where processing_passport_id is not null;
alter table okala_private.uploads drop constraint uploads_check;
alter table okala_private.uploads add constraint uploads_check check(
 (kind='group' and member_id is null and passport_id is null and processing_passport_id is null and issuance_id is null and issue_date is null)
 or (kind='passenger' and member_id is not null and ((passport_id is not null)::integer+(processing_passport_id is not null)::integer=1) and issuance_id is null and issue_date is null)
 or (kind='visa' and member_id is not null and ((passport_id is not null)::integer+(processing_passport_id is not null)::integer=1) and issuance_id is not null and issue_date is not null and mime='application/pdf')
);
alter table okala_private.documents add column processing_passport_id uuid references processing_private.passports(id);
create index okala_documents_processing_passport on okala_private.documents(processing_passport_id) where processing_passport_id is not null;
alter table okala_private.documents add constraint documents_passenger_identity_check check(
 (kind='group' and member_id is null and passport_id is null and processing_passport_id is null)
 or (kind in('passenger','visa') and member_id is not null and ((passport_id is not null)::integer+(processing_passport_id is not null)::integer=1))
);
alter table okala_private.issuances alter column passport_id drop not null;
alter table okala_private.issuances add column processing_passport_id uuid references processing_private.passports(id);
alter table okala_private.issuances add constraint issuances_passenger_identity_check
 check((passport_id is not null)::integer+(processing_passport_id is not null)::integer=1);
alter table okala_private.issuances add constraint issuances_processing_passport_key unique(processing_passport_id);
-- Existing issued passport protection now spans both identity sources.
create unique index okala_issuances_passport_normalized on okala_private.issuances(upper(btrim(passport_no)));

create function processing_private.authorize(p_country text)
returns void language plpgsql stable security definer set search_path='' as $authorize$
begin
 perform okala_private.check_country(p_country);
 perform medical_payments_private.authorize('alislah');
 perform workflow_private.editor();
end
$authorize$;
create function processing_private.checked_passport(p_id uuid,p_country text)
returns processing_private.passports language plpgsql stable security definer set search_path='' as $checked$
declare p processing_private.passports;
begin
 perform processing_private.authorize(p_country);
 select * into p from processing_private.passports where id=p_id and company='alislah' and country=p_country;
 if not found then raise exception 'OKALA_NOT_FOUND' using errcode='PT404';end if;
 return p;
end
$checked$;
create function processing_private.readable(p_id uuid,p_country text)
returns boolean language plpgsql stable security definer set search_path='' as $readable$
begin
 perform processing_private.authorize(p_country);
 return exists(select 1 from processing_private.passports where id=p_id and company='alislah' and country=p_country);
exception when insufficient_privilege then return false;
end
$readable$;
create function processing_private.passport_json(p_id uuid,p_country text)
returns jsonb language plpgsql stable security definer set search_path='' as $profile$
declare p processing_private.passports;
begin
 p:=processing_private.checked_passport(p_id,p_country);
 return jsonb_build_object('source','processing-only','passportId',null,'processingPassportId',p.id,
  'sourceOffice',p.source_office,'name',p.name,'passportNo',p.passport_no,'staff',null,
  'dateOfBirth',p.date_of_birth,'passportExpiry',p.passport_expiry,'takamolTrade',p.takamol_trade);
end
$profile$;
create function okala_private.member_readable(p_member uuid,p_country text)
returns boolean language plpgsql stable security definer set search_path='' as $readable$
declare m okala_private.members;
begin
 select member.* into m from okala_private.members member
 join okala_private.groups g on g.id=member.group_id and g.company=member.company
 where member.id=p_member and member.company='alislah' and g.country=p_country;
 if not found then return false;end if;
 if m.processing_passport_id is not null then
  return processing_private.readable(m.processing_passport_id,p_country) and exists(
   select 1 from processing_private.passports p where p.id=m.processing_passport_id and p.passport_no=m.passport_no and p.country=p_country and p.company=m.company);
 end if;
 return m.passport_id is not null and okala_private.readable(m.passport_id) and exists(
  select 1 from public.passport_list p where p.id=m.passport_id and p.passport_no=m.passport_no and p.country=p_country);
end
$readable$;
create function okala_private.member_passport_json(p_member uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $profile$
declare m okala_private.members;c text;
begin
 select * into strict m from okala_private.members where id=p_member;
 select country into strict c from okala_private.groups where id=m.group_id and company=m.company;
 if m.processing_passport_id is not null then return processing_private.passport_json(m.processing_passport_id,c);end if;
 return okala_private.passport_json(m.passport_id);
end
$profile$;
revoke all on function processing_private.authorize(text),processing_private.checked_passport(uuid,text),processing_private.readable(uuid,text),processing_private.passport_json(uuid,text),okala_private.member_readable(uuid,text),okala_private.member_passport_json(uuid) from public,anon,authenticated,service_role;


CREATE OR REPLACE FUNCTION okala_private.checked_group(p_id uuid, p_country text, p_write boolean DEFAULT false)
 RETURNS okala_private.groups
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare g okala_private.groups;begin
 perform okala_private.check_country(p_country);perform medical_payments_private.authorize('alislah');
 if p_write then perform workflow_private.editor();end if;
 select * into g from okala_private.groups where id=p_id and company='alislah' and country=p_country;
 if not found or (not okala_private.can_edit() and not exists(select 1 from okala_private.members m where m.group_id=g.id and okala_private.member_readable(m.id,g.country))) then raise exception 'OKALA_NOT_FOUND' using errcode='PT404';end if;
 return g;end$function$;


CREATE OR REPLACE FUNCTION okala_private.checked_member(p_id uuid, p_country text, p_write boolean DEFAULT false)
 RETURNS okala_private.members
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare m okala_private.members;g okala_private.groups;p public.passport_list;q processing_private.passports;begin
 select * into m from okala_private.members where id=p_id and company='alislah';if not found then raise exception 'OKALA_NOT_FOUND' using errcode='PT404';end if;
 g:=okala_private.checked_group(m.group_id,p_country,p_write);
 if m.processing_passport_id is not null then
  q:=processing_private.checked_passport(m.processing_passport_id,p_country);
  if q.passport_no is distinct from m.passport_no or m.passport_id is not null then raise exception 'PROCESSING_PASSPORT_CHANGED' using errcode='PT409';end if;
 else
  perform medical_payments_private.authorize('alislah',m.passport_id);
  select * into p from public.passport_list where id=m.passport_id and country=p_country;
  if not found or p.passport_no is distinct from m.passport_no then raise exception 'OKALA_PASSPORT_CHANGED' using errcode='PT409';end if;
 end if;
 return m;end$function$;


CREATE OR REPLACE FUNCTION okala_private.member_json(p_member uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m okala_private.members;
begin
 select * into strict m from okala_private.members where id = p_member;
 return okala_private.member_passport_json(m.id) || jsonb_build_object(
  'id', m.id, 'groupId', m.group_id, 'status', m.status, 'revision', m.revision,
  'medicalDate', m.medical_date,
  'medicalExpiry', okala_private.medical_expiry_date(m.medical_date),
  'applicationNo', m.application_no, 'notes', m.notes,
  'issued', exists(select 1 from okala_private.issuances where member_id = m.id),
  'archived', m.archived_at is not null,
  'documents', okala_private.document_list(m.group_id, m.id));
end
$function$;


CREATE OR REPLACE FUNCTION okala_private.group_json(p_group uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare g okala_private.groups;members jsonb;history jsonb;begin
 select * into strict g from okala_private.groups where id=p_group;
 if(select count(*) from okala_private.members m where m.group_id=g.id and okala_private.member_readable(m.id,g.country))>500 then raise exception 'OKALA_HISTORY_FILTER_REQUIRED' using errcode='54000';end if;
 select coalesce(jsonb_agg(okala_private.member_json(m.id) order by m.created_at,m.id),'[]') into members from okala_private.members m where m.group_id=g.id and okala_private.member_readable(m.id,g.country);
 select coalesce(jsonb_agg(v order by at desc),'[]') into history from (select jsonb_build_object('id',h.id,'memberId',h.member_id,'action',h.action,'createdAt',h.created_at,'details',h.details) v,h.created_at at from okala_private.history h where h.group_id=g.id and (okala_private.can_edit() or exists(select 1 from okala_private.members m where m.id=h.member_id and okala_private.member_readable(m.id,g.country))) order by h.created_at desc limit 100) q;
 return jsonb_build_object('id',g.id,'serial',(select count(*) from okala_private.groups prior where prior.company=g.company and prior.country=g.country and (prior.created_at,prior.id)<=(g.created_at,g.id)),'createdAt',g.created_at,'firstVisaIssueDate',(select i.issue_date from okala_private.issuances i where i.group_id=g.id order by i.created_at,i.id limit 1),'zeroVisaCount',g.zero_visa_count,'chargeableCount',g.capacity-g.zero_visa_count,'totalMinorUnits',okala_private.group_price_minor(g.extras)*(g.capacity-g.zero_visa_count),'hasIssuedVisa',exists(select 1 from okala_private.issuances where group_id=g.id),'revision',g.revision,'identity',g.identity,'office',g.office,'provider',g.provider,'profession',g.profession,'visaNumber',g.visa_number,'sponsor',g.sponsor,'capacity',g.capacity,'usedSlots',(select count(*) from okala_private.members where group_id=g.id and archived_at is null),'archived',g.archived_at is not null,'extras',g.extras,'members',members,'documents',case when okala_private.can_edit() then okala_private.document_list(g.id,null) else '[]'::jsonb end,'history',history);end$function$;


CREATE OR REPLACE FUNCTION okala_private.workspace_before_manpower(p_country text, p_group uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare groups jsonb;archived jsonb;visas jsonb;editable boolean;begin
 perform okala_private.check_country(p_country);perform medical_payments_private.authorize('alislah');editable:=okala_private.can_edit();
 if p_group is not null then perform okala_private.checked_group(p_group,p_country);end if;
 if(select count(*) from okala_private.groups where country=p_country and(p_group is null or id=p_group))>200 then raise exception 'OKALA_FILTER_REQUIRED' using errcode='54000';end if;
 select coalesce(jsonb_agg(okala_private.group_json(g.id) order by g.created_at desc,g.id desc) filter(where g.archived_at is null),'[]'),coalesce(jsonb_agg(okala_private.group_json(g.id) order by g.created_at desc,g.id desc) filter(where g.archived_at is not null),'[]') into groups,archived from okala_private.groups g where g.country=p_country and(p_group is null or g.id=p_group) and(editable or exists(select 1 from okala_private.members m where m.group_id=g.id and okala_private.member_readable(m.id,g.country)));
 select coalesce(jsonb_agg(okala_private.member_json(m.id)||jsonb_build_object('issuanceId',i.id,'documentId',i.document_id,'issueDate',i.issue_date,'expiryDate',i.expiry_date,'okalaId',i.group_snapshot->>'identity','group',i.group_snapshot) order by i.created_at desc,i.id),'[]') into visas from okala_private.issuances i join okala_private.members m on m.id=i.member_id join okala_private.groups g on g.id=i.group_id  where g.country=p_country and(p_group is null or g.id=p_group) and m.archived_at is null and g.archived_at is null and m.group_id=g.id and m.passport_id is not distinct from i.passport_id and m.processing_passport_id is not distinct from i.processing_passport_id and m.passport_no=i.passport_no and okala_private.member_readable(m.id,g.country);
 return jsonb_build_object('companyId','alislah','country',p_country,'canEdit',editable,'groups',groups,'archivedGroups',archived,'visas',visas);end$function$;


CREATE OR REPLACE FUNCTION okala_private.command(p_country text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g okala_private.groups;m okala_private.members;p public.passport_list;gid uuid;mid uuid;rev integer;v text;cap integer;zero_count integer;used integer;st text;price_extras jsonb;conflict_constraint text;q processing_private.passports;processing_no text;processing_name text;processing_office text;processing_dob date;processing_expiry date;processing_trade text;processing_medical date;
begin
 perform okala_private.check_country(p_country);perform workflow_private.editor();perform medical_payments_private.authorize('alislah');
 if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>10000 or p_action is null then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
 if p_action='group_save' then
  price_extras:=coalesce(p_data->'extras','{}'::jsonb);
  if jsonb_typeof(price_extras)<>'object' or octet_length(price_extras::text)>4096 then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  if exists(select 1 from jsonb_object_keys(p_data) k where k not in('id','revision','identity','office','provider','profession','visaNumber','sponsor','capacity','extras','zeroVisaCount')) then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  foreach v in array array['identity','office','provider','profession','visaNumber'] loop if nullif(btrim(p_data->>v),'') is null or length(p_data->>v)>200 then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;end loop;
  cap:=(p_data->>'capacity')::integer;if cap is null or cap not between 1 and 24 or length(coalesce(p_data->>'sponsor',''))>200 then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  gid:=coalesce(nullif(p_data->>'id','')::uuid,gen_random_uuid());
  perform pg_advisory_xact_lock(hashtextextended('okala-group:'||gid::text,0));
  select * into g from okala_private.groups where id=gid for update;
  if found then
   perform okala_private.checked_group(gid,p_country,true);if g.archived_at is not null then raise exception 'OKALA_ARCHIVED' using errcode='PT409';end if;
   rev:=(p_data->>'revision')::integer;if rev is distinct from g.revision then raise exception 'OKALA_CHANGED' using errcode='PT409';end if;
   if okala_private.group_price_has_been_set(g.extras) then
    if price_extras->'perVisaPrice' is distinct from g.extras->'perVisaPrice' then raise exception 'OKALA_GROUP_SAVED_LOCKED' using errcode='PT409';end if;
   else price_extras:=okala_private.normalize_group_price_extras(price_extras);end if;
   if cap is distinct from g.capacity or p_data->>'identity' is distinct from g.identity or p_data->>'office' is distinct from g.office or p_data->>'provider' is distinct from g.provider or p_data->>'profession' is distinct from g.profession or p_data->>'visaNumber' is distinct from g.visa_number or coalesce(p_data->>'sponsor','') is distinct from g.sponsor or (price_extras-'perVisaPrice') is distinct from (g.extras-'perVisaPrice') then raise exception 'OKALA_GROUP_SAVED_LOCKED' using errcode='PT409';end if;
   if jsonb_typeof(p_data->'zeroVisaCount') is distinct from 'number' or (p_data->>'zeroVisaCount')!~'^[0-9]+$' then raise exception 'INVALID_OKALA_ZERO_COUNT' using errcode='22023';end if;
   zero_count:=(p_data->>'zeroVisaCount')::integer;
   if zero_count not between 0 and g.capacity then raise exception 'INVALID_OKALA_ZERO_COUNT' using errcode='22023';end if;
   update okala_private.groups set zero_visa_count=zero_count,extras=price_extras,revision=revision+1,updated_at=clock_timestamp() where id=gid;
  else
   price_extras:=okala_private.normalize_group_price_extras(price_extras);
   if coalesce((p_data->>'revision')::integer,0)<>0 then raise exception 'OKALA_CHANGED' using errcode='PT409';end if;
   if p_data?'zeroVisaCount' and p_data->'zeroVisaCount' is distinct from '0'::jsonb then raise exception 'INVALID_OKALA_ZERO_COUNT' using errcode='22023';end if;
   insert into okala_private.groups(id,country,identity,office,provider,profession,visa_number,sponsor,capacity,extras,created_by)values(gid,p_country,btrim(p_data->>'identity'),btrim(p_data->>'office'),btrim(p_data->>'provider'),btrim(p_data->>'profession'),btrim(p_data->>'visaNumber'),btrim(coalesce(p_data->>'sponsor','')),cap,price_extras,auth.uid());
  end if;
 elsif p_action in('group_archive','group_restore') then
  if exists(select 1 from jsonb_object_keys(p_data) k where k not in('id','revision')) then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  gid:=(p_data->>'id')::uuid;g:=okala_private.checked_group(gid,p_country,true);select * into g from okala_private.groups where id=gid for update;
  if (p_data->>'revision')::integer is distinct from g.revision then raise exception 'OKALA_CHANGED' using errcode='PT409';end if;
  update okala_private.groups set archived_at=case when p_action='group_archive' then clock_timestamp() else null end,revision=revision+1,updated_at=clock_timestamp() where id=gid;
 elsif p_action='member_add' then
  if exists(select 1 from jsonb_object_keys(p_data) k where k not in('groupId','passportId','status','medicalDate','medicalExpiry','applicationNo','notes')) then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  gid:=(p_data->>'groupId')::uuid;g:=okala_private.checked_group(gid,p_country,true);select * into g from okala_private.groups where id=gid for update;if g.archived_at is not null then raise exception 'OKALA_ARCHIVED' using errcode='PT409';end if;
  select * into p from public.passport_list where id=(p_data->>'passportId')::bigint and country=p_country for update;
  if not found or nullif(btrim(p.passport_no),'') is null then raise exception 'PASSPORT_NOT_FOUND' using errcode='PT404';end if;perform medical_payments_private.authorize('alislah',p.id);
  -- Historical memberships remain attached to their original group. Only a
  -- current assignment reserves this passport, but an issuance is permanent.
  if exists(select 1 from okala_private.issuances i where i.passport_id=p.id or upper(btrim(i.passport_no))=upper(btrim(p.passport_no))) then raise exception 'OKALA_VISA_EXISTS' using errcode='PT409';end if;
  if exists(select 1 from okala_private.members where company='alislah' and assignment_active and(passport_id=p.id or upper(btrim(passport_no))=upper(btrim(p.passport_no)))) then raise exception 'OKALA_DUPLICATE_PASSPORT' using errcode='PT409';end if;
  if(select count(*) from okala_private.members where group_id=gid and archived_at is null)>=g.capacity then raise exception 'OKALA_CAPACITY_EXCEEDED' using errcode='PT409';end if;
  st:=coalesce(p_data->>'status','ready');if st='visa issue' then raise exception 'VISA_DOCUMENT_REQUIRED' using errcode='22023';end if;
  insert into okala_private.members(group_id,passport_id,passport_no,status,medical_date,medical_expiry,application_no,notes,created_by)values(gid,p.id,p.passport_no,st,nullif(p_data->>'medicalDate','')::date,nullif(p_data->>'medicalExpiry','')::date,coalesce(p_data->>'applicationNo',''),coalesce(p_data->>'notes',''),auth.uid()) returning id into mid;
  insert into workflow_private.records(company,country,stage,passport_id,candidate_name,passport_no,staff_name,status,created_by)values('alislah',p_country,'okala',p.id,p.name,p.passport_no,p.staff,'Pending',auth.uid()) on conflict(company,stage,passport_id) do nothing;
 elsif p_action='processing_member_add' then
  perform processing_private.authorize(p_country);
  if exists(select 1 from jsonb_object_keys(p_data) k where k not in('groupId','name','passportNo','sourceOffice','dateOfBirth','passportExpiry','takamolTrade','status','medicalDate','applicationNo','notes')) then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  processing_no:=upper(btrim(p_data->>'passportNo'));processing_name:=btrim(p_data->>'name');processing_office:=btrim(p_data->>'sourceOffice');
  processing_trade:=nullif(btrim(p_data->>'takamolTrade'),'');
  processing_dob:=nullif(p_data->>'dateOfBirth','')::date;processing_expiry:=nullif(p_data->>'passportExpiry','')::date;processing_medical:=nullif(p_data->>'medicalDate','')::date;
  if processing_no is null or processing_no!~'^[A-Z0-9]{4,32}$' or processing_name is null or length(processing_name) not between 1 and 200 or processing_name~'[[:cntrl:]]'
   or processing_office is null or length(processing_office) not between 1 and 200 or processing_office~'[[:cntrl:]]'
   or length(coalesce(processing_trade,''))>200 or processing_trade~'[[:cntrl:]]'
   or length(coalesce(p_data->>'applicationNo',''))>100 or length(coalesce(p_data->>'notes',''))>2000 then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  if (processing_dob is not null and (not isfinite(processing_dob) or processing_dob<date '1900-01-01' or processing_dob>(clock_timestamp() at time zone 'Asia/Dhaka')::date))
   or (processing_expiry is not null and (not isfinite(processing_expiry) or processing_expiry<date '1900-01-01'))
   or (processing_medical is not null and (not isfinite(processing_medical) or processing_medical<date '1900-01-01' or processing_medical>(clock_timestamp() at time zone 'Asia/Dhaka')::date or okala_private.medical_expiry_date(processing_medical) is null)) then raise exception 'INVALID_OKALA_DATE' using errcode='22023';end if;
  st:=coalesce(p_data->>'status','ready');if st not in('ready','send','submit') then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  gid:=(p_data->>'groupId')::uuid;g:=okala_private.checked_group(gid,p_country,true);
  select * into g from okala_private.groups where id=gid for update;
  if g.archived_at is not null then raise exception 'OKALA_GROUP_ARCHIVED' using errcode='PT409';end if;
  perform pg_advisory_xact_lock(hashtextextended('okala-processing:alislah:'||processing_no,0));
  if exists(select 1 from public.passport_list normal where upper(btrim(normal.passport_no))=processing_no) then raise exception 'PROCESSING_REGISTERED_PASSPORT_EXISTS' using errcode='PT409';end if;
  if exists(select 1 from okala_private.issuances i where upper(btrim(i.passport_no))=processing_no) then raise exception 'OKALA_VISA_EXISTS' using errcode='PT409';end if;
  if exists(select 1 from okala_private.members where company='alislah' and assignment_active and upper(btrim(passport_no))=processing_no) then raise exception 'OKALA_DUPLICATE_PASSPORT' using errcode='PT409';end if;
  if(select count(*) from okala_private.members where group_id=gid and archived_at is null)>=g.capacity then raise exception 'OKALA_CAPACITY_EXCEEDED' using errcode='PT409';end if;
  select * into q from processing_private.passports where company='alislah' and passport_no=processing_no for update;
  if found then
   if (q.country,q.name,q.source_office,q.date_of_birth,q.passport_expiry,q.takamol_trade) is distinct from (p_country,processing_name,processing_office,processing_dob,processing_expiry,processing_trade) then raise exception 'PROCESSING_PASSPORT_CHANGED' using errcode='PT409';end if;
  else
   insert into processing_private.passports(country,name,passport_no,source_office,date_of_birth,passport_expiry,takamol_trade,created_by)
   values(p_country,processing_name,processing_no,processing_office,processing_dob,processing_expiry,processing_trade,auth.uid()) returning * into q;
  end if;
  insert into okala_private.members(group_id,passport_id,processing_passport_id,passport_no,status,medical_date,application_no,notes,created_by)
  values(gid,null,q.id,q.passport_no,st,processing_medical,coalesce(p_data->>'applicationNo',''),coalesce(p_data->>'notes',''),auth.uid()) returning id into mid;
  -- Processing-only entry never inserts a normal passport/workflow/customer or financial row.
 elsif p_action in('member_update','member_archive','member_restore') then
  if exists(select 1 from jsonb_object_keys(p_data) k where k not in('id','revision','status','medicalDate','medicalExpiry','applicationNo','notes')) then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
  mid:=(p_data->>'id')::uuid;m:=okala_private.checked_member(mid,p_country,true);gid:=m.group_id;select * into g from okala_private.groups where id=gid for update;select * into m from okala_private.members where id=mid for update;
  perform okala_private.checked_member(mid,p_country,true);if g.archived_at is not null then raise exception 'OKALA_ARCHIVED' using errcode='PT409';end if;
  if (p_data->>'revision')::integer is distinct from m.revision then raise exception 'OKALA_CHANGED' using errcode='PT409';end if;
  if p_action='member_restore' then
   if m.archived_at is not null and(select count(*) from okala_private.members where group_id=gid and archived_at is null)>=g.capacity then raise exception 'OKALA_CAPACITY_EXCEEDED' using errcode='PT409';end if;
   update okala_private.members set archived_at=null,revision=revision+1,updated_at=clock_timestamp() where id=mid;
  elsif p_action='member_archive' then
   -- An issued visa's reservation cannot silently disappear or free a seat.
   if exists(select 1 from okala_private.issuances where member_id=mid) then raise exception 'VISA_ALREADY_ISSUED' using errcode='PT409';end if;
   update okala_private.members set archived_at=clock_timestamp(),revision=revision+1,updated_at=clock_timestamp() where id=mid;
  else
   if m.archived_at is not null then raise exception 'OKALA_ARCHIVED' using errcode='PT409';end if;
   if exists(select 1 from okala_private.issuances where member_id=mid) then raise exception 'VISA_ALREADY_ISSUED' using errcode='PT409';end if;
   st:=p_data->>'status';if st is null or st='visa issue' then raise exception 'VISA_DOCUMENT_REQUIRED' using errcode='22023';end if;
   update okala_private.members set status=st,medical_date=case when p_data?'medicalDate' then nullif(p_data->>'medicalDate','')::date else medical_date end,medical_expiry=case when p_data?'medicalExpiry' then nullif(p_data->>'medicalExpiry','')::date else medical_expiry end,application_no=case when p_data?'applicationNo' then coalesce(p_data->>'applicationNo','') else application_no end,notes=case when p_data?'notes' then coalesce(p_data->>'notes','') else notes end,revision=revision+1,updated_at=clock_timestamp() where id=mid;
  end if;
 else raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
 insert into okala_private.history(group_id,member_id,actor_id,action,details)values(gid,mid,auth.uid(),p_action,jsonb_build_object('revision',p_data->'revision')||case when p_action='group_save' then jsonb_build_object('zeroVisaCount',coalesce(zero_count,0),'perVisaPrice',price_extras->'perVisaPrice','previousPerVisaPrice',g.extras->'perVisaPrice') else '{}'::jsonb end);
 return okala_private.workspace(p_country,null);
exception when unique_violation then
 get stacked diagnostics conflict_constraint = CONSTRAINT_NAME;
 if conflict_constraint in('okala_members_active_passport_id','okala_members_active_passport_no','okala_members_active_passport_normalized','okala_members_active_processing_passport') then
  raise exception 'OKALA_DUPLICATE_PASSPORT' using errcode='PT409';
 end if;
 raise exception 'OKALA_DUPLICATE' using errcode='PT409';
when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';
end$function$;


CREATE OR REPLACE FUNCTION okala_private.intent_json(u okala_private.uploads)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',u.id,'requestId',u.id,'actorId',u.actor_id,'company','alislah','country',u.country,'groupId',u.group_id,'memberId',u.member_id,'passportId',u.passport_id,'issuanceId',u.issuance_id,'documentId',u.document_id,'kind',u.kind,'name',u.name,'mime',u.mime,'size',u.byte_size,'sha256',u.sha256,'issueDate',u.issue_date,'bucket','okala-visa-documents','path',u.path,'expiresAt',u.expires_at,'verified',u.verified_at is not null,'committed',u.committed_at is not null)||case when u.processing_passport_id is null then '{}'::jsonb else jsonb_build_object('processingPassportId',u.processing_passport_id) end
$function$;


CREATE OR REPLACE FUNCTION okala_private.upload_context(p_country text, p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare u okala_private.uploads;g okala_private.groups;m okala_private.members;begin
 perform workflow_private.editor();select * into u from okala_private.uploads where id=p_request and actor_id=auth.uid() and country=p_country;
 if not found then raise exception 'OKALA_UPLOAD_NOT_FOUND' using errcode='PT404';end if;
 g:=okala_private.checked_group(u.group_id,p_country,true);if u.member_id is not null then m:=okala_private.checked_member(u.member_id,p_country,true);end if;
 if u.member_id is not null and (m.group_id is distinct from g.id or m.passport_id is distinct from u.passport_id or m.processing_passport_id is distinct from u.processing_passport_id) then raise exception 'OKALA_UPLOAD_CHANGED' using errcode='PT409';end if;
 if g.archived_at is not null or m.archived_at is not null then raise exception 'OKALA_ARCHIVED' using errcode='PT409';end if;
 if u.committed_at is null and u.expires_at<clock_timestamp() then raise exception 'OKALA_UPLOAD_EXPIRED' using errcode='PT409';end if;
 return okala_private.intent_json(u);end$function$;


CREATE OR REPLACE FUNCTION okala_private.upload_prepare(p_country text, p_request uuid, p_group uuid, p_member uuid, p_kind text, p_name text, p_mime text, p_size integer, p_sha256 text, p_issue_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g okala_private.groups;m okala_private.members;p public.passport_list;u okala_private.uploads;doc uuid:=gen_random_uuid();iss uuid;existing okala_private.issuances;profile jsonb;
begin
 g:=okala_private.checked_group(p_group,p_country,true);perform 1 from okala_private.groups where id=g.id for update;g:=okala_private.checked_group(p_group,p_country,true);
 if g.archived_at is not null then raise exception 'OKALA_ARCHIVED' using errcode='PT409';end if;
 if p_request is null or p_kind is null or p_kind not in('visa','group','passenger') or p_name is null or length(p_name) not between 1 and 200 or p_name~'[\x00-\x1f/\\]' or p_mime is null or p_mime not in('application/pdf','image/jpeg','image/png','image/webp') or p_size is null or p_size not between 1 and 10485760 or p_sha256 is null or p_sha256!~'^[a-f0-9]{64}$' then raise exception 'INVALID_OKALA_UPLOAD' using errcode='22023';end if;
 if(p_kind='group' and p_member is not null) or(p_kind<>'group' and p_member is null) then raise exception 'INVALID_OKALA_UPLOAD' using errcode='22023';end if;
 if p_member is not null then m:=okala_private.checked_member(p_member,p_country,true);if m.group_id<>g.id or m.archived_at is not null then raise exception 'OKALA_NOT_FOUND' using errcode='PT404';end if;profile:=okala_private.member_passport_json(m.id);end if;
 if p_kind='visa' then
  if p_mime<>'application/pdf' or p_issue_date is null or not isfinite(p_issue_date) or p_issue_date<date '2000-01-01' or p_issue_date>(clock_timestamp() at time zone 'Asia/Dhaka')::date then raise exception 'INVALID_VISA_DATE' using errcode='22023';end if;
  select * into existing from okala_private.issuances where member_id=m.id or passport_id=m.passport_id or processing_passport_id=m.processing_passport_id or upper(btrim(passport_no))=upper(btrim(m.passport_no));
  if found and not exists(select 1 from okala_private.uploads where id=p_request and document_id=existing.document_id and actor_id=auth.uid()) then raise exception 'OKALA_VISA_EXISTS' using errcode='PT409';end if;
  iss:=gen_random_uuid();
 elsif p_issue_date is not null then raise exception 'INVALID_OKALA_UPLOAD' using errcode='22023';end if;
 select * into u from okala_private.uploads where id=p_request for update;
 if found then
  if u.actor_id<>auth.uid() or u.country<>p_country or u.group_id<>g.id or u.member_id is distinct from p_member or u.kind<>p_kind or u.name<>p_name or u.mime<>p_mime or u.byte_size<>p_size or u.sha256<>p_sha256 or u.issue_date is distinct from p_issue_date then raise exception 'REQUEST_CONFLICT' using errcode='PT409';end if;
  return okala_private.upload_context(p_country,p_request);
 end if;
 if(select count(*) from okala_private.uploads where actor_id=auth.uid() and created_at>clock_timestamp()-interval '1 hour')>=50 then raise exception 'OKALA_UPLOAD_RATE_LIMITED' using errcode='P0429';end if;
 insert into okala_private.uploads(id,group_id,member_id,passport_id,processing_passport_id,country,actor_id,document_id,issuance_id,kind,name,mime,byte_size,sha256,issue_date,passport_no,passenger_name,path)
 values(p_request,g.id,p_member,m.passport_id,m.processing_passport_id,p_country,auth.uid(),doc,iss,p_kind,p_name,p_mime,p_size,p_sha256,p_issue_date,profile->>'passportNo',profile->>'name','alislah/'||coalesce(iss,g.id)::text||'/'||doc::text) returning * into u;
 return okala_private.intent_json(u);
exception when unique_violation then raise exception 'REQUEST_CONFLICT' using errcode='PT409';end$function$;


CREATE OR REPLACE FUNCTION okala_private.commit_upload(p_country text, p_request uuid, p_visa boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u okala_private.uploads;g okala_private.groups;m okala_private.members;p public.passport_list;i okala_private.issuances;w workflow_private.records;snapshot jsonb;q processing_private.passports;profile jsonb;conflict_constraint text;
begin
 perform okala_private.upload_context(p_country,p_request);
 select * into u from okala_private.uploads where id=p_request;
 -- Group first lock is consistent with all capacity/member writers.
 select * into g from okala_private.groups where id=u.group_id for update;
 if u.member_id is not null then select * into m from okala_private.members where id=u.member_id for update;end if;
 select * into u from okala_private.uploads where id=p_request for update;
 perform okala_private.upload_context(p_country,p_request);
 if (p_visa and u.kind<>'visa') or(not p_visa and u.kind='visa') then raise exception 'INVALID_OKALA_UPLOAD' using errcode='22023';end if;
 if u.committed_at is not null then return okala_private.workspace(p_country,null);end if;
 if u.kind<>'visa' and(select count(*) from okala_private.documents where group_id=g.id and member_id is not distinct from u.member_id and kind<>'visa')>=10 then raise exception 'OKALA_DOCUMENT_LIMIT' using errcode='PT409';end if;
 if u.verified_at is null or u.expires_at<clock_timestamp() then raise exception 'OKALA_UPLOAD_UNVERIFIED' using errcode='PT409';end if;
 if u.member_id is not null then
  if m.processing_passport_id is not null then
   perform processing_private.checked_passport(m.processing_passport_id,p_country);
   select * into q from processing_private.passports where id=u.processing_passport_id for update;
   if not found or q.company<>'alislah' or q.country is distinct from p_country or q.passport_no is distinct from u.passport_no or q.name is distinct from u.passenger_name or m.processing_passport_id is distinct from q.id or m.passport_id is not null or u.passport_id is not null or m.passport_no is distinct from q.passport_no or m.group_id is distinct from g.id then raise exception 'PROCESSING_PASSPORT_CHANGED' using errcode='PT409';end if;
  else
   select * into p from public.passport_list where id=u.passport_id for update;
   perform medical_payments_private.authorize('alislah',p.id);
   if not found or p.country is distinct from p_country or p.passport_no is distinct from u.passport_no or p.name is distinct from u.passenger_name or m.passport_id is distinct from p.id or m.passport_no is distinct from p.passport_no or m.group_id is distinct from g.id or u.processing_passport_id is not null then raise exception 'OKALA_PASSPORT_CHANGED' using errcode='PT409';end if;
  end if;
  profile:=okala_private.member_passport_json(m.id);
 end if;
 if p_visa and exists(select 1 from okala_private.issuances where member_id=m.id or passport_id=m.passport_id or processing_passport_id=m.processing_passport_id or upper(btrim(passport_no))=upper(btrim(m.passport_no))) then raise exception 'OKALA_VISA_EXISTS' using errcode='PT409';end if;
 if u.path<>'alislah/'||coalesce(u.issuance_id,u.group_id)::text||'/'||u.document_id::text then raise exception 'OKALA_UPLOAD_CHANGED' using errcode='PT409';end if;
 insert into okala_private.documents(id,upload_id,group_id,member_id,passport_id,processing_passport_id,issuance_id,kind,name,mime,byte_size,sha256,path,created_by)
 values(u.document_id,u.id,g.id,m.id,m.passport_id,m.processing_passport_id,u.issuance_id,u.kind,u.name,u.mime,u.byte_size,u.sha256,u.path,auth.uid());
 if p_visa then
  snapshot:=jsonb_build_object('id',g.id,'identity',g.identity,'office',g.office,'provider',g.provider,'profession',g.profession,'visaNumber',g.visa_number,'sponsor',g.sponsor);
  insert into okala_private.issuances(id,member_id,group_id,passport_id,processing_passport_id,document_id,issue_date,expiry_date,candidate_name,passport_no,group_snapshot,created_by)
  values(u.issuance_id,m.id,g.id,m.passport_id,m.processing_passport_id,u.document_id,u.issue_date,u.issue_date+90,profile->>'name',profile->>'passportNo',snapshot,auth.uid());
  update okala_private.members set status='visa issue',revision=revision+1,updated_at=clock_timestamp() where id=m.id;
  -- Keep original OKALA record and seat as history; active custom workspace shows the immutable VISA issuance.
  if m.passport_id is not null then
  update workflow_private.records set status='Done',revision=revision+1,updated_at=clock_timestamp() where company='alislah' and passport_id=p.id and stage='okala';
  insert into workflow_private.records(company,country,stage,passport_id,candidate_name,passport_no,staff_name,status,created_by)values('alislah',p_country,'visa',p.id,p.name,p.passport_no,p.staff,'Done',auth.uid())
  on conflict(company,stage,passport_id) do update set status='Done',country=excluded.country,candidate_name=excluded.candidate_name,passport_no=excluded.passport_no,staff_name=excluded.staff_name,revision=workflow_private.records.revision+1,updated_at=clock_timestamp();
  insert into okala_private.notices(issuance_id)values(u.issuance_id);
  end if;
  -- External records do not enter normal finance/workflow/WhatsApp or an automatic Manpower transition.
 end if;
 update okala_private.uploads set committed_at=clock_timestamp() where id=u.id;
 insert into okala_private.history(group_id,member_id,actor_id,action,details)values(g.id,m.id,auth.uid(),case when p_visa then 'visa_issue' else 'document_upload' end,jsonb_build_object('documentId',u.document_id,'issueDate',u.issue_date));
 return okala_private.workspace(p_country,null);
exception when unique_violation then
 get stacked diagnostics conflict_constraint = CONSTRAINT_NAME;
 if conflict_constraint in('okala_issuances_passport_normalized','issuances_passport_id_key','issuances_processing_passport_key','issuances_member_id_key') then raise exception 'OKALA_VISA_EXISTS' using errcode='PT409';end if;
 raise exception 'REQUEST_CONFLICT' using errcode='PT409';
end$function$;


CREATE OR REPLACE FUNCTION okala_private.document(p_country text, p_document uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare d okala_private.documents;g okala_private.groups;m okala_private.members;begin
 select * into d from okala_private.documents where id=p_document;if not found then raise exception 'OKALA_DOCUMENT_NOT_FOUND' using errcode='PT404';end if;
 g:=okala_private.checked_group(d.group_id,p_country);if d.member_id is not null then m:=okala_private.checked_member(d.member_id,p_country);elsif not okala_private.can_edit() then raise exception 'OKALA_DOCUMENT_NOT_FOUND' using errcode='PT404';end if;
 if d.member_id is not null and (m.group_id is distinct from d.group_id or m.passport_id is distinct from d.passport_id or m.processing_passport_id is distinct from d.processing_passport_id) then raise exception 'OKALA_DOCUMENT_NOT_FOUND' using errcode='PT404';end if;
 return jsonb_build_object('id',d.id,'company','alislah','country',g.country,'groupId',g.id,'memberId',d.member_id,'passportId',d.passport_id,'issuanceId',d.issuance_id,'kind',d.kind,'name',d.name,'mime',d.mime,'size',d.byte_size,'sha256',d.sha256,'bucket','okala-visa-documents','path',d.path)||case when d.processing_passport_id is null then '{}'::jsonb else jsonb_build_object('processingPassportId',d.processing_passport_id) end;end$function$;


CREATE OR REPLACE FUNCTION okala_private.manpower_after_visa_commit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.kind='visa' and new.passport_id is not null and new.processing_passport_id is null then perform okala_private.handoff_paid_visa(new.passport_id);end if;
 return new;
end $function$;


-- Existing public RPC wrappers and existing function grants are unchanged.
-- No processing transition is invoked. Apply the EC fragment then the final workspace hook.

-- Local source fragment only. Apply after core.sql, before the final workspace hook.
-- External Visa transfer is manual, with no payment threshold; normal paid handoff is unchanged.
create table processing_private.manpower (
 id uuid primary key default gen_random_uuid(), company text not null default 'alislah' check(company='alislah'), country text not null,
 processing_passport_id uuid not null references processing_private.passports(id),
 issuance_id uuid not null unique references okala_private.issuances(id), passport_no text not null,
 status text not null default 'Not Ready' check(status in ('Not Ready','Ready','Processing','Done')),
 revision integer not null default 1 check(revision>0),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default clock_timestamp(),
 unique(company,processing_passport_id)
);
create index processing_manpower_country_created on processing_private.manpower(company,country,created_at,id);
create table processing_private.manpower_audit (
 id bigint generated always as identity primary key, record_id uuid not null references processing_private.manpower(id),
 actor_id uuid not null references auth.users(id), action text not null, from_revision integer, to_revision integer not null,
 created_at timestamptz not null default clock_timestamp()
);
create index processing_manpower_audit_record on processing_private.manpower_audit(record_id,id);
create table processing_private.ec_uploads (
 id uuid primary key, document_id uuid not null unique default gen_random_uuid(),
 company text not null default 'alislah' check(company='alislah'), country text not null,
 record_id uuid not null references processing_private.manpower(id), processing_passport_id uuid not null references processing_private.passports(id), passport_no text not null,
 revision integer not null check(revision>0), actor_id uuid not null references auth.users(id),
 name text not null check(length(name) between 1 and 200), mime text not null check(mime='application/pdf'),
 byte_size integer not null check(byte_size between 1 and 10485760), sha256 text not null check(sha256~'^[a-f0-9]{64}$'), path text not null unique,
 created_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null default clock_timestamp()+interval '30 minutes',
 verified_at timestamptz, committed_at timestamptz, result_revision integer
);
create index processing_ec_actor_created on processing_private.ec_uploads(actor_id,created_at);
create index processing_ec_record on processing_private.ec_uploads(record_id);
create table processing_private.ec_documents (
 id uuid primary key,upload_id uuid not null unique references processing_private.ec_uploads(id),
 company text not null check(company='alislah'),country text not null,
 record_id uuid not null references processing_private.manpower(id),processing_passport_id uuid not null references processing_private.passports(id),passport_no text not null,
 name text not null,mime text not null check(mime='application/pdf'),byte_size integer not null check(byte_size between 1 and 10485760),
 sha256 text not null check(sha256~'^[a-f0-9]{64}$'),path text not null unique,
 created_by uuid not null references auth.users(id),created_at timestamptz not null default clock_timestamp()
);
create index processing_ec_documents_record on processing_private.ec_documents(record_id);
create table processing_private.ec_current (
 record_id uuid primary key references processing_private.manpower(id),document_id uuid not null unique references processing_private.ec_documents(id)
);
alter table processing_private.manpower enable row level security;
alter table processing_private.manpower_audit enable row level security;
alter table processing_private.ec_uploads enable row level security;
alter table processing_private.ec_documents enable row level security;
alter table processing_private.ec_current enable row level security;
revoke all on processing_private.manpower,processing_private.manpower_audit,processing_private.ec_uploads,processing_private.ec_documents,processing_private.ec_current from public,anon,authenticated,service_role;
revoke all on sequence processing_private.manpower_audit_id_seq from public,anon,authenticated,service_role;

create function processing_private.checked_record(p_country text,p_record uuid,p_write boolean default false)
returns processing_private.manpower language plpgsql stable security definer set search_path='' as $$
declare r processing_private.manpower;p processing_private.passports;
begin
 perform processing_private.authorize(p_country);
 select * into r from processing_private.manpower where id=p_record and company='alislah' and country=p_country;
 if not found then raise exception 'MANPOWER_NOT_FOUND' using errcode='PT404';end if;
 p:=processing_private.checked_passport(r.processing_passport_id,p_country);
 if p.passport_no is distinct from r.passport_no or not exists(
  select 1 from okala_private.issuances i
  join okala_private.members m on m.id=i.member_id and m.group_id=i.group_id and m.company='alislah'
   and m.passport_id is null and m.processing_passport_id=p.id and m.passport_no=p.passport_no and m.archived_at is null
  join okala_private.groups g on g.id=i.group_id and g.company='alislah' and g.country=p_country and g.archived_at is null
  join okala_private.documents d on d.id=i.document_id and d.issuance_id=i.id and d.member_id=m.id and d.group_id=g.id
   and d.passport_id is null and d.processing_passport_id=p.id and d.kind='visa'
  join okala_private.uploads u on u.id=d.upload_id and u.document_id=d.id and u.issuance_id=i.id
   and u.passport_id is null and u.processing_passport_id=p.id and u.passport_no=p.passport_no
   and u.country=p_country and u.kind='visa' and u.verified_at is not null and u.committed_at is not null
  where i.id=r.issuance_id and i.passport_id is null and i.processing_passport_id=p.id and i.passport_no=p.passport_no
 ) then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
 return r;
end $$;

-- Private insertion helper, reached only through the explicit manual-transfer wrapper below.
create function processing_private.handoff_visa(p_country text,p_issuance uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare i okala_private.issuances;m okala_private.members;p processing_private.passports;r processing_private.manpower;
begin
 perform processing_private.authorize(p_country);
 select issued.* into i from okala_private.issuances issued join okala_private.groups g on g.id=issued.group_id and g.company='alislah' and g.country=p_country where issued.id=p_issuance and issued.passport_id is null;
 if not found or i.processing_passport_id is null then raise exception 'MANPOWER_NOT_FOUND' using errcode='PT404';end if;
 p:=processing_private.checked_passport(i.processing_passport_id,p_country);
 perform 1 from processing_private.passports where id=p.id for update;
 m:=okala_private.checked_member(i.member_id,p_country,true);
 if m.processing_passport_id is distinct from p.id or m.passport_no is distinct from p.passport_no
  or m.archived_at is not null or i.passport_no is distinct from p.passport_no
  or not exists(select 1 from okala_private.groups g where g.id=i.group_id and g.id=m.group_id and g.company='alislah' and g.country=p_country and g.archived_at is null)
  or not exists(select 1 from okala_private.documents d join okala_private.uploads u on u.id=d.upload_id
   where d.id=i.document_id and d.issuance_id=i.id and d.member_id=m.id and d.group_id=i.group_id and d.kind='visa'
    and d.passport_id is null and d.processing_passport_id=p.id and u.document_id=d.id and u.issuance_id=i.id
    and u.member_id=m.id and u.group_id=i.group_id and u.passport_id is null and u.processing_passport_id=p.id
    and u.passport_no=p.passport_no and u.country=p_country and u.kind='visa' and u.verified_at is not null and u.committed_at is not null)
 then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
 select * into r from processing_private.manpower where company='alislah' and processing_passport_id=p.id;
 if found then
  if r.issuance_id is distinct from i.id or r.country is distinct from p_country or r.passport_no is distinct from p.passport_no
   then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
  return r.id;
 end if;
 insert into processing_private.manpower(country,processing_passport_id,issuance_id,passport_no,created_by)
 values(p_country,p.id,i.id,p.passport_no,auth.uid()) returning * into r;
 insert into processing_private.manpower_audit(record_id,actor_id,action,to_revision)values(r.id,auth.uid(),'processing_visa_handoff',1);
 return r.id;
end $$;

create function processing_private.manpower_status(p_country text,p_record uuid,p_passport uuid,p_revision integer,p_status text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r processing_private.manpower;
begin
 perform processing_private.authorize(p_country);
 if p_status='Done' then raise exception 'MANPOWER_EC_REQUIRED' using errcode='22023';end if;
 if p_status is null or p_status not in('Not Ready','Ready','Processing') or p_record is null or p_passport is null or p_revision is null or p_revision<1
 then raise exception 'INVALID_MANPOWER_EC_INPUT' using errcode='22023';end if;
 perform processing_private.checked_passport(p_passport,p_country);
 perform 1 from processing_private.passports where id=p_passport for update;
 perform 1 from processing_private.manpower where id=p_record for update;
 r:=processing_private.checked_record(p_country,p_record,true);
 if r.processing_passport_id is distinct from p_passport or r.revision is distinct from p_revision then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
 if r.status<>p_status then
  update processing_private.manpower set status=p_status,revision=revision+1,updated_at=clock_timestamp()where id=r.id;
  insert into processing_private.manpower_audit(record_id,actor_id,action,from_revision,to_revision)values(r.id,auth.uid(),'status',r.revision,r.revision+1);
 end if;
 return okala_private.workspace(p_country,null);
end $$;

CREATE OR REPLACE FUNCTION processing_private.ec_context(p_country text, p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u processing_private.ec_uploads;r processing_private.manpower;
begin
 select * into u from processing_private.ec_uploads where id=p_request;
 if not found then raise exception 'MANPOWER_EC_UPLOAD_NOT_FOUND' using errcode='PT404';end if;
 if u.actor_id is distinct from auth.uid() or u.company<>'alislah' or u.country is distinct from p_country then raise exception 'MEDICAL_PAYMENT_ACCESS_DENIED' using errcode='42501';end if;
 r:=processing_private.checked_record(p_country,u.record_id,true);
 if r.processing_passport_id<>u.processing_passport_id or r.passport_no<>u.passport_no then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
 if u.committed_at is null then
  if u.expires_at<clock_timestamp() then raise exception 'MANPOWER_EC_UPLOAD_EXPIRED' using errcode='PT409';end if;
  if r.revision<>u.revision then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
 end if;
 return jsonb_build_object('requestId',u.id,'documentId',u.document_id,'company','alislah','country',u.country,'recordId',u.record_id,
 'passportId',null,'processingPassportId',u.processing_passport_id,'passportNo',u.passport_no,'revision',u.revision,'actorId',u.actor_id,'name',u.name,'mime',u.mime,
 'size',u.byte_size,'sha256',u.sha256,'bucket','manpower-ec-documents','path',u.path,'expiresAt',u.expires_at,
 'verified',u.verified_at is not null,'committed',u.committed_at is not null);
end $function$;

CREATE OR REPLACE FUNCTION processing_private.ec_prepare(p_country text, p_request uuid, p_record uuid, p_passport uuid, p_revision integer, p_name text, p_mime text, p_size integer, p_sha256 text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r processing_private.manpower;u processing_private.ec_uploads;doc uuid:=gen_random_uuid();
begin
 perform processing_private.authorize(p_country);
 if p_request is null or p_record is null or p_passport is null or p_revision is null or p_revision<1
 or p_name is null or length(p_name)not between 1 and 200 or p_name~'[[:cntrl:]/]' or position(chr(92)in p_name)>0
 or p_mime is distinct from 'application/pdf' or p_size is null or p_size not between 1 and 10485760
 or p_sha256 is null or p_sha256!~'^[a-f0-9]{64}$' then raise exception 'INVALID_MANPOWER_EC_INPUT' using errcode='22023';end if;
 -- Passport before record before intent; same order used by status and commit.
 perform processing_private.checked_passport(p_passport,p_country);
 perform 1 from processing_private.passports where id=p_passport for update;
 perform 1 from processing_private.manpower where id=p_record for update;
 r:=processing_private.checked_record(p_country,p_record,true);
 if r.processing_passport_id<>p_passport then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
 select * into u from processing_private.ec_uploads where id=p_request;
 if found then
  if u.actor_id is distinct from auth.uid() or u.country is distinct from p_country or u.record_id<>p_record or u.processing_passport_id<>p_passport
   or u.revision<>p_revision or u.name<>p_name or u.mime<>p_mime or u.byte_size<>p_size or u.sha256<>p_sha256
  then raise exception 'MANPOWER_EC_REQUEST_CONFLICT' using errcode='PT409';end if;
  return processing_private.ec_context(p_country,p_request);
 end if;
 if r.revision<>p_revision then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
 if(select count(*)from processing_private.ec_uploads where actor_id=auth.uid() and created_at>clock_timestamp()-interval '30 minutes')>=20
 then raise exception 'MANPOWER_EC_UPLOAD_RATE_LIMITED' using errcode='P0429';end if;
 insert into processing_private.ec_uploads(id,document_id,country,record_id,processing_passport_id,passport_no,revision,actor_id,name,mime,byte_size,sha256,path)
 values(p_request,doc,p_country,r.id,r.processing_passport_id,r.passport_no,r.revision,auth.uid(),p_name,p_mime,p_size,p_sha256,'alislah/processing/'||r.id::text||'/'||doc::text);
 return processing_private.ec_context(p_country,p_request);
end $function$;

CREATE OR REPLACE FUNCTION processing_private.ec_verified(p_request uuid, p_actor uuid, p_sha256 text, p_size integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u processing_private.ec_uploads;
begin
 select * into u from processing_private.ec_uploads where id=p_request for update;
 if not found or u.actor_id is distinct from p_actor or u.sha256 is distinct from p_sha256 or u.byte_size is distinct from p_size
 then raise exception 'MANPOWER_EC_UPLOAD_CHANGED' using errcode='PT409';end if;
 if u.committed_at is not null or u.verified_at is not null then return true;end if;
 if u.expires_at<clock_timestamp() then raise exception 'MANPOWER_EC_UPLOAD_EXPIRED' using errcode='PT409';end if;
 update processing_private.ec_uploads set verified_at=clock_timestamp()where id=u.id;
 return true;
end $function$;

CREATE OR REPLACE FUNCTION processing_private.ec_commit(p_country text, p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u processing_private.ec_uploads;r processing_private.manpower;
begin
 perform processing_private.ec_context(p_country,p_request);
 select * into u from processing_private.ec_uploads where id=p_request;
 perform 1 from processing_private.passports where id=u.processing_passport_id for update;
 perform 1 from processing_private.manpower where id=u.record_id for update;
 select * into u from processing_private.ec_uploads where id=p_request for update;
 perform processing_private.ec_context(p_country,p_request);
 -- A replay cannot restore Done or overwrite a newer EC after later edits.
 if u.committed_at is not null then return okala_private.workspace(p_country,null);end if;
 if u.verified_at is null then raise exception 'MANPOWER_EC_UPLOAD_UNVERIFIED' using errcode='PT409';end if;
 r:=processing_private.checked_record(p_country,u.record_id,true);
 if u.path<>'alislah/processing/'||r.id::text||'/'||u.document_id::text then raise exception 'MANPOWER_EC_UPLOAD_CHANGED' using errcode='PT409';end if;
 insert into processing_private.ec_documents(id,upload_id,company,country,record_id,processing_passport_id,passport_no,name,mime,byte_size,sha256,path,created_by)
 values(u.document_id,u.id,u.company,u.country,u.record_id,u.processing_passport_id,u.passport_no,u.name,u.mime,u.byte_size,u.sha256,u.path,u.actor_id);
 insert into processing_private.ec_current(record_id,document_id)values(r.id,u.document_id)
 on conflict(record_id)do update set document_id=excluded.document_id;
 update processing_private.manpower set status='Done',revision=revision+1,updated_at=clock_timestamp() where id=r.id;
 insert into processing_private.manpower_audit(record_id,actor_id,action,from_revision,to_revision)values(r.id,auth.uid(),'ec_verified_done',r.revision,r.revision+1);
 update processing_private.ec_uploads set committed_at=clock_timestamp(),result_revision=r.revision+1 where id=u.id;
 return okala_private.workspace(p_country,null);
end $function$;

CREATE OR REPLACE FUNCTION processing_private.ec_document(p_country text, p_document uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d processing_private.ec_documents;r processing_private.manpower;
begin
 select * into d from processing_private.ec_documents where id=p_document and company='alislah' and country=p_country;
 if not found then raise exception 'MANPOWER_EC_DOCUMENT_NOT_FOUND' using errcode='PT404';end if;
 r:=processing_private.checked_record(p_country,d.record_id);
 if r.processing_passport_id<>d.processing_passport_id or r.passport_no<>d.passport_no then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
 return jsonb_build_object('id',d.id,'company',d.company,'country',d.country,'recordId',d.record_id,'passportId',null,'processingPassportId',d.processing_passport_id,'passportNo',d.passport_no,
 'kind','ec','name',d.name,'mime',d.mime,'size',d.byte_size,'sha256',d.sha256,'bucket','manpower-ec-documents','path',d.path);
end $function$;

create function processing_private.ec_public(p_record uuid,p_country text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare doc uuid;d jsonb;
begin
 perform processing_private.checked_record(p_country,p_record);
 select d.id into doc from processing_private.ec_current c
 join processing_private.ec_documents d on d.id=c.document_id and d.record_id=c.record_id and d.company='alislah' and d.country=p_country
 where c.record_id=p_record;
 if not found then return null;end if;
 d:=processing_private.ec_document(p_country,doc);
 return d-array['company','country','passportNo','bucket','path'];
end $$;

create function processing_private.workspace(p_country text,p_group uuid,p_base jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb;active_ids jsonb;
begin
 -- Normal staff retain their exact existing view. External identities are editor-only.
 if not okala_private.can_edit() then return p_base;end if;
 perform processing_private.authorize(p_country);
 if p_base->>'companyId' is distinct from 'alislah' or p_base->>'country' is distinct from p_country
  or jsonb_typeof(p_base->'visas') is distinct from 'array' or jsonb_typeof(p_base->'manpower') is distinct from 'array'
  or jsonb_typeof(p_base->'activeVisaIds') is distinct from 'array'
 then raise exception 'INVALID_OKALA_INPUT' using errcode='22023';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',r.id,'source','processing-only','passportId',null,'processingPassportId',p.id,'sourceOffice',p.source_office,
  'name',p.name,'passportNo',p.passport_no,'staff',null,'status',r.status,'revision',r.revision,
  'visa',visible.v,'ecDocument',processing_private.ec_public(r.id,p_country))order by r.created_at,r.id),'[]'::jsonb)
 into rows
 from processing_private.manpower r
 join processing_private.passports p on p.id=r.processing_passport_id and p.company='alislah' and p.country=p_country and p.passport_no=r.passport_no
 join lateral(select v from jsonb_array_elements(p_base->'visas')v where v->>'issuanceId'=r.issuance_id::text
  and v->>'source'='processing-only' and v->'passportId'='null'::jsonb and v->>'processingPassportId'=p.id::text
  and v->>'passportNo'=p.passport_no and(p_group is null or v->>'groupId'=p_group::text))visible on true
 where r.company='alislah' and r.country=p_country;
 select coalesce(jsonb_agg(v order by ord),'[]'::jsonb)into active_ids
 from jsonb_array_elements(p_base->'activeVisaIds')with ordinality a(v,ord)
 where not exists(select 1 from jsonb_array_elements(rows)x where x->'visa'->'issuanceId'=v);
 return p_base||jsonb_build_object('manpower',(p_base->'manpower')||rows,'activeVisaIds',active_ids);
end $$;

create function public.app_processing_manpower_status(p_country text,p_record uuid,p_passport uuid,p_revision integer,p_status text) returns jsonb language sql security definer set search_path='' as $$select processing_private.manpower_status(p_country,p_record,p_passport,p_revision,p_status)$$;
revoke all on function public.app_processing_manpower_status(text,uuid,uuid,integer,text)from public,anon,authenticated,service_role;
grant execute on function public.app_processing_manpower_status(text,uuid,uuid,integer,text)to authenticated;

create function public.app_processing_ec_prepare(p_country text,p_request uuid,p_record uuid,p_passport uuid,p_revision integer,p_name text,p_mime text,p_size integer,p_sha256 text) returns jsonb language sql security definer set search_path='' as $$select processing_private.ec_prepare(p_country,p_request,p_record,p_passport,p_revision,p_name,p_mime,p_size,p_sha256)$$;
revoke all on function public.app_processing_ec_prepare(text,uuid,uuid,uuid,integer,text,text,integer,text)from public,anon,authenticated,service_role;
grant execute on function public.app_processing_ec_prepare(text,uuid,uuid,uuid,integer,text,text,integer,text)to authenticated;

create function public.app_processing_ec_context(p_country text,p_request uuid) returns jsonb language sql security definer set search_path='' as $$select processing_private.ec_context(p_country,p_request)$$;
revoke all on function public.app_processing_ec_context(text,uuid)from public,anon,authenticated,service_role;
grant execute on function public.app_processing_ec_context(text,uuid)to authenticated;

create function public.app_processing_ec_verified(p_request uuid,p_actor uuid,p_sha256 text,p_size integer) returns boolean language sql security definer set search_path='' as $$select processing_private.ec_verified(p_request,p_actor,p_sha256,p_size)$$;
revoke all on function public.app_processing_ec_verified(uuid,uuid,text,integer)from public,anon,authenticated,service_role;
grant execute on function public.app_processing_ec_verified(uuid,uuid,text,integer)to service_role;

create function public.app_processing_ec_commit(p_country text,p_request uuid) returns jsonb language sql security definer set search_path='' as $$select processing_private.ec_commit(p_country,p_request)$$;
revoke all on function public.app_processing_ec_commit(text,uuid)from public,anon,authenticated,service_role;
grant execute on function public.app_processing_ec_commit(text,uuid)to authenticated;

create function public.app_processing_ec_document(p_country text,p_document uuid) returns jsonb language sql security definer set search_path='' as $$select processing_private.ec_document(p_country,p_document)$$;
revoke all on function public.app_processing_ec_document(text,uuid)from public,anon,authenticated,service_role;
grant execute on function public.app_processing_ec_document(text,uuid)to authenticated;


create function processing_private.manpower_transfer(p_country text,p_issuance uuid,p_passport uuid,p_member uuid,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i okala_private.issuances;m okala_private.members;g okala_private.groups;existing processing_private.manpower;
begin
 perform processing_private.authorize(p_country);
 if p_issuance is null or p_passport is null or p_member is null or p_revision is null or p_revision<1
 then raise exception 'INVALID_MANPOWER_EC_INPUT' using errcode='22023';end if;
 select issued.* into i from okala_private.issuances issued
 join okala_private.groups grp on grp.id=issued.group_id and grp.company='alislah' and grp.country=p_country
 where issued.id=p_issuance and issued.passport_id is null and issued.processing_passport_id=p_passport and issued.member_id=p_member;
 if not found then raise exception 'MANPOWER_NOT_FOUND' using errcode='PT404';end if;
 perform processing_private.checked_passport(p_passport,p_country);
 -- Follow Visa commit's parent-before-child order, so a concurrent edit cannot
 -- change the reviewed member snapshot while a new transfer is being recorded.
 g:=okala_private.checked_group(i.group_id,p_country,true);
 perform 1 from okala_private.groups where id=g.id for update;
 perform 1 from okala_private.members where id=i.member_id for update;
 g:=okala_private.checked_group(i.group_id,p_country,true);
 m:=okala_private.checked_member(i.member_id,p_country,true);
 if g.archived_at is not null or m.archived_at is not null or m.processing_passport_id is distinct from p_passport
  or m.passport_id is not null or m.passport_no is distinct from i.passport_no
 then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
 select * into existing from processing_private.manpower where company='alislah' and processing_passport_id=p_passport;
 if found then
  if existing.issuance_id is distinct from i.id or existing.country is distinct from p_country or existing.passport_no is distinct from m.passport_no
   then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
  perform processing_private.checked_record(p_country,existing.id,true);
  return okala_private.workspace(p_country,null);
 end if;
 if m.revision is distinct from p_revision then raise exception 'MANPOWER_CHANGED' using errcode='PT409';end if;
 perform processing_private.handoff_visa(p_country,p_issuance);
 return okala_private.workspace(p_country,null);
end $$;

create function public.app_processing_manpower_transfer(p_country text,p_issuance uuid,p_passport uuid,p_member uuid,p_revision integer)
returns jsonb language sql security definer set search_path='' as $$select processing_private.manpower_transfer(p_country,p_issuance,p_passport,p_member,p_revision)$$;
revoke all on function public.app_processing_manpower_transfer(text,uuid,uuid,uuid,integer)from public,anon,authenticated,service_role;
grant execute on function public.app_processing_manpower_transfer(text,uuid,uuid,uuid,integer)to authenticated;

-- The private schema is unreachable to Data API callers; only the wrappers above are granted.
revoke all on all functions in schema processing_private from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION okala_private.workspace(p_country text, p_group uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare base jsonb;rows jsonb;
begin
 base:=okala_private.workspace_before_ec(p_country,p_group);
 select coalesce(jsonb_agg(row||jsonb_build_object('ecDocument',manpower_private.ec_public((row->>'id')::bigint,p_country))order by ordinality),'[]'::jsonb)
 into rows from jsonb_array_elements(base->'manpower')with ordinality as item(row,ordinality);
 return processing_private.workspace(p_country,p_group,base||jsonb_build_object('manpower',rows));
end $function$;

notify pgrst, 'reload schema';
commit;
