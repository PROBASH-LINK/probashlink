-- THAWABET destination only. Install after the native, role-scoped readers have
-- been verified on this project and prior ownership has been reconciled.
begin;
set local lock_timeout = '3s';
do $install$
declare
  signature text;
  reader regprocedure;
begin
  if (select count(*) from lead_inbox.installation) <> 1 or not exists (
    select from lead_inbox.installation
    where singleton and agency = 'thawabet' and project_ref = 'yuiwevtkskpnadgxshoz'
  ) then raise exception 'THAWABET_DESTINATION_REQUIRED'; end if;
  if not has_schema_privilege('service_role','company_binding_private','usage') or
      not has_table_privilege('service_role','company_binding_private.member','select') then
    raise exception 'INBOX_BINDING_READER_REQUIRED';
  end if;
  foreach signature in array array[
    'public.company_workspace_overview(uuid)',
    'public.company_chat_inbox_page(uuid,jsonb)',
    'public.company_chat_snapshot(uuid,uuid,timestamptz,uuid)',
    'public.company_chat_receipts(uuid,uuid,uuid[])',
    'public.company_chat_context_extras(uuid,uuid)',
    'public.company_lead_inbox(uuid,jsonb)',
    'public.thawabet_inbox_existing_chat(uuid,bigint)'
  ] loop
    reader := to_regprocedure(signature);
    if reader is null or not has_function_privilege('service_role',reader,'execute')
        or has_function_privilege('anon',reader,'execute')
        or has_function_privilege('authenticated',reader,'execute') then
      raise exception 'INBOX_READER_REQUIRED: %', signature;
    end if;
  end loop;
end $install$;

-- PostgREST runs POSTs to STABLE functions inside a read-only transaction.
-- Require that property even when invoked through another SQL entry point.
create or replace function public.thawabet_inbox_readonly(p_operation text, p_arguments jsonb)
returns jsonb language plpgsql stable security invoker set search_path = '' as $reader$
declare
  actor uuid := (p_arguments->>'p_auth_user_id')::uuid;
  conversation uuid := (p_arguments->>'p_conversation_id')::uuid;
begin
  if current_setting('transaction_read_only') <> 'on' then
    raise exception 'READ_ONLY_TRANSACTION_REQUIRED' using errcode = '25006';
  end if;
  if actor is null or not exists (
    select from company_binding_private.member m where m.enabled and m.subject = actor
      and m.company = 'thawabet' and m.project_ref = 'yuiwevtkskpnadgxshoz'
  ) then raise exception 'COMPANY_ACCESS_DENIED' using errcode = '42501'; end if;

  case p_operation
    when 'company_workspace_overview' then return public.company_workspace_overview(actor);
    when 'company_chat_inbox_page' then return public.company_chat_inbox_page(actor, p_arguments->'p_data');
    when 'company_chat_snapshot' then
      return public.company_chat_snapshot(actor, conversation, (p_arguments->>'p_before')::timestamptz,
        (p_arguments->>'p_before_id')::uuid);
    when 'company_chat_receipts' then
      return public.company_chat_receipts(actor, conversation,
        array(select value::uuid from jsonb_array_elements_text(p_arguments->'p_ids')));
    when 'company_chat_context_extras' then return public.company_chat_context_extras(actor, conversation);
    when 'company_lead_inbox' then return public.company_lead_inbox(actor, p_arguments->'p_filters');
    when 'company_lead_conversation' then
      if p_arguments->'p_create' is distinct from 'false'::jsonb then
        raise exception 'READ_ONLY_LOOKUP_REQUIRED' using errcode = '42501';
      end if;
      return public.thawabet_inbox_existing_chat(actor, (p_arguments->>'p_lead_id')::bigint);
    else raise exception 'INVALID_READ_OPERATION' using errcode = '22023';
  end case;
end $reader$;
revoke all on function public.thawabet_inbox_readonly(text,jsonb) from public, anon, authenticated;
grant execute on function public.thawabet_inbox_readonly(text,jsonb) to service_role;
do $acl$
begin
  if exists (
    select from pg_proc p, lateral aclexplode(p.proacl) a
    where p.oid = 'public.thawabet_inbox_readonly(text,jsonb)'::regprocedure
      and a.privilege_type = 'EXECUTE' and a.grantee not in (p.proowner,'service_role'::regrole)
  ) then raise exception 'INBOX_READ_GRANT_DRIFT'; end if;
end $acl$;
notify pgrst, 'reload schema';
commit;
