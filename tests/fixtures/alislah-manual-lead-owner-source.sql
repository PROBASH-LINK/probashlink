-- Captured Central routine definition. No business records or credentials.
CREATE OR REPLACE FUNCTION public.app_owner_assign_live_lead(p_organization_id uuid, p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.staff_list%rowtype; l public.leads%rowtype; v_mobile text;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') or app_private.session_is_active() IS NOT TRUE or NOT app_private.master_identity(auth.uid(),p_organization_id) then raise insufficient_privilege; end if;
 if exists(select 1 from jsonb_object_keys(p_input) k where k not in ('name','mobile','city','country','target_country','trade','notes','staff_username'))
 or length(coalesce(p_input->>'name','')) not between 1 and 120 or length(coalesce(p_input->>'notes',''))>1000
 or length(coalesce(p_input->>'city',''))>120 or length(coalesce(p_input->>'trade',''))>120
 or length(coalesce(p_input->>'country',''))>100 or length(coalesce(p_input->>'target_country',''))>100 then raise exception 'INVALID_ASSIGNMENT'; end if;
 v_mobile:=regexp_replace(coalesce(p_input->>'mobile',''),'[^0-9]','','g');
 if v_mobile ~ '^1[3-9][0-9]{8}$' then v_mobile:='880'||v_mobile; elsif v_mobile ~ '^01[3-9][0-9]{8}$' then v_mobile:='88'||v_mobile; end if;
 if v_mobile !~ '^[1-9][0-9]{7,14}$' then raise exception 'INVALID_LEAD_PHONE'; end if;
 begin
 select * into strict s from public.staff_list where lower(trim(username))=lower(trim(p_input->>'staff_username')) and on_ad=true;
 exception when no_data_found or too_many_rows then raise exception 'ASSIGNEE_NOT_AVAILABLE'; end;
 perform pg_advisory_xact_lock(hashtextextended('live-calling:'||v_mobile,0));
 -- Lost responses/double clicks cannot create another lead or send another alert.
 select * into l from public.leads where source='manual_assigned' and public.leads.mobile=v_mobile order by id desc limit 1;
 if found then
   if lower(l.assigned_to)<>lower(s.username) then raise exception 'LEAD_ALREADY_ASSIGNED'; end if;
   return jsonb_build_object('success',true,'id',l.id,'duplicate',true,'notification','already_queued');
 end if;
 insert into public.leads(name,mobile,city,country,target_country,trade,notes,source,assigned_to,status)
 values(p_input->>'name',v_mobile,p_input->>'city',coalesce(nullif(p_input->>'country',''),'Saudi Arabia'),p_input->>'target_country',p_input->>'trade',p_input->>'notes','manual_assigned',s.username,'New') returning * into l;
 return jsonb_build_object('success',true,'id',l.id,'duplicate',false,'notification','queued');
end $function$
;
