-- Two baseline definitions from Central pg_get_functiondef on 2026-11-20 (Dhaka).
CREATE OR REPLACE FUNCTION public.company_followup_save(p_auth_user_id uuid, p_request_id uuid, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare l thawabet.leads%rowtype;previous thawabet_private.chat_requests%rowtype;action text:=p_data->>'action';outcome text:=p_data->>'call_status';latest bigint;logid bigint;next_date date;result jsonb;staff text;
begin
 perform thawabet_private.require_staff_record(p_auth_user_id,'lead',p_data->>'lead_id');
 if p_request_id is null or action is null or action not in ('acknowledge','feedback','edit') or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>6000 then raise exception 'INVALID_INPUT' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 select * into previous from thawabet_private.chat_requests where request_id=p_request_id;
 if found then if previous.actor_id<>p_auth_user_id or previous.action<>'followup' or previous.input<>p_data then raise exception 'REQUEST_CONFLICT' using errcode='40001';end if;return previous.result;end if;
 select * into l from thawabet.leads where id=(p_data->>'lead_id')::bigint for update;
 if not found then raise exception 'NOT_AUTHORIZED' using errcode='42501';end if;
 perform thawabet_private.require_staff_record(p_auth_user_id,'lead',l.id::text);
 if not(p_data?'expected_date') or nullif(l.next_followup_date,'') is distinct from nullif(p_data->>'expected_date','') then raise exception 'FOLLOWUP_CHANGED' using errcode='40001';end if;
 select id into latest from thawabet_private.lead_call_logs where lead_id=l.id order by created_at desc,id desc limit 1;
 if action='acknowledge' then
  next_date=greatest(nullif(l.next_followup_date,'')::date,(now() at time zone 'Asia/Dhaka')::date);
 else
  if outcome is null or outcome not in ('Connected','Talked Successfully','No Answer','Busy','Wrong Number','Interested','Will Visit Office','Call Later','Not Interested') or length(coalesce(p_data->>'note',''))>3000 then raise exception 'INVALID_INPUT' using errcode='22023';end if;
  next_date=nullif(p_data->>'next_followup_date','')::date;
  if action='feedback' then
   if latest is distinct from nullif(p_data->>'expected_log_id','')::bigint then raise exception 'FOLLOWUP_CHANGED' using errcode='40001';end if;
   if coalesce((p_data->>'duration_seconds')::integer,0) not between 0 and 86400 then raise exception 'INVALID_INPUT' using errcode='22023';end if;
   if app_private.master_delegated_identity(p_auth_user_id) then staff:=app_private.master_actor_profile(p_auth_user_id)->>'username'; else select s.username into staff from thawabet_private.memberships m left join thawabet.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id; end if;
   insert into thawabet_private.lead_call_logs(lead_id,staff_username,actor_id,request_id,duration_seconds,call_status,note,next_followup_date,country,visit_date) values(l.id,coalesce(staff,'Miraj'),p_auth_user_id,p_request_id,coalesce((p_data->>'duration_seconds')::integer,0),outcome,p_data->>'note',next_date,l.target_country,case when outcome='Will Visit Office' then nullif(p_data->>'visit_date','')::date else null end) returning id into logid;
  else
   if latest is null or latest is distinct from nullif(p_data->>'log_id','')::bigint then raise exception 'FOLLOWUP_CHANGED' using errcode='40001';end if;
   update thawabet_private.lead_call_logs set call_status=outcome,note=p_data->>'note',next_followup_date=next_date where id=latest;logid=latest;
  end if;
 end if;
 update thawabet.leads set next_followup_date=next_date::text,status=case when action='feedback' and outcome='Talked Successfully' then 'Contacted' when action='feedback' and outcome in ('Interested','Will Visit Office','Not Interested') then outcome else status end where id=l.id;
 if action='feedback' and outcome='Will Visit Office' and nullif(p_data->>'visit_date','') is not null then insert into thawabet_private.lead_details(lead_id,visit_date) values(l.id,(p_data->>'visit_date')::date) on conflict(lead_id) do update set visit_date=excluded.visit_date,updated_at=now();end if;
 result=jsonb_build_object('company','thawabet','success',true,'next_followup_date',next_date,'log_id',logid);
 insert into thawabet_private.chat_requests(request_id,actor_id,action,input,result) values(p_request_id,p_auth_user_id,'followup',p_data,result);
 return result;
end $function$
;

CREATE OR REPLACE FUNCTION public.company_lead_call_outcome(p_auth_user_id uuid, p_request_id uuid, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare l thawabet.leads%rowtype;previous thawabet_private.chat_requests%rowtype;outcome text:=p_data->>'call_status';logid bigint;result jsonb;staff text;duration integer:=coalesce((p_data->>'duration_seconds')::integer,0);next_date date:=nullif(p_data->>'next_followup_date','')::date;visit date:=nullif(p_data->>'visit_date','')::date;
begin
 perform thawabet_private.require_staff_record(p_auth_user_id,'lead',p_data->>'lead_id');
 if p_request_id is null or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>6000 or outcome is null or outcome not in ('Talked Successfully','No Answer','Busy','Switched Off','Wrong Number','Interested','Will Visit Office','Call Later','Not Interested') or length(coalesce(p_data->>'note',''))>3000 or duration not between 0 and 86400 then raise exception 'INVALID_INPUT' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 select * into previous from thawabet_private.chat_requests where request_id=p_request_id;
 if found then if previous.actor_id<>p_auth_user_id or previous.action<>'lead.call-outcome' or previous.input<>p_data then raise exception 'REQUEST_CONFLICT' using errcode='40001';end if;return previous.result;end if;
 select * into l from thawabet.leads where id=(p_data->>'lead_id')::bigint for update;
 if not found then raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501';end if;
 perform thawabet_private.require_staff_record(p_auth_user_id,'lead',l.id::text);
 if not(p_data?'expected_status') or not(p_data?'expected_date') or l.status is distinct from p_data->>'expected_status' or nullif(l.next_followup_date,'') is distinct from nullif(p_data->>'expected_date','') then raise exception 'FOLLOWUP_CHANGED' using errcode='40001';end if;
 staff:=coalesce(thawabet_private.staff_username(p_auth_user_id),'Miraj');
 insert into thawabet_private.lead_call_logs(lead_id,staff_username,actor_id,request_id,duration_seconds,call_status,note,next_followup_date,country,visit_date) values(l.id,staff,p_auth_user_id,p_request_id,duration,outcome,coalesce(nullif(p_data->>'note',''),'Call updated'),next_date,l.target_country,case when outcome='Will Visit Office' then visit end) returning id into logid;
 update thawabet.leads set next_followup_date=next_date::text,status=case when outcome='Talked Successfully' then 'Contacted' when outcome in ('Interested','Will Visit Office','Not Interested') then outcome else status end where id=l.id;
 if outcome='Will Visit Office' and visit is not null then insert into thawabet_private.lead_details(lead_id,visit_date) values(l.id,visit) on conflict(lead_id) do update set visit_date=excluded.visit_date,updated_at=now();end if;
 result=jsonb_build_object('company','thawabet','success',true,'log_id',logid);
 insert into thawabet_private.chat_requests(request_id,actor_id,action,input,result) values(p_request_id,p_auth_user_id,'lead.call-outcome',p_data,result);
 return result;
end $function$
;
