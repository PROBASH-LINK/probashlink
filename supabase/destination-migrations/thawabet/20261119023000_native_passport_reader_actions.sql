-- Project-bound native Passport Reader actions. End-user EXECUTE stays closed until the real local onboarding, role, record access, and Central revocation path are verified.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='3s';
DO $check$ BEGIN
 IF NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz') THEN RAISE EXCEPTION 'WRONG_DESTINATION_PROJECT'; END IF;
END $check$;
CREATE SCHEMA IF NOT EXISTS app_private;
CREATE FUNCTION public.app_passport_reader_actor(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a jsonb; r text; binding jsonb;
begin
 if p_company is distinct from 'thawabet' or auth.uid() is null or not exists(
  select 1 from lead_inbox.installation where singleton and agency='thawabet' and project_ref='yuiwevtkskpnadgxshoz')
 then raise exception 'PASSPORT_READER_ACCESS_DENIED' using errcode='42501';end if;
 binding:=public.company_business_binding(p_company);
 if binding->>'subject' is distinct from auth.uid()::text or binding->>'company' is distinct from p_company
 or binding->>'project_ref' is distinct from 'yuiwevtkskpnadgxshoz' or app_private.session_is_active() is not true
 or app_private.employee_account_ready(auth.uid()) is not true then raise exception 'PASSPORT_READER_ACCESS_DENIED' using errcode='42501';end if;
 a:=public.app_my_thawabet_access();
 if a->>'company' is distinct from p_company or a->>'role' is distinct from binding->>'company_role'
 or nullif(binding->>'target_staff','') is null or a->>'id' is distinct from binding->>'target_staff'
 then raise exception 'PASSPORT_READER_ACCESS_DENIED' using errcode='42501';end if;
 r:=case a->>'role' when 'owner' then 'Admin' when 'admin' then 'Admin' when 'hr' then 'HR' when 'staff' then 'Staff' when 'operations' then 'Operations' end;
 if r is null then raise exception 'PASSPORT_READER_ACCESS_DENIED' using errcode='42501';end if;
 return a||jsonb_build_object('company',p_company,'role',r);
end $function$;
REVOKE ALL ON FUNCTION public.app_passport_reader_actor(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION app_private.passport_reader_can_read(p_company text, p_id bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a jsonb:=public.app_passport_reader_actor(p_company);ok boolean;doc jsonb;
begin
 if a->>'role'='Operations' then
  -- The existing Operations record API intentionally permits the existing company passport workspace.
  doc:=public.app_operations_passport_page(p_company,'record',0,'','All','',p_id);
  return coalesce(doc->>'company'=p_company and doc->'passport'->>'id'=p_id::text,false);
 end if;
 execute format('select %I.can_staff_record($1,''passport'',$2)',p_company||'_private') into ok using auth.uid(),p_id::text;
 return coalesce(ok,false);
end $function$;
REVOKE ALL ON FUNCTION app_private.passport_reader_can_read(text, bigint) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION app_private.passport_reader_can_register(p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a jsonb:=public.app_passport_reader_actor(p_company);
begin
 if a->>'role' not in('Admin','HR','Operations') or (p_company='thawabet' and a->>'role'<>'Operations') then raise exception 'PASSPORT_READER_ACCESS_DENIED' using errcode='42501';end if;
 return a;
end $function$;
REVOKE ALL ON FUNCTION app_private.passport_reader_can_register(text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.app_passport_reader_file(p_company text, p_ref uuid, p_registered boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a jsonb:=public.app_passport_reader_actor(p_company);f public.passport_reader_files%rowtype;
begin
 select * into f from public.passport_reader_files where id=p_ref and company=p_company;
 if not found then raise exception 'PASSPORT_FILE_REQUIRED' using errcode='42501';end if;
 if p_registered then
  if f.passport_id is null or not app_private.passport_reader_can_read(p_company,f.passport_id) then raise exception 'PASSPORT_FILE_REQUIRED' using errcode='42501';end if;
 else
  perform app_private.passport_reader_can_register(p_company);
  if f.actor_id<>auth.uid() or f.passport_id is not null then raise exception 'PASSPORT_FILE_REQUIRED' using errcode='42501';end if;
  if f.expires_at<now() then raise exception 'PASSPORT_FILE_EXPIRED' using errcode='22023';end if;
 end if;
 return to_jsonb(f);
end $function$;
REVOKE ALL ON FUNCTION public.app_passport_reader_file(text, uuid, boolean) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.app_passport_reader_upload(p_company text, p_kind text, p_mime text, p_size integer, p_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a jsonb:=app_private.passport_reader_can_register(p_company);f public.passport_reader_files%rowtype;fid uuid:=gen_random_uuid();
begin
 if p_kind is null or p_kind not in('passport','photo') or p_mime is null or p_mime not in('image/jpeg','image/png','image/webp','application/pdf') or(p_kind='photo' and p_mime='application/pdf') or p_size is null or p_size not between 1 and 5242880 or p_name is null or length(p_name) not between 1 and 180 or p_name~'[[:cntrl:]]' then raise exception 'INVALID_PASSPORT' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('passport-reader-upload:'||auth.uid()::text,0));
 if (select count(*) from public.passport_reader_files where actor_id=auth.uid() and created_at>now()-interval '1 hour')>=30 then raise exception 'PASSPORT_READER_RATE_LIMITED' using errcode='P0429';end if;
 insert into public.passport_reader_files(id,company,actor_id,kind,path,mime_type,byte_size,file_name) values(fid,p_company,auth.uid(),p_kind,p_company||'/'||auth.uid()::text||'/'||fid::text,p_mime,p_size,p_name) returning * into f;
 return jsonb_build_object('id',f.id,'path',f.path,'company',f.company);
end $function$;
REVOKE ALL ON FUNCTION public.app_passport_reader_upload(text, text, text, integer, text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
