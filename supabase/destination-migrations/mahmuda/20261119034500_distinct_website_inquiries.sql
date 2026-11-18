-- Existing inquiry history stays intact. Only explicit new form requests get distinct conversations.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $guard$
BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') THEN RAISE EXCEPTION 'WRONG_INQUIRY_DESTINATION'; END IF;
 IF NOT EXISTS(SELECT FROM pg_class WHERE oid='mahmuda_private.website_intake_requests'::regclass AND relrowsecurity AND relowner='postgres'::regrole)
 OR EXISTS(SELECT FROM pg_class t CROSS JOIN LATERAL aclexplode(coalesce(t.relacl,acldefault('r',t.relowner))) a WHERE t.oid='mahmuda_private.website_intake_requests'::regclass AND a.grantee<>t.relowner)
 THEN RAISE EXCEPTION 'WEBSITE_REQUEST_ACL_CHANGED'; END IF;
END $guard$;
ALTER TABLE mahmuda_private.website_intake_requests ADD COLUMN IF NOT EXISTS visitor_hash text;
DO $column$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_attribute WHERE attrelid='mahmuda_private.website_intake_requests'::regclass AND attname='visitor_hash' AND atttypid='text'::regtype AND NOT attnotnull AND NOT atthasdef AND NOT attisdropped) THEN RAISE EXCEPTION 'INQUIRY_VISITOR_COLUMN_CHANGED'; END IF;
 IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='mahmuda_private.website_intake_requests'::regclass AND conname='website_visitor_hash_shape') THEN
  ALTER TABLE mahmuda_private.website_intake_requests ADD CONSTRAINT website_visitor_hash_shape CHECK(visitor_hash IS NULL OR visitor_hash ~ '^[0-9a-f]{64}$');
 END IF;
 IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='mahmuda_private.website_intake_requests'::regclass AND conname='website_visitor_hash_shape' AND convalidated AND pg_get_constraintdef(oid)= $shape$CHECK (((visitor_hash IS NULL) OR (visitor_hash ~ '^[0-9a-f]{64}$'::text)))$shape$) THEN RAISE EXCEPTION 'INQUIRY_VISITOR_CONSTRAINT_CHANGED'; END IF;
END $column$;
CREATE INDEX IF NOT EXISTS website_intake_visitor_rate ON mahmuda_private.website_intake_requests (visitor_hash, created_at) WHERE visitor_hash IS NOT NULL;
DO $index$
BEGIN
 IF NOT EXISTS(SELECT FROM pg_index WHERE indexrelid='mahmuda_private.website_intake_visitor_rate'::regclass AND indrelid='mahmuda_private.website_intake_requests'::regclass AND indisvalid AND indisready AND NOT indisunique AND pg_get_indexdef(indexrelid)='CREATE INDEX website_intake_visitor_rate ON mahmuda_private.website_intake_requests USING btree (visitor_hash, created_at) WHERE (visitor_hash IS NOT NULL)') THEN RAISE EXCEPTION 'INQUIRY_INDEX_CHANGED'; END IF;
END $index$;

DO $upgrade$
DECLARE routine regprocedure:=to_regprocedure('ai_private.customer_chat_ingest(text,uuid,uuid,boolean,text)');
BEGIN
 IF routine IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=routine AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres}') THEN RAISE EXCEPTION 'INQUIRY_PRIVILEGES_CHANGED'; END IF;
 IF md5(pg_get_functiondef(routine))='2aac36dc8c4e0bb33c52441097caed83' THEN
  EXECUTE $definition$
CREATE OR REPLACE FUNCTION ai_private.customer_chat_ingest(p_company text, p_id uuid, p_message uuid, p_human boolean DEFAULT false, p_transcript text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cs text:=ai_private.customer_chat_schema(p_company,'chat');ds text:=ai_private.customer_chat_schema(p_company,'data');mt text:=case when p_company='alislah' then 'whatsapp_messages' else 'messages' end;c jsonb;m jsonb;f ai_private.customer_chat_flow;phone text;nums text[];text_value text;n bigint;l jsonb;lid bigint;internal boolean;prior_handover_flag text;
begin
 IF p_company IS DISTINCT FROM 'mahmuda' THEN RAISE EXCEPTION 'WRONG_INQUIRY_COMPANY' USING ERRCODE='42501'; END IF;
 if not ai_private.customer_chat_active(p_company) then return '{"active":false}'::jsonb;end if;
 c:=ai_private.customer_chat_conversation(p_company,p_id,true);
 if p_company<>'alislah' then
  insert into ai_private.customer_chat_read_baseline(company,conversation_id,seen_at)values(p_company,p_id,(c->>'read_through')::timestamptz)on conflict do nothing;
 end if;
 execute format('select to_jsonb(m) from %I.%I m where id=$1 and conversation_id=$2 and sender_type=''customer''',cs,mt) into m using p_message,p_id;
 if m is null or coalesce(m->>'message_type','text')='reaction' then return '{"skipped":true}'::jsonb;end if;
 if p_transcript is not null and (coalesce(m->>'message_type','text')<>'audio' or length(p_transcript)>12000) then raise exception 'INVALID_TRANSCRIPT';end if;
 text_value:=coalesce(p_transcript,m->>'content','');
 if text_value ~* '\m(stop|unsubscribe)\M|বন্ধ করুন|মেসেজ দিবেন না|মেসেজ দেবেন না' then
  perform ai_private.customer_chat_update(p_company,p_id,'{"is_ai_active":false}');return '{"stopped":true}'::jsonb;
 end if;
 if nullif(btrim(c->>'assigned_staff'),'') is not null and ai_private.customer_chat_staff(p_company,c->>'assigned_staff') is null then
  perform ai_private.customer_chat_update(p_company,p_id,'{"assignment_issue":"ASSIGNEE_UNAVAILABLE"}');return '{"active":true,"review":true}'::jsonb;
 end if;
 if (c->>'lead_id') is not null then
  execute format('select to_jsonb(l) from %I.leads l where id=$1 for update',ds) into l using (c->>'lead_id')::bigint;
  if l is null or (nullif(c->>'assigned_staff','') is not null and nullif(l->>'assigned_to','') is not null and lower(c->>'assigned_staff')<>lower(l->>'assigned_to')) then
   perform ai_private.customer_chat_update(p_company,p_id,'{"assignment_issue":"EXISTING_LEAD_ASSIGNEE_CONFLICT"}');return '{"review":true}'::jsonb;
  end if;
  if nullif(c->>'assigned_staff','') is null and nullif(l->>'assigned_to','') is not null then
   c:=ai_private.customer_chat_assign(p_company,p_id,l->>'assigned_to');
   if nullif(c->>'assigned_staff','') is null then return '{"review":true}'::jsonb;end if;
  end if;
 end if;
 if (c->>'prospect_archived_at') is not null and (m->>'created_at')::timestamptz <= (c->>'last_customer_message_at')::timestamptz then return '{"active":true,"archived":true}'::jsonb;end if;
 phone:=case when coalesce(c->>'channel','')='whatsapp' or c->>'phone_number' ~ '^[0-9+ -]+$' then ai_private.customer_chat_phone(c->>'phone_number') else null end;
 if phone is null then
  execute format('select string_agg(content,E''\n'' order by created_at) from (select content,created_at from %I.%I where conversation_id=$1 and sender_type=''customer'' order by created_at desc limit 5) q',cs,mt) into text_value using p_id;
  text_value:=coalesce(text_value,'')||E'\n'||coalesce(p_transcript,'');
  select array_agg(distinct ai_private.customer_chat_phone(matches[1])) into nums from regexp_matches(translate(text_value,'০১২৩৪৫৬৭৮৯','0123456789'),'(?<![0-9])(\+[1-9][0-9]{7,14}|(?:\+?88)?01[3-9][0-9]{8})(?![0-9])','g') matches;
  if coalesce(array_length(nums,1),0)=1 then phone:=nums[1];end if;
 end if;
 select * into f from ai_private.customer_chat_flow where company=p_company and conversation_id=p_id;
 if f.customer_mobile is not null and phone is not null and f.customer_mobile<>phone then
  perform ai_private.customer_chat_update(p_company,p_id,'{"assignment_issue":"MOBILE_CHANGED_REVIEW"}');return '{"review":true}'::jsonb;
 end if;
 phone:=coalesce(f.customer_mobile,phone);
 if phone is not null then
  execute format('select exists(select 1 from %I.staff_list where ai_private.customer_chat_phone(phone)=$1)',ds) into internal using phone;
  if internal then return '{"internal":true}'::jsonb;end if;
 end if;
 insert into ai_private.customer_chat_flow(company,conversation_id,qualification_started_at,customer_mobile,mobile_message_id)
 values(p_company,p_id,case when (c->>'prospect_archived_at') is not null then (m->>'created_at')::timestamptz else coalesce((c->>'qualification_started_at')::timestamptz,(m->>'created_at')::timestamptz) end,phone,case when phone is not null then p_message end)
 on conflict(company,conversation_id) do update set qualification_started_at=greatest(customer_chat_flow.qualification_started_at,excluded.qualification_started_at),customer_mobile=coalesce(excluded.customer_mobile,customer_chat_flow.customer_mobile),mobile_message_id=coalesce(excluded.mobile_message_id,customer_chat_flow.mobile_message_id),updated_at=now() returning * into f;
 if phone is not null and (c->>'lead_id') is null then
  -- Only an explicit inquiry and its own message establish a new form submission.
  IF NOT EXISTS(SELECT FROM mahmuda_private.website_intake_requests i WHERE i.conversation_id=p_id AND i.message_id=p_message)
     AND EXISTS(SELECT FROM mahmuda.leads candidate WHERE ai_private.customer_chat_phone(candidate.mobile)=phone) THEN
   PERFORM ai_private.customer_chat_update(p_company,p_id,'{"assignment_issue":"INQUIRY_CONTEXT_REQUIRED"}');
   RETURN '{"review":true}'::jsonb;
  END IF;
 end if;
 execute format('select count(*) from %I.%I where conversation_id=$1 and sender_type=''customer'' and coalesce(message_type,''text'')<>''reaction'' and created_at>=$2',cs,mt) into n using p_id,f.qualification_started_at;
 c:=ai_private.customer_chat_update(p_company,p_id,jsonb_build_object('qualification_started_at',f.qualification_started_at,'prospect_archived_at',null));
 if n>=3 or p_human or nullif(c->>'assigned_staff','') is not null then
  c:=ai_private.customer_chat_assign(p_company,p_id);
  if nullif(c->>'assigned_staff','') is not null and phone is not null and (c->>'lead_id') is null then
    -- Retain AL ISLAH's protected automatic lead creation marker.
    prior_handover_flag:=current_setting('app.live_chat_handover',true);perform set_config('app.live_chat_handover','true',true);
    execute format('insert into %I.leads(name,mobile,source,assigned_to,status) values($1,$2,''live_chat'',$3,''New'') returning id',ds) into lid using coalesce(nullif(c->>'contact_name',''),phone),phone,c->>'assigned_staff';
    perform set_config('app.live_chat_handover',coalesce(prior_handover_flag,''),true);
   c:=ai_private.customer_chat_update(p_company,p_id,jsonb_build_object('lead_id',lid,'assignment_issue',null));
  end if;
 end if;
 return jsonb_build_object('active',true,'qualified',n>=3 or p_human,'assigned_staff',c->>'assigned_staff','lead_id',c->'lead_id','pending_phone',phone is null);
end $function$
$definition$;
 END IF;
 IF md5(pg_get_functiondef(routine))<>'cc3eaeb4f8038196e646c642367cea12' THEN RAISE EXCEPTION 'INQUIRY_DEFINITION_CHANGED'; END IF;
END $upgrade$;

DO $upgrade$
DECLARE routine regprocedure:=to_regprocedure('public.app_mahmuda_website_intake(uuid,text,text,text,text,boolean,text)');
BEGIN
 IF routine IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=routine AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres}') THEN RAISE EXCEPTION 'INQUIRY_PRIVILEGES_CHANGED'; END IF;
 IF md5(pg_get_functiondef(routine))='a53e4c15d45f39158e5d09f524c512da' THEN
  EXECUTE $definition$
CREATE OR REPLACE FUNCTION public.app_mahmuda_website_intake(p_request_id uuid, p_token_hash text, p_name text, p_mobile text, p_text text, p_consent boolean, p_kind text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 s ai_private.customer_website_sessions;
 prior mahmuda_private.website_intake_requests;
 c mahmuda_private.conversations;
 cid uuid;mid uuid;mobile text;body text;fingerprint text;n integer;known_mobile text; inquiry_session text;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'NOT_AUTHORIZED' using errcode='42501';end if;
 if not ai_private.customer_chat_active('mahmuda') then raise exception 'CHAT_RULES_NOT_ACTIVE';end if;
 if p_request_id is null or p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_REQUEST' using errcode='22023';end if;
 mobile:=ai_private.customer_chat_phone(p_mobile);
 if p_consent is distinct from true or p_kind is null or p_kind not in('application','inquiry','status') or mobile is null
  or length(btrim(coalesce(p_name,''))) not between 2 and 120 or length(btrim(coalesce(p_text,''))) not between 1 and 1900
 then raise exception 'INVALID_CONTACT_OR_CONSENT' using errcode='22023';end if;
 -- Hash every semantic input. A lost HTTP response or cookie must not create another lead/message.
 fingerprint:=md5(jsonb_build_object('name',btrim(p_name),'mobile',mobile,'text',btrim(p_text),'kind',p_kind,'consent',true)::text);
 perform pg_advisory_xact_lock(hashtextextended('mahmuda-intake:'||p_request_id,0));
 select * into prior from mahmuda_private.website_intake_requests where request_id=p_request_id;
 if found then
  if prior.payload_hash<>fingerprint then raise exception 'REQUEST_CONFLICT' using errcode='PT409';end if;
  select * into c from mahmuda_private.conversations where id=prior.conversation_id;
  return jsonb_build_object('success',true,'company','mahmuda','receipt_id',p_request_id,'has_lead',c.lead_id is not null,'has_assignee',c.assigned_staff is not null,'routing_state',case when c.lead_id is not null and c.assigned_staff is not null and c.assignment_issue is null then 'assigned' else 'pending' end);
 end if;
 perform pg_advisory_xact_lock(hashtextextended('customer-website:mahmuda:'||p_token_hash,0));
 -- Serialize the original visitor's quota while keeping each explicit inquiry in its own conversation.
 SELECT count(*) INTO n FROM mahmuda_private.website_intake_requests WHERE visitor_hash=p_token_hash AND created_at>now()-interval '1 minute';
 IF n>=8 THEN RAISE EXCEPTION 'RATE_LIMITED' USING ERRCODE='PT429'; END IF;
 inquiry_session:=encode(sha256(convert_to('mahmuda:inquiry:'||p_request_id||':'||p_token_hash,'UTF8')),'hex');
 select * into s from ai_private.customer_website_sessions where company='mahmuda'and token_hash=inquiry_session for update;
 if found and s.expires_at<=now() then raise exception 'SESSION_EXPIRED' using errcode='PT409';end if;
 if not found then
  perform pg_advisory_xact_lock(hashtextextended('customer-website-limit:mahmuda',0));
  select count(*) into n from ai_private.customer_website_sessions where company='mahmuda'and created_at>now()-interval '1 minute';
  if n>=30 then raise exception 'RATE_LIMITED' using errcode='PT429';end if;
  cid:=gen_random_uuid();
  insert into mahmuda_private.conversations(id,channel,account_id,phone_number,contact_name,contact_type,last_message_at)
   values(cid,'website','website:mahmuda','web:'||cid,btrim(p_name),'website',now());
  insert into ai_private.customer_website_sessions(company,token_hash,conversation_id)values('mahmuda',inquiry_session,cid)returning * into s;
 end if;
 cid:=s.conversation_id;
 select * into c from mahmuda_private.conversations where id=cid for update;
 if not found or c.channel<>'website' or c.account_id<>'website:mahmuda' then raise exception 'INVALID_SESSION' using errcode='42501';end if;
 select customer_mobile into known_mobile from ai_private.customer_chat_flow where company='mahmuda'and conversation_id=cid;
 if known_mobile is not null and known_mobile<>mobile then raise exception 'CONTACT_CHANGED_REVIEW' using errcode='PT409';end if;
 select count(*) into n from ai_private.customer_website_requests where company='mahmuda'and conversation_id=cid and created_at>now()-interval '1 minute';
 if n>=8 then raise exception 'RATE_LIMITED' using errcode='PT429';end if;
 body:='Mahmuda Global — '||p_kind||E'\nনাম: '||btrim(p_name)||E'\nমোবাইল: +'||mobile||E'\n'||btrim(p_text);
 -- Form consent supplies the structured mobile; free-text parsing must not replace it.
 insert into ai_private.customer_chat_flow(company,conversation_id,qualification_started_at,customer_mobile)
  values('mahmuda',cid,now(),mobile)
  on conflict(company,conversation_id)do update set customer_mobile=excluded.customer_mobile,updated_at=now();
 update ai_private.customer_website_sessions set contact_consent_at=now()where company='mahmuda'and conversation_id=cid;
 insert into ai_private.customer_website_requests(company,conversation_id,request_id,body_hash,completed)values('mahmuda',cid,p_request_id,md5(body),true);
 update mahmuda_private.conversations set contact_name=btrim(p_name),last_message=body,last_message_at=now(),last_customer_message_at=now(),last_customer_account_id='website:mahmuda',updated_at=now()where id=cid;
 insert into mahmuda_private.messages(conversation_id,sender_type,sender_name,message_type,content,status)
  values(cid,'customer','Website Visitor','text',body,'received')returning id into mid;
 update ai_private.customer_chat_flow set mobile_message_id=mid where company='mahmuda'and conversation_id=cid;
 -- A submitted application/contact request is explicit team handover, not conversational qualification.
 -- Canonical ingestion preserves existing owners, staff capacity, notifications and AI-pause state.
 insert into mahmuda_private.website_intake_requests(request_id,payload_hash,conversation_id,message_id,visitor_hash)
 values(p_request_id,fingerprint,cid,mid,p_token_hash);
 perform ai_private.customer_chat_ingest('mahmuda',cid,mid,true);
 
 select * into c from mahmuda_private.conversations where id=cid;
 return jsonb_build_object('success',true,'company','mahmuda','receipt_id',p_request_id,'has_lead',c.lead_id is not null,'has_assignee',c.assigned_staff is not null,'routing_state',case when c.lead_id is not null and c.assigned_staff is not null and c.assignment_issue is null then 'assigned' else 'pending' end);
end $function$
$definition$;
 END IF;
 IF md5(pg_get_functiondef(routine))<>'398890d824b6864f46d7667d64049b3a' THEN RAISE EXCEPTION 'INQUIRY_DEFINITION_CHANGED'; END IF;
END $upgrade$;

DO $upgrade$
DECLARE routine regprocedure:=to_regprocedure('public.company_owned_website_intake(text,text,uuid,text,text,text,text,boolean,text)');
BEGIN
 IF routine IS NULL OR NOT EXISTS(SELECT FROM pg_proc WHERE oid=routine AND proowner='postgres'::regrole AND proacl::text='{postgres=X/postgres,service_role=X/postgres}') THEN RAISE EXCEPTION 'INQUIRY_PRIVILEGES_CHANGED'; END IF;
 IF md5(pg_get_functiondef(routine))='945a03060b81430cbf250b63ec1bf8bc' THEN
  EXECUTE $definition$
CREATE OR REPLACE FUNCTION public.company_owned_website_intake(p_project text, p_company text, p_request_id uuid, p_token_hash text, p_name text, p_mobile text, p_text text, p_consent boolean, p_kind text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare handler regprocedure:=to_regprocedure('public.app_mahmuda_website_intake(uuid,text,text,text,text,boolean,text)');
 ingest regprocedure:=to_regprocedure('ai_private.customer_chat_ingest(text,uuid,uuid,boolean,text)');
 result jsonb;
begin
 if p_project is distinct from 'pkvklrqjievifymscozs' or p_company is distinct from 'mahmuda' or not exists(
   select 1 from lead_inbox.installation where singleton and agency='mahmuda' and project_ref='pkvklrqjievifymscozs')
 then raise exception 'UNVERIFIED_DESTINATION' using errcode='42501';end if;
 if handler is null or ingest is null or md5(pg_get_functiondef(handler)) is distinct from '398890d824b6864f46d7667d64049b3a'
  or md5(pg_get_functiondef(ingest)) is distinct from 'cc3eaeb4f8038196e646c642367cea12'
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
end $function$
$definition$;
 END IF;
 IF md5(pg_get_functiondef(routine))<>'c02250b2b72e171cf6b7b986c19c18d7' THEN RAISE EXCEPTION 'INQUIRY_DEFINITION_CHANGED'; END IF;
END $upgrade$;
COMMIT;
