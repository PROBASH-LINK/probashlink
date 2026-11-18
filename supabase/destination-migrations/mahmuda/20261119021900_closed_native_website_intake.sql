-- Closed website intake structures copied from source definitions only. No customer, setting, staff, notification, trigger or job is seeded.
begin;
set local lock_timeout='5s';
do $guard$ begin
 if not exists (select 1 from lead_inbox.installation where singleton and agency='mahmuda' and project_ref='pkvklrqjievifymscozs')
 or md5(pg_get_functiondef('ai_private.customer_chat_phone(text)'::regprocedure)) is distinct from '398ee915f7d84dc6faa861eafbc14a32'
 or to_regprocedure('public.company_owned_website_intake(text,text,uuid,text,text,text,text,boolean,text)') is null
 then raise exception 'DESTINATION_NATIVE_INTAKE_NOT_VERIFIED';end if;
end $guard$;
CREATE SCHEMA IF NOT EXISTS "ai_private";
CREATE TABLE "ai_private"."customer_chat_alerts" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "company" text NOT NULL,
  "conversation_id" uuid NOT NULL,
  "staff_username" text NOT NULL,
  "staff_phone" text NOT NULL,
  "assigned_at" timestamp with time zone NOT NULL,
  "payload" jsonb NOT NULL,
  "state" text DEFAULT 'queued'::text NOT NULL,
  "provider_id" text,
  "error_code" text,
  "claim_token" uuid,
  "locked_until" timestamp with time zone,
  "attempts" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "next_eligible_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ai_private"."customer_chat_alerts" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ai_private"."customer_chat_assignment_audit" (
  "id" bigint GENERATED ALWAYS AS IDENTITY (SEQUENCE NAME "ai_private"."customer_chat_assignment_audit_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE) NOT NULL,
  "company" text NOT NULL,
  "conversation_id" uuid,
  "lead_id" bigint,
  "staff_username" text NOT NULL,
  "assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
  "source" text NOT NULL
);
ALTER TABLE "ai_private"."customer_chat_assignment_audit" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ai_private"."customer_chat_config" (
  "company" text NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "activated_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ai_private"."customer_chat_config" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ai_private"."customer_chat_flow" (
  "company" text NOT NULL,
  "conversation_id" uuid NOT NULL,
  "qualification_started_at" timestamp with time zone NOT NULL,
  "customer_mobile" text,
  "mobile_message_id" uuid,
  "introduction_job" uuid,
  "introduction_message_id" uuid,
  "introduction_state" text DEFAULT 'pending'::text NOT NULL,
  "last_issue" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ai_private"."customer_chat_flow" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ai_private"."customer_chat_read_baseline" (
  "company" text NOT NULL,
  "conversation_id" uuid NOT NULL,
  "seen_at" timestamp with time zone
);
ALTER TABLE "ai_private"."customer_chat_read_baseline" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ai_private"."customer_chat_staff_rules" (
  "company" text NOT NULL,
  "staff_id" bigint NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "daily_limit" integer,
  "leave_from" date,
  "leave_to" date,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ai_private"."customer_chat_staff_rules" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ai_private"."customer_website_requests" (
  "company" text NOT NULL,
  "conversation_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "body_hash" text NOT NULL,
  "completed" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE "ai_private"."customer_website_requests" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ai_private"."customer_website_sessions" (
  "company" text NOT NULL,
  "token_hash" text NOT NULL,
  "conversation_id" uuid NOT NULL,
  "expires_at" timestamp with time zone DEFAULT (now() + '7 days'::interval) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "contact_consent_at" timestamp with time zone
);
ALTER TABLE "ai_private"."customer_website_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_private"."customer_chat_alerts" ADD CONSTRAINT "customer_chat_alerts_company_conversation_id_staff_username_key" UNIQUE (company, conversation_id, staff_username, assigned_at);
ALTER TABLE "ai_private"."customer_chat_alerts" ADD CONSTRAINT "customer_chat_alerts_pkey" PRIMARY KEY (id);
ALTER TABLE "ai_private"."customer_chat_alerts" ADD CONSTRAINT "customer_chat_alerts_state_check" CHECK ((state = ANY (ARRAY['queued'::text, 'claimed'::text, 'accepted'::text, 'delivered'::text, 'read'::text, 'pending_sender'::text, 'pending_window'::text, 'uncertain'::text, 'failed'::text])));
ALTER TABLE "ai_private"."customer_chat_assignment_audit" ADD CONSTRAINT "customer_chat_assignment_audit_check" CHECK (((conversation_id IS NOT NULL) OR (lead_id IS NOT NULL)));
ALTER TABLE "ai_private"."customer_chat_assignment_audit" ADD CONSTRAINT "customer_chat_assignment_audit_pkey" PRIMARY KEY (id);
ALTER TABLE "ai_private"."customer_chat_config" ADD CONSTRAINT "customer_chat_config_company_check" CHECK ((company = ANY (ARRAY['alislah'::text, 'thawabet'::text, 'srp'::text, 'mahmuda'::text, 'ayman'::text])));
ALTER TABLE "ai_private"."customer_chat_config" ADD CONSTRAINT "customer_chat_config_pkey" PRIMARY KEY (company);
ALTER TABLE "ai_private"."customer_chat_flow" ADD CONSTRAINT "customer_chat_flow_company_introduction_job_key" UNIQUE (company, introduction_job);
ALTER TABLE "ai_private"."customer_chat_flow" ADD CONSTRAINT "customer_chat_flow_customer_mobile_check" CHECK ((customer_mobile ~ '^[1-9][0-9]{7,14}$'::text));
ALTER TABLE "ai_private"."customer_chat_flow" ADD CONSTRAINT "customer_chat_flow_introduction_state_check" CHECK ((introduction_state = ANY (ARRAY['pending'::text, 'reserved'::text, 'accepted'::text, 'delivered'::text, 'read'::text, 'uncertain'::text, 'failed'::text, 'suppressed'::text])));
ALTER TABLE "ai_private"."customer_chat_flow" ADD CONSTRAINT "customer_chat_flow_pkey" PRIMARY KEY (company, conversation_id);
ALTER TABLE "ai_private"."customer_chat_read_baseline" ADD CONSTRAINT "customer_chat_read_baseline_pkey" PRIMARY KEY (company, conversation_id);
ALTER TABLE "ai_private"."customer_chat_staff_rules" ADD CONSTRAINT "customer_chat_staff_rules_check" CHECK ((((leave_from IS NULL) AND (leave_to IS NULL)) OR ((leave_from IS NOT NULL) AND (leave_to >= leave_from))));
ALTER TABLE "ai_private"."customer_chat_staff_rules" ADD CONSTRAINT "customer_chat_staff_rules_daily_limit_check" CHECK (((daily_limit >= 0) AND (daily_limit <= 100000)));
ALTER TABLE "ai_private"."customer_chat_staff_rules" ADD CONSTRAINT "customer_chat_staff_rules_pkey" PRIMARY KEY (company, staff_id);
ALTER TABLE "ai_private"."customer_website_requests" ADD CONSTRAINT "customer_website_requests_pkey" PRIMARY KEY (company, conversation_id, request_id);
ALTER TABLE "ai_private"."customer_website_sessions" ADD CONSTRAINT "customer_website_sessions_company_conversation_id_key" UNIQUE (company, conversation_id);
ALTER TABLE "ai_private"."customer_website_sessions" ADD CONSTRAINT "customer_website_sessions_pkey" PRIMARY KEY (company, token_hash);
ALTER TABLE "ai_private"."customer_website_sessions" ADD CONSTRAINT "customer_website_sessions_token_hash_check" CHECK ((token_hash ~ '^[a-f0-9]{64}$'::text));
ALTER TABLE "ai_private"."customer_chat_alerts" ADD CONSTRAINT "customer_chat_alerts_company_fkey" FOREIGN KEY (company) REFERENCES ai_private.customer_chat_config(company);
ALTER TABLE "ai_private"."customer_chat_assignment_audit" ADD CONSTRAINT "customer_chat_assignment_audit_company_fkey" FOREIGN KEY (company) REFERENCES ai_private.customer_chat_config(company);
ALTER TABLE "ai_private"."customer_chat_flow" ADD CONSTRAINT "customer_chat_flow_company_fkey" FOREIGN KEY (company) REFERENCES ai_private.customer_chat_config(company);
ALTER TABLE "ai_private"."customer_chat_read_baseline" ADD CONSTRAINT "customer_chat_read_baseline_company_fkey" FOREIGN KEY (company) REFERENCES ai_private.customer_chat_config(company);
ALTER TABLE "ai_private"."customer_chat_staff_rules" ADD CONSTRAINT "customer_chat_staff_rules_company_fkey" FOREIGN KEY (company) REFERENCES ai_private.customer_chat_config(company);
ALTER TABLE "ai_private"."customer_website_requests" ADD CONSTRAINT "customer_website_requests_company_fkey" FOREIGN KEY (company) REFERENCES ai_private.customer_chat_config(company);
ALTER TABLE "ai_private"."customer_website_sessions" ADD CONSTRAINT "customer_website_sessions_company_fkey" FOREIGN KEY (company) REFERENCES ai_private.customer_chat_config(company);
CREATE INDEX customer_chat_alert_pending ON ai_private.customer_chat_alerts USING btree (company, created_at) WHERE (state = ANY (ARRAY['queued'::text, 'pending_sender'::text, 'pending_window'::text]));
CREATE INDEX customer_chat_alerts_eligible_idx ON ai_private.customer_chat_alerts USING btree (company, next_eligible_at, created_at, id) WHERE (state = ANY (ARRAY['queued'::text, 'pending_sender'::text, 'pending_window'::text]));
CREATE INDEX customer_chat_assignment_capacity ON ai_private.customer_chat_assignment_audit USING btree (company, staff_username, assigned_at);
CREATE INDEX customer_website_request_limit ON ai_private.customer_website_requests USING btree (company, conversation_id, created_at);
REVOKE ALL ON SEQUENCE "ai_private"."customer_chat_assignment_audit_id_seq" FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE "ai_private"."customer_chat_alerts" ADD CONSTRAINT physical_company_only CHECK (company='mahmuda');
REVOKE ALL ON TABLE "ai_private"."customer_chat_alerts" FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE "ai_private"."customer_chat_assignment_audit" ADD CONSTRAINT physical_company_only CHECK (company='mahmuda');
REVOKE ALL ON TABLE "ai_private"."customer_chat_assignment_audit" FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE "ai_private"."customer_chat_config" ADD CONSTRAINT physical_company_only CHECK (company='mahmuda');
REVOKE ALL ON TABLE "ai_private"."customer_chat_config" FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE "ai_private"."customer_chat_flow" ADD CONSTRAINT physical_company_only CHECK (company='mahmuda');
REVOKE ALL ON TABLE "ai_private"."customer_chat_flow" FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE "ai_private"."customer_chat_read_baseline" ADD CONSTRAINT physical_company_only CHECK (company='mahmuda');
REVOKE ALL ON TABLE "ai_private"."customer_chat_read_baseline" FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE "ai_private"."customer_chat_staff_rules" ADD CONSTRAINT physical_company_only CHECK (company='mahmuda');
REVOKE ALL ON TABLE "ai_private"."customer_chat_staff_rules" FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE "ai_private"."customer_website_requests" ADD CONSTRAINT physical_company_only CHECK (company='mahmuda');
REVOKE ALL ON TABLE "ai_private"."customer_website_requests" FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE "ai_private"."customer_website_sessions" ADD CONSTRAINT physical_company_only CHECK (company='mahmuda');
REVOKE ALL ON TABLE "ai_private"."customer_website_sessions" FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ai_private.customer_chat_schema(p_company text, p_kind text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
begin
 if p_company not in ('alislah','thawabet','srp','mahmuda','ayman') or p_company is null or p_kind not in ('data','chat') or p_kind is null then raise exception 'INVALID_COMPANY' using errcode='22023';end if;
 return case when p_company='alislah' then 'public' when p_kind='data' then p_company else p_company||'_private' end;
end $function$;
REVOKE ALL ON FUNCTION ai_private.customer_chat_schema(text, text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ai_private.customer_chat_active(p_company text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from ai_private.customer_chat_config where company=p_company and enabled)
$function$;
REVOKE ALL ON FUNCTION ai_private.customer_chat_active(text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ai_private.customer_chat_conversation(p_company text, p_id uuid, p_lock boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s text:=ai_private.customer_chat_schema(p_company,'chat');t text:=case when p_company='alislah' then 'whatsapp_conversations' else 'conversations' end;r jsonb;
begin
 execute format('select to_jsonb(c) from %I.%I c where id=$1%s',s,t,case when p_lock then ' for update' else '' end) into r using p_id;
 if r is null then raise exception 'CONVERSATION_NOT_FOUND' using errcode='P0002';end if;
 return r;
end $function$;
REVOKE ALL ON FUNCTION ai_private.customer_chat_conversation(text, uuid, boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ai_private.customer_chat_staff(p_company text, p_username text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s text:=ai_private.customer_chat_schema(p_company,'data');r jsonb;active boolean;matches integer;
begin
 execute format('select count(*) from %I.staff_list where lower(btrim(username))=lower(btrim($1))',s) into matches using p_username;
 if matches<>1 then return null;end if;
 execute format('select jsonb_build_object(''id'',id,''username'',username,''name'',name,''phone'',phone,''on_ad'',on_ad) from %I.staff_list where lower(btrim(username))=lower(btrim($1))',s) into r using p_username;
 if r is null then return null;end if;
 if p_company='alislah' then
  select exists(select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id and o.active where m.legacy_table='staff_list' and m.legacy_id=r->>'id' and m.portal='management' and m.active and m.verified_at is not null and m.permissions @> array['portal.management']::text[]) into active;
 else
  execute format('select exists(select 1 from %I.memberships m join auth.users u on u.id=m.auth_user_id where m.staff_id=$1 and m.active and m.verified_at is not null and m.verified_by is not null and (u.banned_until is null or u.banned_until<=now()))',ai_private.customer_chat_schema(p_company,'chat')) into active using (r->>'id')::bigint;
 end if;
 return case when active and ai_private.customer_chat_phone(r->>'phone') is not null then r||jsonb_build_object('phone',ai_private.customer_chat_phone(r->>'phone')) else null end;
end $function$;
REVOKE ALL ON FUNCTION ai_private.customer_chat_staff(text, text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ai_private.customer_chat_update(p_company text, p_id uuid, p_changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s text:=ai_private.customer_chat_schema(p_company,'chat');t text:=case when p_company='alislah' then 'whatsapp_conversations' else 'conversations' end;r jsonb;
begin
 if jsonb_typeof(p_changes)<>'object' or exists(select 1 from jsonb_object_keys(p_changes) k where k not in ('assigned_staff','assigned_at','assignment_source','assignment_issue','lead_id','qualification_started_at','prospect_archived_at','is_ai_active','contact_name')) then raise exception 'INVALID_FLOW_UPDATE' using errcode='22023';end if;
 r:=ai_private.customer_chat_conversation(p_company,p_id,true)||p_changes;
 execute format('update %I.%I set assigned_staff=$2->>''assigned_staff'',assigned_at=($2->>''assigned_at'')::timestamptz,assignment_source=$2->>''assignment_source'',assignment_issue=$2->>''assignment_issue'',lead_id=($2->>''lead_id'')::bigint,qualification_started_at=($2->>''qualification_started_at'')::timestamptz,prospect_archived_at=($2->>''prospect_archived_at'')::timestamptz,is_ai_active=($2->>''is_ai_active'')::boolean,contact_name=$2->>''contact_name'',updated_at=now() where id=$1 returning to_jsonb(%I)',s,t,t) into r using p_id,r;
 return r;
end $function$;
REVOKE ALL ON FUNCTION ai_private.customer_chat_update(text, uuid, jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ai_private.customer_chat_eligible(p_company text)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ds text:=ai_private.customer_chat_schema(p_company,'data');cs text:=ai_private.customer_chat_schema(p_company,'chat');r jsonb;rules ai_private.customer_chat_staff_rules;used bigint;
begin
 if p_company='alislah' then
  return query select jsonb_build_object('id',s.id,'username',s.username,'name',s.name,'phone',ai_private.customer_chat_phone(s.phone)) from ai_private.chat_eligible() s;return;
 end if;
 for r in execute format('select jsonb_build_object(''id'',s.id,''username'',s.username,''name'',s.name,''phone'',s.phone,''user_id'',m.auth_user_id) from %I.staff_list s join %I.memberships m on m.staff_id=s.id join auth.users u on u.id=m.auth_user_id where app_private.staff_assignment_eligible($1,s.id) and m.active and m.verified_at is not null and m.verified_by is not null and (u.banned_until is null or u.banned_until<=now()) and s.on_ad and nullif(btrim(s.username),'''') is not null and (select count(*) from %I.staff_list x where lower(btrim(x.username))=lower(btrim(s.username)))=1 order by s.id',ds,cs,ds) using p_company loop
  if ai_private.customer_chat_phone(r->>'phone') is null then continue;end if;
  select * into rules from ai_private.customer_chat_staff_rules where company=p_company and staff_id=(r->>'id')::bigint;
  if found and (not rules.enabled or (now() at time zone 'Asia/Dhaka')::date between rules.leave_from and rules.leave_to) then continue;end if;
  if rules.daily_limit is not null then
   execute format('select (select count(*) from %I.conversations where lower(assigned_staff)=lower($1) and assigned_at>=date_trunc(''day'',now() at time zone ''Asia/Dhaka'') at time zone ''Asia/Dhaka'') + (select count(*) from ai_private.customer_chat_assignment_audit a where a.company=$2 and lower(a.staff_username)=lower($1) and a.lead_id is not null and a.assigned_at>=date_trunc(''day'',now() at time zone ''Asia/Dhaka'') at time zone ''Asia/Dhaka'' and not exists(select 1 from %I.conversations c where c.lead_id=a.lead_id and lower(c.assigned_staff)=lower($1) and c.assigned_at>=date_trunc(''day'',now() at time zone ''Asia/Dhaka'') at time zone ''Asia/Dhaka''))',cs,cs) into used using r->>'username',p_company;
   if used>=rules.daily_limit then continue;end if;
  end if;
  return next r||jsonb_build_object('phone',ai_private.customer_chat_phone(r->>'phone'));
 end loop;
end $function$;
REVOKE ALL ON FUNCTION ai_private.customer_chat_eligible(text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ai_private.customer_chat_assign(p_company text, p_id uuid, p_owner text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c jsonb;st jsonb;last_id bigint;cs text:=ai_private.customer_chat_schema(p_company,'chat');assigned timestamptz;prior_open_flag text;
begin
 c:=ai_private.customer_chat_conversation(p_company,p_id,true);
 if nullif(btrim(c->>'assigned_staff'),'') is not null then return c;end if;
 if nullif(p_owner,'') is not null then
  st:=ai_private.customer_chat_staff(p_company,p_owner);
  if st is null then return ai_private.customer_chat_update(p_company,p_id,'{"assignment_issue":"ASSIGNEE_UNAVAILABLE"}');end if;
 else
  if p_company='alislah' then select last_staff_id into last_id from ai_private.chat_rotation where pool='customer' for update;
  else execute format('select last_staff_id from %I.assignment_cursor where singleton for update',cs) into last_id;end if;
  select value into st from ai_private.customer_chat_eligible(p_company) value order by case when (value->>'id')::bigint>coalesce(last_id,0) then 0 else 1 end,(value->>'id')::bigint limit 1;
  if st is null then return ai_private.customer_chat_update(p_company,p_id,'{"assignment_issue":"NO_ELIGIBLE_STAFF"}');end if;
  if p_company='alislah' then update ai_private.chat_rotation set last_staff_id=(st->>'id')::bigint where pool='customer';
  else execute format('update %I.assignment_cursor set last_staff_id=$1 where singleton',cs) using (st->>'id')::bigint;end if;
 end if;
 assigned:=clock_timestamp();
 -- The canonical preparation path owns introduction reservation; suppress the old assignment contact trigger.
 prior_open_flag:=current_setting('app.open_lead_chat',true);perform set_config('app.open_lead_chat','true',true);
 c:=ai_private.customer_chat_update(p_company,p_id,jsonb_build_object('assigned_staff',st->>'username','assigned_at',assigned,'assignment_source',case when p_owner is not null then 'lead_owner' else 'round_robin' end,'assignment_issue',null));
 perform set_config('app.open_lead_chat',coalesce(prior_open_flag,''),true);
 insert into ai_private.customer_chat_assignment_audit(company,conversation_id,lead_id,staff_username,assigned_at,source) values(p_company,p_id,(c->>'lead_id')::bigint,st->>'username',assigned,c->>'assignment_source');
 if p_company='alislah' then perform ai_private.chat_alert(p_id);
 else
  execute format('insert into %I.staff_notifications(user_id,conversation_id,kind) select m.auth_user_id,$1,''assigned'' from %I.memberships m where m.staff_id=$2 and m.active and m.verified_at is not null on conflict do nothing',cs,cs) using p_id,(st->>'id')::bigint;
  insert into ai_private.customer_chat_alerts(company,conversation_id,staff_username,staff_phone,assigned_at,payload)
  values(p_company,p_id,st->>'username',st->>'phone',assigned,jsonb_build_object('kind','lead_alert','company',p_company,'conversation_id',p_id,'staff',st->>'username')) on conflict do nothing;
 end if;
 return c;
end $function$;
REVOKE ALL ON FUNCTION ai_private.customer_chat_assign(text, uuid, text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION ai_private.customer_chat_ingest(p_company text, p_id uuid, p_message uuid, p_human boolean DEFAULT false, p_transcript text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cs text:=ai_private.customer_chat_schema(p_company,'chat');ds text:=ai_private.customer_chat_schema(p_company,'data');mt text:=case when p_company='alislah' then 'whatsapp_messages' else 'messages' end;c jsonb;m jsonb;f ai_private.customer_chat_flow;phone text;nums text[];text_value text;n bigint;owner_count integer;owner text;l jsonb;lid bigint;internal boolean;prior_handover_flag text;mobile_predicate text;
begin
 mobile_predicate:=case when p_company='alislah' then 'case when pg_catalog.regexp_replace(pg_catalog.translate(mobile,''০১২৩৪৫৬৭৮৯'',''0123456789''),''[^0-9]'','''',''g'') ~ ''^01[3-9][0-9]{8}$'' then ''88''||pg_catalog.regexp_replace(pg_catalog.translate(mobile,''০১২৩৪৫৬৭৮৯'',''0123456789''),''[^0-9]'','''',''g'') when pg_catalog.regexp_replace(pg_catalog.translate(mobile,''০১২৩৪৫৬৭৮৯'',''0123456789''),''[^0-9]'','''',''g'') ~ ''^1[3-9][0-9]{8}$'' then ''880''||pg_catalog.regexp_replace(pg_catalog.translate(mobile,''০১২৩৪৫৬৭৮৯'',''0123456789''),''[^0-9]'','''',''g'') when pg_catalog.regexp_replace(pg_catalog.translate(mobile,''০১২৩৪৫৬৭৮৯'',''0123456789''),''[^0-9]'','''',''g'') ~ ''^[1-9][0-9]{7,14}$'' then pg_catalog.regexp_replace(pg_catalog.translate(mobile,''০১২৩৪৫৬৭৮৯'',''0123456789''),''[^0-9]'','''',''g'') else null end' else 'ai_private.customer_chat_phone(mobile)' end;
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
  perform pg_advisory_xact_lock(hashtextextended(case when p_company='alislah' then 'chat-lead:'||phone else 'customer-lead:'||p_company||':'||phone end,0));
  execute format('select count(distinct lower(btrim(assigned_to))) from %I.leads where %s=$1 and nullif(btrim(assigned_to),'''') is not null',ds,mobile_predicate) into owner_count using phone;
  if owner_count>1 then perform ai_private.customer_chat_update(p_company,p_id,'{"assignment_issue":"AMBIGUOUS_LEAD_OWNER"}');return '{"review":true}'::jsonb;end if;
  execute format('select to_jsonb(l) from %I.leads l where %s=$1 order by case when nullif(btrim(assigned_to),'''') is not null then 0 else 1 end,created_at desc,id desc limit 1 for update',ds,mobile_predicate) into l using phone;
  owner:=nullif(btrim(l->>'assigned_to'),'');
  if owner is not null and nullif(btrim(c->>'assigned_staff'),'') is not null and lower(owner)<>lower(btrim(c->>'assigned_staff')) then
   perform ai_private.customer_chat_update(p_company,p_id,'{"assignment_issue":"EXISTING_LEAD_ASSIGNEE_CONFLICT"}');return '{"review":true}'::jsonb;
  end if;
  if owner is not null then
   c:=ai_private.customer_chat_assign(p_company,p_id,owner);
   if nullif(c->>'assigned_staff','') is null then return '{"review":true}'::jsonb;end if;
  end if;
 end if;
 execute format('select count(*) from %I.%I where conversation_id=$1 and sender_type=''customer'' and coalesce(message_type,''text'')<>''reaction'' and created_at>=$2',cs,mt) into n using p_id,f.qualification_started_at;
 c:=ai_private.customer_chat_update(p_company,p_id,jsonb_build_object('qualification_started_at',f.qualification_started_at,'prospect_archived_at',null));
 if n>=3 or p_human or nullif(c->>'assigned_staff','') is not null then
  c:=ai_private.customer_chat_assign(p_company,p_id);
  if nullif(c->>'assigned_staff','') is not null and phone is not null and (c->>'lead_id') is null then
   if l is null then
    -- Retain AL ISLAH's protected automatic lead creation marker.
    prior_handover_flag:=current_setting('app.live_chat_handover',true);perform set_config('app.live_chat_handover','true',true);
    execute format('insert into %I.leads(name,mobile,source,assigned_to,status) values($1,$2,''live_chat'',$3,''New'') returning id',ds) into lid using coalesce(nullif(c->>'contact_name',''),phone),phone,c->>'assigned_staff';
    perform set_config('app.live_chat_handover',coalesce(prior_handover_flag,''),true);
   else
    lid:=(l->>'id')::bigint;
    if nullif(l->>'assigned_to','') is null then execute format('update %I.leads set assigned_to=$2 where id=$1 and nullif(assigned_to,'''') is null',ds) using lid,c->>'assigned_staff';end if;
   end if;
   c:=ai_private.customer_chat_update(p_company,p_id,jsonb_build_object('lead_id',lid,'assignment_issue',null));
  end if;
 end if;
 return jsonb_build_object('active',true,'qualified',n>=3 or p_human,'assigned_staff',c->>'assigned_staff','lead_id',c->'lead_id','pending_phone',phone is null);
end $function$;
REVOKE ALL ON FUNCTION ai_private.customer_chat_ingest(text, uuid, uuid, boolean, text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.app_mahmuda_website_intake(p_request_id uuid, p_token_hash text, p_name text, p_mobile text, p_text text, p_consent boolean, p_kind text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 s ai_private.customer_website_sessions;
 prior mahmuda_private.website_intake_requests;
 c mahmuda_private.conversations;
 cid uuid;mid uuid;mobile text;body text;fingerprint text;n integer;known_mobile text;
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
 select * into s from ai_private.customer_website_sessions where company='mahmuda'and token_hash=p_token_hash for update;
 if found and s.expires_at<=now() then raise exception 'SESSION_EXPIRED' using errcode='PT409';end if;
 if not found then
  perform pg_advisory_xact_lock(hashtextextended('customer-website-limit:mahmuda',0));
  select count(*) into n from ai_private.customer_website_sessions where company='mahmuda'and created_at>now()-interval '1 minute';
  if n>=30 then raise exception 'RATE_LIMITED' using errcode='PT429';end if;
  cid:=gen_random_uuid();
  insert into mahmuda_private.conversations(id,channel,account_id,phone_number,contact_name,contact_type,last_message_at)
   values(cid,'website','website:mahmuda','web:'||cid,btrim(p_name),'website',now());
  insert into ai_private.customer_website_sessions(company,token_hash,conversation_id)values('mahmuda',p_token_hash,cid)returning * into s;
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
 perform ai_private.customer_chat_ingest('mahmuda',cid,mid,true);
 insert into mahmuda_private.website_intake_requests(request_id,payload_hash,conversation_id,message_id)values(p_request_id,fingerprint,cid,mid);
 select * into c from mahmuda_private.conversations where id=cid;
 return jsonb_build_object('success',true,'company','mahmuda','receipt_id',p_request_id,'has_lead',c.lead_id is not null,'has_assignee',c.assigned_staff is not null,'routing_state',case when c.lead_id is not null and c.assigned_staff is not null and c.assignment_issue is null then 'assigned' else 'pending' end);
end $function$;
REVOKE ALL ON FUNCTION public.app_mahmuda_website_intake(uuid,text,text,text,text,boolean,text) FROM PUBLIC,anon,authenticated,service_role;
-- Keep the service-role executable privilege on the native intake closed. The public facade checks
-- it as a readiness gate. The source staff lifecycle availability and activation predicates and
-- a verified local active roster have not been reconciled. Generic queue workers remain disabled.
notify pgrst,'reload schema';
commit;
