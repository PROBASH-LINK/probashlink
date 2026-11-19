-- Inert until the actual project's matching private intake/assignment stack and company configuration exist.
begin;
do $g$ begin
 if not exists(select 1 from lead_inbox.installation where singleton and agency='mahmuda' and project_ref='pkvklrqjievifymscozs')
 then raise exception 'UNVERIFIED_DESTINATION';end if;
end $g$;
create function public.company_owned_website_intake(p_project text,p_company text,p_request_id uuid,p_token_hash text,
 p_name text,p_mobile text,p_text text,p_consent boolean,p_kind text) returns jsonb language plpgsql security definer set search_path='' as $gate$
declare handler regprocedure:=to_regprocedure('public.app_mahmuda_website_intake(uuid,text,text,text,text,boolean,text)');
 ingest regprocedure:=to_regprocedure('ai_private.customer_chat_ingest(text,uuid,uuid,boolean,text)');
 result jsonb;
begin
 if p_project is distinct from 'pkvklrqjievifymscozs' or p_company is distinct from 'mahmuda' or not exists(
   select 1 from lead_inbox.installation where singleton and agency='mahmuda' and project_ref='pkvklrqjievifymscozs')
 then raise exception 'UNVERIFIED_DESTINATION' using errcode='42501';end if;
 if handler is null or ingest is null or md5(pg_get_functiondef(handler)) is distinct from 'a53e4c15d45f39158e5d09f524c512da'
  or md5(pg_get_functiondef(ingest)) is distinct from '2aac36dc8c4e0bb33c52441097caed83'
  or exists(select 1 from (values
    ('ai_private.customer_chat_active(text)','8d39c5b28e2be77b93efc63e9c8739c2'),
    ('ai_private.customer_chat_assign(text, uuid, text)','b201b6660333a7338a5c923baf744188'),
    ('ai_private.customer_chat_conversation(text, uuid, boolean)','3d261af8757cfc772660014269f2c001'),
    ('ai_private.customer_chat_phone(text)','398ee915f7d84dc6faa861eafbc14a32'),
    ('ai_private.customer_chat_schema(text, text)','157b5db17ae8110a47b0b362b596e947'),
    ('ai_private.customer_chat_staff(text, text)','795ff573c05e03addbeaa502ce2a4963'),
    ('ai_private.customer_chat_update(text, uuid, jsonb)','cf87d94029ec9173f0720bcd1ce8eba9')
   ) as helpers(signature,expected) where md5(pg_get_functiondef(to_regprocedure(helpers.signature))) is distinct from helpers.expected)
  or has_function_privilege('anon',handler,'execute') or has_function_privilege('authenticated',handler,'execute')
  or not has_function_privilege('service_role',handler,'execute')
 then raise exception 'WEBSITE_NATIVE_INTAKE_NOT_READY' using errcode='55000';end if;
 -- Preserve the original service-role JWT check, consent, deduplication, owner assignment and history.
 execute 'select public.app_mahmuda_website_intake($1,$2,$3,$4,$5,$6,$7)' into result
  using p_request_id,p_token_hash,p_name,p_mobile,p_text,p_consent,p_kind;
 if result->>'company' is distinct from 'mahmuda' or (result->>'success') is distinct from 'true' or
    (result->>'receipt_id') is distinct from p_request_id::text or
    coalesce(result->>'routing_state','') not in ('pending','assigned') or
    (result->>'routing_state'='assigned' and (result->>'has_assignee' is distinct from 'true' or result->>'has_lead' is distinct from 'true'))
 then raise exception 'INTAKE_CONFIRMATION_FAILED' using errcode='55000';end if;
 return result;
end $gate$;
revoke all on function public.company_owned_website_intake(text,text,uuid,text,text,text,text,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.company_owned_website_intake(text,text,uuid,text,text,text,text,boolean,text) to service_role;
notify pgrst,'reload schema';
commit;
