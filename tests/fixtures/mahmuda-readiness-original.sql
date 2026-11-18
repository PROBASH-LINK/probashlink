-- Verified historical definitions; only installed into the synthetic test database.
CREATE OR REPLACE FUNCTION mahmuda_private.staff_role(p_actor uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
SELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN 'owner'::text ELSE (select m.access_role from mahmuda_private.memberships m join auth.users u on u.id=m.auth_user_id
 where m.auth_user_id=p_actor and m.active and m.verified_at is not null and m.verified_by is not null
 and (u.banned_until is null or u.banned_until<=now())) END;
$function$
;
CREATE OR REPLACE FUNCTION mahmuda_private.require_staff(p_actor uuid, p_admin boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r text:=mahmuda_private.staff_role(p_actor);
begin if r is null or (p_admin and r not in ('owner','admin')) then raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501';end if;end$function$
;
CREATE OR REPLACE FUNCTION mahmuda_private.can_staff_record(p_actor uuid, p_kind text, p_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(mahmuda_private.staff_role(p_actor) in ('owner','admin') or
 (mahmuda_private.staff_role(p_actor) in ('staff','hr','operations') and case p_kind
 when 'lead' then (mahmuda_private.staff_role(p_actor)<>'operations' OR lower(btrim(mahmuda_private.staff_username(p_actor)))=ANY(app_private.operations_staff_aliases('mahmuda',(SELECT staff_id FROM mahmuda_private.memberships WHERE auth_user_id=p_actor)))) AND exists(select 1 from mahmuda.leads where id::text=p_id and assigned_to=mahmuda_private.staff_username(p_actor))
 when 'passport' then exists(select 1 from mahmuda.passport_list p join mahmuda.staff_list s on s.id=(select staff_id from mahmuda_private.memberships where auth_user_id=p_actor) where p.id::text=p_id and lower(btrim(p.staff))=any(CASE WHEN mahmuda_private.staff_role(p_actor)='operations' THEN app_private.operations_staff_aliases('mahmuda',s.id) ELSE app_private.staff_edit_aliases('mahmuda',s.id) END))
 when 'conversation' then (mahmuda_private.staff_role(p_actor)<>'operations' OR lower(btrim(mahmuda_private.staff_username(p_actor)))=ANY(app_private.operations_staff_aliases('mahmuda',(SELECT staff_id FROM mahmuda_private.memberships WHERE auth_user_id=p_actor)))) AND exists(select 1 from mahmuda_private.conversations c where c.id::text=p_id and c.assigned_staff=mahmuda_private.staff_username(p_actor) and (c.lead_id is null or exists(select 1 from mahmuda.leads l where l.id=c.lead_id and l.assigned_to=mahmuda_private.staff_username(p_actor))))
 else false end),false)
$function$
;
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
end $function$
;
