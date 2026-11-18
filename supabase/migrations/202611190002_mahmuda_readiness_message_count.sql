-- Central qxuxaymcsrjpzjserwzd only. Replace only the message count in the active legacy MAHMUDA report.
begin;
do $guard$
declare
 target regprocedure := to_regprocedure('public.mahmuda_company_messaging_readiness(uuid)');
 installed_hash text := md5(pg_get_functiondef(target));
begin
 if installed_hash is null or installed_hash not in ('8576e65c841e2b59577707a586a71011','d381b9653a2535ffed1e742d253036e2')
    or md5(pg_get_functiondef(to_regprocedure('mahmuda_private.can_staff_record(uuid,text,text)'))) is distinct from 'd2d1cb8a5c112d3ede22d91c4f4e7644'
    or md5(pg_get_functiondef(to_regprocedure('mahmuda_private.staff_role(uuid)'))) is distinct from '5cb9e633b444106e454121efa2388ada'
    or md5(pg_get_functiondef(to_regprocedure('mahmuda_private.require_staff(uuid,boolean)'))) is distinct from '069f90c731d8f7510b1e45d8b31611e0'
    or (select pg_get_userbyid(proowner) <> 'postgres' or proacl::text is distinct from '{postgres=X/postgres,service_role=X/postgres}' from pg_proc where oid=target)
 then raise exception 'MAHMUDA_READINESS_DEFINITION_OR_ACL_CHANGED';
 end if;
 -- The SQL Editor may already have installed this exact version before migration history was recorded.
 if installed_hash='d381b9653a2535ffed1e742d253036e2' then return; end if;
 execute $ddl$
CREATE OR REPLACE FUNCTION public.mahmuda_company_messaging_readiness(p_auth_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 message_total bigint;
begin
 perform mahmuda_private.require_staff(p_auth_user_id);
 -- Privileged users are authorized for every message by the verified record predicate.
 -- Other roles retain the same predicate, evaluated once per distinct nullable reference.
 if mahmuda_private.staff_role(p_auth_user_id) in ('owner','admin') then
  select count(*) into message_total from mahmuda_private.messages;
 else
  with message_counts as materialized (
   select conversation_id, count(*) as n
   from mahmuda_private.messages
   group by conversation_id
  )
  select coalesce(sum(n),0)::bigint into message_total
  from message_counts
  where mahmuda_private.can_staff_record(p_auth_user_id,'conversation',conversation_id::text);
 end if;
 return jsonb_build_object('company','mahmuda','conversations',(select count(*) from mahmuda_private.visible_conversations(p_auth_user_id)),
 'messages',message_total,'groupMessages',(select count(*) from mahmuda_private.staff_group_messages),
 'approvedKnowledge',(select count(*) from mahmuda_private.ai_knowledge where approval_status='approved'),
 'aiEnabled',coalesce((select value from mahmuda_private.ai_settings where key='enabled'),'false'::jsonb),
 'channels',(select jsonb_agg(jsonb_build_object('channel',channel,'enabled',enabled,'verified',verified_at is not null) order by channel) from mahmuda_private.channel_accounts));
end $function$;
$ddl$;
end;
$guard$;
do $check$
begin
 if md5(pg_get_functiondef('public.mahmuda_company_messaging_readiness(uuid)'::regprocedure)) <> 'd381b9653a2535ffed1e742d253036e2' then
  raise exception 'MAHMUDA_READINESS_RESULT_MISMATCH';
 end if;
end;
$check$;
commit;
