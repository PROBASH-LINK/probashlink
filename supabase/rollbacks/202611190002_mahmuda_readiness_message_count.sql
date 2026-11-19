-- Central qxuxaymcsrjpzjserwzd only. Restore the exact previous function body after verification of the installed change.
begin;
do $guard$
declare
 target regprocedure := to_regprocedure('public.mahmuda_company_messaging_readiness(uuid)');
begin
 if md5(pg_get_functiondef(target)) is distinct from 'd381b9653a2535ffed1e742d253036e2'
    or md5(pg_get_functiondef(to_regprocedure('mahmuda_private.can_staff_record(uuid,text,text)'))) is distinct from 'd2d1cb8a5c112d3ede22d91c4f4e7644'
    or md5(pg_get_functiondef(to_regprocedure('mahmuda_private.staff_role(uuid)'))) is distinct from '5cb9e633b444106e454121efa2388ada'
    or md5(pg_get_functiondef(to_regprocedure('mahmuda_private.require_staff(uuid,boolean)'))) is distinct from '069f90c731d8f7510b1e45d8b31611e0'
    or (select pg_get_userbyid(proowner) <> 'postgres' or proacl::text is distinct from '{postgres=X/postgres,service_role=X/postgres}' from pg_proc where oid=target)
 then raise exception 'MAHMUDA_READINESS_DEFINITION_OR_ACL_CHANGED';
 end if;
end;
$guard$;

CREATE OR REPLACE FUNCTION public.mahmuda_company_messaging_readiness(p_auth_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform mahmuda_private.require_staff(p_auth_user_id);
 return jsonb_build_object('company','mahmuda','conversations',(select count(*) from mahmuda_private.visible_conversations(p_auth_user_id)),
 'messages',(select count(*) from mahmuda_private.messages where mahmuda_private.can_staff_record(p_auth_user_id,'conversation',conversation_id::text)),'groupMessages',(select count(*) from mahmuda_private.staff_group_messages),
 'approvedKnowledge',(select count(*) from mahmuda_private.ai_knowledge where approval_status='approved'),
 'aiEnabled',coalesce((select value from mahmuda_private.ai_settings where key='enabled'),'false'::jsonb),
 'channels',(select jsonb_agg(jsonb_build_object('channel',channel,'enabled',enabled,'verified',verified_at is not null) order by channel) from mahmuda_private.channel_accounts));
end $function$;
do $check$
begin
 if md5(pg_get_functiondef('public.mahmuda_company_messaging_readiness(uuid)'::regprocedure)) <> '8576e65c841e2b59577707a586a71011' then
  raise exception 'MAHMUDA_READINESS_RESULT_MISMATCH';
 end if;
end;
$check$;
commit;
