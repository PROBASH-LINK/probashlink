-- Read-only replacement for the existing-link branch of company_lead_conversation.
-- The native membership/visibility helpers and the reconciled data precede this migration.
begin;
set local lock_timeout = '3s';
do $install$
declare
  visibility regprocedure := to_regprocedure('thawabet_private.can_staff_record(uuid,text,text)');
begin
  if (select count(*) from lead_inbox.installation) <> 1 or not exists (
    select from lead_inbox.installation where singleton and agency='thawabet' and project_ref='yuiwevtkskpnadgxshoz'
  ) then raise exception 'THAWABET_DESTINATION_REQUIRED'; end if;
  if visibility is null or md5(pg_get_functiondef(visibility)) <> '075ff33886e811e57f1687bea7204b86' or
      not has_function_privilege('service_role', visibility, 'execute') or
      has_function_privilege('anon', visibility, 'execute') or has_function_privilege('authenticated', visibility, 'execute') then
    raise exception 'VERIFIED_INBOX_VISIBILITY_REQUIRED';
  end if;
  if exists (
    select from (values
      ('company_binding_private','member',array['enabled','subject','company','project_ref']),
      ('thawabet','leads',array['id','assigned_to','mobile']),
      ('thawabet_private','channel_accounts',array['channel','enabled','account_id']),
      ('thawabet_private','conversations',array['id','channel','account_id','lead_id','phone_number','assigned_staff'])
    ) as required(schema_name,table_name,columns)
    cross join lateral unnest(required.columns) as col(name)
    where not has_schema_privilege('service_role',required.schema_name,'usage')
      or not has_column_privilege('service_role',format('%I.%I',required.schema_name,required.table_name),col.name,'select')
  ) then raise exception 'EXISTING_CHAT_READ_ACCESS_REQUIRED'; end if;
end $install$;

-- This reference is consumed only by the inbox reader. Incoming/outgoing
-- channel workers use their existing tables. Installation leaves the row empty.
do $reference$
declare
  reference_table regclass := to_regclass('thawabet_private.inbox_channel_reference');
begin
  if reference_table is null then
    create table thawabet_private.inbox_channel_reference (
      channel text primary key check (channel='whatsapp'),
      source_project_ref text not null check (source_project_ref='qxuxaymcsrjpzjserwzd'),
      destination_project_ref text not null check (destination_project_ref='yuiwevtkskpnadgxshoz'),
      account_id text not null check (account_id=btrim(account_id) and account_id ~ '[^[:space:]]'),
      reviewed_source_sha256 text not null check (reviewed_source_sha256 =
        encode(sha256(convert_to(jsonb_build_array('thawabet:existing-chat:channel:v1',account_id)::text,'UTF8')),'hex')),
      reviewed_at timestamptz not null check (isfinite(reviewed_at))
    );
    alter table thawabet_private.inbox_channel_reference enable row level security;
    revoke all on thawabet_private.inbox_channel_reference from public,anon,authenticated,service_role;
    grant select on thawabet_private.inbox_channel_reference to service_role;
    create policy inbox_service_read on thawabet_private.inbox_channel_reference for select to service_role using (true);
    reference_table := 'thawabet_private.inbox_channel_reference'::regclass;
  end if;
  if not exists (select from pg_class where oid=reference_table and relkind='r' and relrowsecurity
    and relowner='postgres'::regrole)
    or not has_table_privilege('service_role',reference_table,'select')
    or exists (select from pg_class t, lateral aclexplode(t.relacl) a where t.oid=reference_table and a.grantee<>t.relowner
      and (a.grantee<>'service_role'::regrole or a.privilege_type<>'SELECT' or a.is_grantable))
    or exists (select from pg_attribute c, lateral aclexplode(c.attacl) a where c.attrelid=reference_table and c.attnum>0
      and a.grantee<>'postgres'::regrole and (a.grantee<>'service_role'::regrole or a.privilege_type<>'SELECT' or a.is_grantable))
    or has_any_column_privilege('anon',reference_table,'select,insert,update,references')
    or has_any_column_privilege('authenticated',reference_table,'select,insert,update,references')
    or has_any_column_privilege('service_role',reference_table,'insert,update,references')
    or has_table_privilege('service_role',reference_table,'delete,truncate,trigger')
  then raise exception 'INBOX_CHANNEL_REFERENCE_GRANT_DRIFT'; end if;
end $reference$;

create or replace function public.thawabet_inbox_existing_chat(p_auth_user_id uuid, p_lead_id bigint)
returns jsonb language plpgsql stable security invoker set search_path = '' as $lookup$
declare
  lead record;
  chat record;
  reference record;
  phone text;
  account text;
begin
  if current_setting('transaction_read_only') <> 'on' then
    raise exception 'READ_ONLY_TRANSACTION_REQUIRED' using errcode='25006';
  end if;
  if p_auth_user_id is null or not exists (
    select from company_binding_private.member m where m.subject=p_auth_user_id and m.enabled
      and m.company='thawabet' and m.project_ref='yuiwevtkskpnadgxshoz'
  ) or thawabet_private.can_staff_record(p_auth_user_id,'lead',p_lead_id::text) is not true then
    raise exception 'NOT_AUTHORIZED' using errcode='42501';
  end if;
  select l.id,l.assigned_to,l.mobile into lead from thawabet.leads l where l.id=p_lead_id;
  if not found then raise exception 'NOT_AUTHORIZED' using errcode='42501'; end if;

  phone := regexp_replace(coalesce(lead.mobile,''),'[^0-9]','','g');
  if phone ~ '^01[0-9]{9}$' then phone := '88' || phone; end if;
  if phone !~ '^[1-9][0-9]{6,14}$' then raise exception 'INVALID_PHONE' using errcode='22023'; end if;
  begin
    select r.channel,r.source_project_ref,r.destination_project_ref,r.account_id,r.reviewed_source_sha256,r.reviewed_at
      into strict reference from thawabet_private.inbox_channel_reference r;
  exception when no_data_found or too_many_rows then raise exception 'CHANNEL_NOT_READY' using errcode='22023';
  end;
  account := reference.account_id;
  if reference.channel is distinct from 'whatsapp' or reference.source_project_ref is distinct from 'qxuxaymcsrjpzjserwzd'
    or reference.destination_project_ref is distinct from 'yuiwevtkskpnadgxshoz'
    or account is null or account<>btrim(account) or account !~ '[^[:space:]]'
    or not coalesce(isfinite(reference.reviewed_at),false)
    or reference.reviewed_source_sha256 is distinct from
      encode(sha256(convert_to(jsonb_build_array('thawabet:existing-chat:channel:v1',account)::text,'UTF8')),'hex')
    or (select count(*)>1 or coalesce(bool_or(a.account_id is distinct from account),false)
        from thawabet_private.channel_accounts a where a.channel='whatsapp' and a.enabled)
  then raise exception 'CHANNEL_NOT_READY' using errcode='22023'; end if;

  select c.id,c.phone_number,c.lead_id,c.assigned_staff,count(*) over () as matches into chat
  from thawabet_private.conversations c where c.channel='whatsapp' and c.account_id=account
    and (c.lead_id=lead.id or c.phone_number=phone);
  if not found then return jsonb_build_object('company','thawabet','conversationId',null); end if;
  if chat.matches > 1 or chat.phone_number is distinct from phone or (chat.lead_id is not null and chat.lead_id <> lead.id)
    or (nullif(lead.assigned_to,'') is not null and nullif(chat.assigned_staff,'') is not null and lead.assigned_to <> chat.assigned_staff)
  then raise exception 'CONVERSATION_CONFLICT' using errcode='40001'; end if;
  if thawabet_private.can_staff_record(p_auth_user_id,'conversation',chat.id::text) is not true then
    raise exception 'NOT_AUTHORIZED' using errcode='42501';
  end if;
  return jsonb_build_object('company','thawabet','conversationId',chat.id);
end $lookup$;
revoke all on function public.thawabet_inbox_existing_chat(uuid,bigint) from public,anon,authenticated;
grant execute on function public.thawabet_inbox_existing_chat(uuid,bigint) to service_role;
do $acl$
begin
  if exists (
    select from pg_proc p, lateral aclexplode(p.proacl) a
    where p.oid='public.thawabet_inbox_existing_chat(uuid,bigint)'::regprocedure
      and a.privilege_type='EXECUTE' and a.grantee not in (p.proowner,'service_role'::regrole)
  ) then raise exception 'EXISTING_CHAT_EXECUTE_GRANT_DRIFT'; end if;
end $acl$;
commit;
