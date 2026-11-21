-- Native WhatsApp only. Install after the official Staff takeover and receipt migrations.
begin;
set local lock_timeout = '3s';

create table lead_routing.official_wa_template_attempt (
 request_id uuid primary key references lead_routing.send_attempt(request_id),
 conversation bigint not null references lead_routing.conversation, purpose text not null,
 locale text not null check(locale in ('bn','en_US')), consent_event text not null,
 consent_at timestamptz not null, source text not null default 'signed_inbound_whatsapp',
 template_id text not null, request_digest bytea not null, dispatched_at timestamptz,
 unique(conversation,consent_event)
);
alter table lead_routing.official_wa_template_attempt enable row level security;
revoke all on lead_routing.official_wa_template_attempt from public,anon,authenticated,service_role;

create function lead_routing.official_wa_template_consent_text(p_id bigint,p_purpose text,p_lang text,p_grant boolean)
returns text language sql immutable strict set search_path='' as $f$
 select case when p_lang='bn' then
   case when p_grant then format('আমি PL-%s নম্বর অনুসন্ধানের জন্য WhatsApp-এ একবার %s পেতে সম্মতি দিচ্ছি।',p_id,bn)
        else format('আমি PL-%s নম্বর অনুসন্ধানের জন্য %s পাওয়ার সম্মতি প্রত্যাহার করছি।',p_id,bn) end
 when p_lang='en_US' then
   case when p_grant then format('I agree to receive one WhatsApp %s for inquiry PL-%s.',en,p_id)
        else format('I withdraw permission for a WhatsApp %s for inquiry PL-%s.',en,p_id) end
 end
 from (values ('inquiry_ack','প্রাপ্তির স্বীকৃতি','acknowledgment'),
 ('requested_followup','অনুরোধ করা ফোনালাপের রিমাইন্ডার','requested callback reminder'),
 ('document_request','নথি জমা দেওয়ার অনুরোধ','document request'),
 ('application_status','আবেদনের অবস্থার আপডেট','application status update'),
 ('appointment_reminder','সাক্ষাতের রিমাইন্ডার','appointment reminder'),
 ('processing_update','প্রক্রিয়ার অগ্রগতির খবর','processing update')) purposes(key,bn,en)
 where key=p_purpose
$f$;

create function public.app_official_wa_template(p_action text,p_id bigint,p_subject uuid,p_agency text,p_version bigint,
 p_purpose text,p_lang text,p_key uuid default null,p_template text default null,p_values jsonb default null,p_body text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $f$
declare c conversation%rowtype; recipient text; grant_text text; revoke_text text; proof record; prior record;
        last_pref timestamptz; fingerprint bytea; wanted int; other_lang text; available boolean;
begin
 if p_action is null or p_action not in ('inspect','reserve','authorize') then raise exception 'Invalid action'; end if;
 grant_text:=official_wa_template_consent_text(p_id,p_purpose,p_lang,true);
 revoke_text:=official_wa_template_consent_text(p_id,p_purpose,p_lang,false);
 if grant_text is null then raise exception 'Invalid template purpose or locale'; end if;
 perform require_marketplace_writes();
 -- Inbound routing and ownership changes serialize on the same account and inquiry.
 perform from lead_routing.cursor where account='1316430438228100' for update;
 select * into c from conversation where id=p_id and account='1316430438228100' and closed_at is null for update;
 if not found or c.agency is distinct from p_agency or c.version is distinct from p_version
 or not exists(select from owner_scope(p_id,p_subject) where (agency_id,staff_id,owner_version)=(c.agency,c.staff,c.version))
 or not exists(select from marketplace_inquiry where conversation=p_id and channel='whatsapp') then
   raise exception 'Assigned WhatsApp Staff required' using errcode='42501';
 end if;
 select l.recipient into strict recipient from peer_lane l where (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central');
 select x.occurred_at into last_pref from marketplace_consent x where (x.account,x.peer_key)=(c.account,c.peer_key);
 other_lang:=case p_lang when 'bn' then 'en_US' else 'bn' end;
 -- Only signed native ingress for this exact customer, inquiry and selected language may grant.
 -- A revocation in either language wins a timestamp tie. Global START cannot revive older proof.
 select m.provider_event,m.occurred_at,btrim(m.content->>'text')=grant_text as granted into proof
 from lead_routing.event e join lead_routing.message m using(account,provider_event)
 join lead_routing.ingress_identity g using(account,provider_event)
 where e.conversation=p_id and e.account=c.account and g.peer_key=c.peer_key and m.provider_event like 'wamid.%'
 and m.content->>'type'='text' and m.occurred_at between greatest(now()-interval '7 days',coalesce(last_pref,'-infinity')) and now()
 and btrim(m.content->>'text') in (grant_text,revoke_text,official_wa_template_consent_text(p_id,p_purpose,other_lang,false))
 order by m.occurred_at desc,(btrim(m.content->>'text')=grant_text) asc,m.provider_event desc limit 1;
 available:=coalesce(proof.granted,false) and (last_pref is null or proof.occurred_at>last_pref)
 and not exists(select from marketplace_consent x where (x.account,x.peer_key)=(c.account,c.peer_key) and x.opted_out)
 and exists(select from official_whatsapp_takeover t where t.taken_at<=proof.occurred_at and (t.conversation,t.agency,t.staff,t.subject,t.owner_version)=(p_id,c.agency,c.staff,p_subject,c.version))
 and (public.app_marketplace_channel_settings()->>'send_enabled')::boolean is true;
 if p_action='inspect' then
   return jsonb_build_object('consent_text',grant_text,'withdrawal_text',revoke_text,
     'available',available and not exists(select from official_wa_template_attempt where conversation=p_id and consent_event=proof.provider_event));
 end if;
 wanted:=case p_purpose when 'inquiry_ack' then 1 when 'appointment_reminder' then 3 when 'processing_update' then 3 else 2 end;
 if p_key is null or p_template is null or p_template !~ '^[0-9]{5,30}$' or p_values is null or jsonb_typeof(p_values)<>'array'
 or jsonb_array_length(p_values)<>wanted or (p_values->>0) is distinct from ('PL-'||p_id)
 or exists(select from jsonb_array_elements(p_values) x where jsonb_typeof(x)<>'string' or length(btrim(x#>>'{}')) not between 1 and 130)
 or coalesce(length(p_body),0) not between 1 and 1024 then raise exception 'Invalid template content'; end if;
 fingerprint:=sha256(convert_to(jsonb_build_array('official_wa_template',p_id,p_agency,p_purpose,p_lang,p_template,p_values,p_body)::text,'UTF8'));
 select s.state,a.conversation,a.request_digest,a.consent_event,a.dispatched_at into prior
 from official_wa_template_attempt a join send_attempt s using(request_id) where a.request_id=p_key for update of a;
 if found then
   if prior.conversation<>p_id or prior.request_digest<>fingerprint then raise exception 'Conflicting request'; end if;
   if p_action='reserve' then return jsonb_build_object('state',case prior.state when 'accepted' then 'accepted' else 'review' end); end if;
   if prior.state<>'sending' or prior.dispatched_at is not null or not available or proof.provider_event is distinct from prior.consent_event
     then return jsonb_build_object('state','denied'); end if;
   update official_wa_template_attempt set dispatched_at=clock_timestamp() where request_id=p_key;
   return jsonb_build_object('state','authorized','recipient',recipient);
 end if;
 if p_action<>'reserve' or not available then return jsonb_build_object('state','denied'); end if;
 if exists(select from send_attempt where request_id=p_key or (conversation=p_id and state in('sending','review')))
 or exists(select from marketplace_staff_reply where request_id=p_key)
 or exists(select from official_wa_template_attempt where conversation=p_id and consent_event=proof.provider_event)
 then return jsonb_build_object('state','review'); end if;
 insert into send_attempt(request_id,conversation,subject,owner_version,body_digest,state)
 values(p_key,p_id,p_subject,p_version,fingerprint,'sending');
 insert into official_wa_template_attempt(request_id,conversation,purpose,locale,consent_event,consent_at,template_id,request_digest)
 values(p_key,p_id,p_purpose,p_lang,proof.provider_event,proof.occurred_at,p_template,fingerprint);
 insert into marketplace_staff_reply(request_id,conversation,agency,staff,subject,version,body)
 values(p_key,p_id,c.agency,c.staff,p_subject,c.version,p_body);
 return jsonb_build_object('state','reserved');
end $f$;
revoke all on function lead_routing.official_wa_template_consent_text(bigint,text,text,boolean),
 public.app_official_wa_template(text,bigint,uuid,text,bigint,text,text,uuid,text,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.app_official_wa_template(text,bigint,uuid,text,bigint,text,text,uuid,text,jsonb,text) to service_role;
do $audit$
begin
 if exists(select from pg_class c cross join lateral aclexplode(c.relacl) a
   where c.oid='lead_routing.official_wa_template_attempt'::regclass and a.grantee<>c.relowner) then
   raise exception 'Unexpected template data grant'; end if;
 if exists(select from pg_proc p cross join lateral aclexplode(p.proacl) a where
   p.oid in('lead_routing.official_wa_template_consent_text(bigint,text,text,boolean)'::regprocedure,
    'public.app_official_wa_template(text,bigint,uuid,text,bigint,text,text,uuid,text,jsonb,text)'::regprocedure)
   and a.privilege_type='EXECUTE' and a.grantee<>p.proowner and not (
   p.proname='app_official_wa_template' and a.grantee='service_role'::regrole::oid)) then
   raise exception 'Unexpected template dispatch grant'; end if;
end $audit$;
commit;
