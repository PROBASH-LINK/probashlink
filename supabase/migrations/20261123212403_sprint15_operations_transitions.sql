-- Optional AL ISLAH adapter for the original transactional Operations writer.
-- Never advance a final outcome or bypass an enabled central workflow command.
begin;
create function app_private.s15_operations_ready(stage text) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare allowed boolean;
begin
  if stage not in ('medical','flight') or current_setting('session_replication_role')<>'origin'
    or not app_private.s15_table('passport_list') or not app_private.s15_table('app_record_ownership')
    or not exists(select from pg_class c where c.oid=to_regclass('app_private.operations_work_audit') and c.relrowsecurity
      and not has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')
      and not has_table_privilege('anon',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE')) then return false; end if;
  if exists(select from (values
    ('public.app_operations_work_update(text,bigint,text,text,text)','d2b53ef251402d3d5bcec6590b32534b'),
    ('app_private.operations_actor(text)','f448d73713b48cf1d745ac35a9e76af7'),
    ('app_private.operations_work_record(jsonb)','f8bfb5dc07e7b0634bce1b812bde75d1'),
    ('app_private.operations_staff_aliases(text,bigint)','e9e408b38fed84dfc043824c29011726'),
    ('app_private.workspace_actor()','831d4218e5cbedd290eae067064a723e'),
    ('app_private.staff_edit_aliases(text,bigint)','ac42abf28a26f2c19c95ea5c1a75b81c')
    ) needed(signature,hash) left join pg_proc p on p.oid=to_regprocedure(needed.signature)
    where md5(pg_get_functiondef(p.oid)) is distinct from needed.hash) then return false; end if;
  if exists(select from (values
    ('medical_payment_passport_guard','7046b103017b3e50cdf56964e2aa755a','6ed349880b9b7119261945f8ca4bd1ef'),
    ('zzzz_central_services_guard','bb44283e6affad81ccb4fde0d5114d05','cd5320834c2f2f79caf8a19733bd5dcb'),
    ('fresh_workflow_medical_sync','104896b21f90094b6f6778395f421dcf','0d2bf326f7d87d6b6b9e6c88f7ea2a66')
    ) needed(name,ddl,body) left join pg_trigger t on t.tgrelid=to_regclass('public.passport_list')
      and t.tgname=needed.name and t.tgenabled in ('A','O') and not t.tgisinternal
    where (stage='medical' or needed.name<>'fresh_workflow_medical_sync') and
      (md5(pg_get_triggerdef(t.oid)) is distinct from needed.ddl or md5(pg_get_functiondef(t.tgfoid)) is distinct from needed.body)) then return false; end if;
  execute 'select count(*)=1 and bool_and(enforcement_enabled is false) from central_services_private.company_config where company=$1'
    into allowed using 'alislah';
  return coalesce(allowed,false);
exception when undefined_table or undefined_column or invalid_schema_name then return false;
end $$;

create function app_private.s15_operations_offer(p_role text,p_agency text,p_section text,p_id bigint) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare base jsonb:=jsonb_build_object('role',p_role,'agencyId',p_agency,'section',p_section,'id',p_id::text);
  disabled jsonb:=jsonb_build_object('available',false,'current',null,'revision',null,'options','[]'::jsonb);
  subject uuid:=app_private.s11_actor(); org uuid; native jsonb; entry jsonb; stored text; current_status text; row_version text;
  proposed text[]; field_name text; fingerprint text;
begin
  if p_role is distinct from 'operations_staff' or p_agency is distinct from 'alislah' or p_section is null or p_section not in ('medical','flight') or
    not coalesce(app_private.s15_keys(p_role,p_agency) ?& array[p_section||'.view',p_section||'.edit'],false) then raise insufficient_privilege; end if;
  if p_id is null or p_id<1 then raise invalid_parameter_value; end if;
  org:=app_private.s15_org(p_agency);
  if org is null or not app_private.s15_operations_ready(p_section) then return base||disabled; end if;
  native:=app_private.operations_actor(p_agency);
  if native->>'company' is distinct from p_agency or not exists(select from public.app_memberships m where m.user_id=subject
    and m.organization_id=org and m.active and m.verified_at is not null and m.portal='management' and m.legacy_table='staff_list'
    and 'portal.management'=any(m.permissions) and m.legacy_id::text=native->>'id') or not app_private.s15_bound(org,'passport_list',p_id::text,subject)
    or not exists(select from public.app_record_ownership o where o.table_name='passport_list' and o.record_id=p_id::text
      and o.organization_id=org and o.assigned_user_id=subject and o.verified_at is not null) then raise insufficient_privilege;end if;
  select to_jsonb(p),p.xmin::text into entry,row_version from public.passport_list p where p.id=p_id
    and btrim(p.staff)=any(app_private.s15_staff_aliases(p_agency)) and (native->'aliases')?lower(btrim(p.staff));
  if entry is null then raise insufficient_privilege; end if;
  field_name:=case p_section when 'medical' then 'medical_status' else 'ticket_status' end;
  if not entry?field_name then return base||disabled; end if;
  stored:=entry->>field_name; current_status:=upper(btrim(stored));
  if p_section='medical' and coalesce(current_status,'') in ('','PENDING','IN-PROGRESS','UNDER REVIEW')
    and entry?'is_medical_done' and (entry->'is_medical_done'='false'::jsonb or entry->'is_medical_done'='null'::jsonb) then
    proposed:=array_remove(array['IN-PROGRESS','UNDER REVIEW'],current_status);
  elsif p_section='flight' and coalesce(current_status,'') in ('','PENDING','NOT BOOKED')
    and entry ?& array['status','flight_date'] and lower(coalesce(btrim(entry->>'status'),''))<>'flight confirmed'
    and nullif(btrim(entry->>'flight_date'),'') is null and nullif(btrim(entry->>'ticket_pdf'),'') is null then
    proposed:=array['BOOKING'];
  else return base||disabled; end if;
  fingerprint:=encode(sha256(convert_to(jsonb_build_array(subject,org,p_role,p_agency,p_section,p_id,stored,row_version)::text,'UTF8')),'hex');
  return base||jsonb_build_object('available',true,'current',current_status,'revision',fingerprint,'options',proposed);
end $$;

create function public.s15_staff_workflow_options(p_role text,p_agency text,p_section text,p_id bigint) returns jsonb
language sql stable security definer set search_path='' as $$select app_private.s15_operations_offer($1,$2,$3,$4)$$;

create function public.s15_staff_workflow_update(p_role text,p_agency text,p_section text,p_id bigint,p_value text,p_expected text,p_confirmed boolean) returns jsonb
language plpgsql volatile security definer set search_path='' set statement_timeout='8s' as $$
declare offer jsonb; saved jsonb; org uuid; previous text; field_name text; actor uuid:=app_private.s11_actor(); prior_audit bigint;
begin
  if p_confirmed is not true or p_id is null or p_id<1 or p_expected is null or p_expected!~'^[0-9a-f]{64}$' or p_value is null
    or not ((p_section='medical' and p_value in ('IN-PROGRESS','UNDER REVIEW')) or (p_section='flight' and p_value='BOOKING'))
    then raise invalid_parameter_value; end if;
  if p_role is distinct from 'operations_staff' or p_agency is distinct from 'alislah' or p_section is null then raise insufficient_privilege;end if;
  perform app_private.s15_lock(p_role,p_agency,array[p_section||'.view',p_section||'.edit']);
  if not app_private.s15_operations_ready(p_section) then raise exception 'WORKFLOW_UNAVAILABLE' using errcode='55000';end if;
  perform 1 from central_services_private.company_config where company=p_agency for share;
  org:=app_private.s15_org(p_agency);
  perform 1 from public.app_organizations o where o.id=org and o.active for share;
  if not found then raise insufficient_privilege;end if;
  perform 1 from public.app_memberships m join public.staff_list s on s.id::text=m.legacy_id
    where m.user_id=actor and m.organization_id=org and m.active and m.verified_at is not null
    and m.legacy_table='staff_list' and m.portal='management' and s.role='Operations' for share of m,s;
  if not found then raise insufficient_privilege;end if;
  perform 1 from public.app_record_ownership o where o.table_name='passport_list' and o.record_id=p_id::text and o.organization_id=org
    and o.assigned_user_id=actor and o.verified_at is not null for share;
  if not found then raise insufficient_privilege;end if;
  field_name:=case p_section when 'medical' then 'medical_status' else 'ticket_status' end;
  select to_jsonb(p)->>field_name into previous from public.passport_list p where p.id=p_id for update;
  offer:=app_private.s15_operations_offer(p_role,p_agency,p_section,p_id);
  if offer->>'revision' is distinct from p_expected then raise serialization_failure;end if;
  if (offer->>'available')::boolean is not true or not ((offer->'options')?p_value) then raise insufficient_privilege;end if;
  select max(id) into prior_audit from app_private.operations_work_audit where actor_id=actor and company=p_agency and passport_id=p_id;
  saved:=public.app_operations_work_update(p_agency,p_id,field_name,p_value,previous);
  if saved->'record'->>'id' is distinct from p_id::text or saved->'record'->>field_name is distinct from p_value or
    not exists(select from app_private.operations_work_audit where company=p_agency and actor_id=actor and passport_id=p_id and field=field_name
      and id>coalesce(prior_audit,0) and previous_value is not distinct from previous and new_value=p_value) then
    raise exception 'WORKFLOW_PERSISTENCE_UNCONFIRMED' using errcode='55000';end if;
  return jsonb_build_object('ok',true,'role',p_role,'agencyId',p_agency,'section',p_section,'id',p_id::text,'value',p_value);
end $$;

revoke all on function app_private.s15_operations_ready(text),app_private.s15_operations_offer(text,text,text,bigint),
 public.s15_staff_workflow_options(text,text,text,bigint), public.s15_staff_workflow_update(text,text,text,bigint,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.s15_staff_workflow_options(text,text,text,bigint), public.s15_staff_workflow_update(text,text,text,bigint,text,text,boolean) to authenticated;
commit;
