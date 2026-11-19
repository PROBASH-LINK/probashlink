-- Dedicated official Page, consent-bound transport and central intake assistant. No historical backfill.
begin;
set local search_path=pg_catalog,lead_routing;
alter table marketplace_inquiry drop constraint marketplace_inquiry_channel_check;
alter table marketplace_inquiry add check(channel in ('website','whatsapp','messenger'));
create table lead_routing.marketplace_page (
 singleton boolean primary key check(singleton), page_id text unique not null check(page_id='1444015505466912'),
 enabled boolean not null default false, verified_at timestamptz, webhook_verified_at timestamptz
);
insert into marketplace_page(singleton,page_id) values(true,'1444015505466912');
create table lead_routing.marketplace_page_peer (
 peer_key text primary key, page_id text not null references marketplace_page(page_id), psid text not null check(psid ~ '^[0-9]{5,30}$'), unique(page_id,psid)
);
create table lead_routing.marketplace_agent_control (singleton boolean primary key check(singleton),enabled boolean not null default false,meta_replies_enabled boolean not null default false);
insert into marketplace_agent_control(singleton) values(true);
create table lead_routing.marketplace_triage (
 id uuid primary key default gen_random_uuid(), conversation bigint not null references conversation, provider_event text not null,
 disposition text not null check(disposition in('clarification','handover','acknowledged')), reply text not null,
 state text not null check(state in('queued','working','published','sending','accepted','suppressed','review')),
 lease uuid, lease_until timestamptz, provider_id text, created_at timestamptz not null default clock_timestamp(),
 unique(conversation,provider_event)
);
create index marketplace_triage_queue on marketplace_triage(created_at) where state in ('queued','working');
create table lead_routing.marketplace_page_send (
 request_id uuid primary key references marketplace_staff_reply, state text not null check(state in('sending','accepted','review')),
 provider_id text, created_at timestamptz not null default now()
);
alter table marketplace_page enable row level security;
alter table marketplace_page_peer enable row level security;
alter table marketplace_agent_control enable row level security;
alter table marketplace_triage enable row level security;
alter table marketplace_page_send enable row level security;
revoke all on marketplace_page,marketplace_page_peer,marketplace_agent_control,marketplace_triage,marketplace_page_send from public,anon,authenticated,service_role;

create table lead_routing.marketplace_transport_attempt (
 id uuid primary key, channel text not null check(channel in('whatsapp','messenger')), peer_hash bytea not null,
 started_at timestamptz not null default clock_timestamp(), provider_id text, delivery text, receipt_at timestamptz,
 unique(channel,provider_id)
);
alter table lead_routing.marketplace_transport_attempt enable row level security;
revoke all on lead_routing.marketplace_transport_attempt from public,anon,authenticated,service_role;
create function lead_routing.marketplace_transport_reserve(p_key uuid,p_channel text,p_recipient text) returns void language sql set search_path=pg_catalog,lead_routing as $$
 insert into marketplace_transport_attempt(id,channel,peer_hash) values(p_key,p_channel,sha256(convert_to(p_recipient,'UTF8')))
$$;
create function lead_routing.marketplace_transport_finish(p_key uuid,p_provider text) returns text language plpgsql set search_path=pg_catalog,lead_routing as $$
declare known text;
begin
 select provider_id into known from marketplace_transport_attempt where id=p_key for update;
 if known is not null and p_provider is not null and known<>p_provider then raise exception 'Provider mismatch'; end if;
 if known is null and length(p_provider) between 1 and 500 then update marketplace_transport_attempt set provider_id=p_provider where id=p_key;known:=p_provider;end if;
 return known;
end $$;
create function public.app_marketplace_transport_receipt(p_channel text,p_account text,p_peer text,p_key uuid,p_provider text,p_status text,p_at timestamptz)
 returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare receipt marketplace_transport_attempt%rowtype;
begin
 if p_at is null or p_at>clock_timestamp()+interval '5 minutes' or p_peer is null or p_peer !~ '^[0-9]{5,30}$' or length(p_provider)>500
  or p_channel not in('whatsapp','messenger') or p_status not in ('sent','delivered','read','failed')
  or (p_channel='whatsapp' and (p_account is distinct from '1316430438228100' or p_provider is null))
  or (p_channel='messenger' and (p_account is distinct from '1444015505466912' or p_status not in('delivered','read'))) then return false; end if;
 for receipt in select * from marketplace_transport_attempt t where t.channel=p_channel and t.peer_hash=sha256(convert_to(p_peer,'UTF8'))
  and (p_key is null or t.id=p_key)
  and (t.provider_id=p_provider or (p_key=t.id and t.provider_id is null and p_provider is not null)
   or (p_channel='messenger' and p_provider is null and t.provider_id is not null and t.started_at<=p_at)) for update loop
   if receipt.delivery is null or (receipt.receipt_at<=p_at and (receipt.delivery='sent' or receipt.delivery='failed' and p_status in('delivered','read') or receipt.delivery='delivered' and p_status='read')) then
    update marketplace_transport_attempt set delivery=p_status,provider_id=coalesce(provider_id,p_provider),receipt_at=p_at where id=receipt.id;
   end if;
 end loop;
 return receipt.id is not null;
end $$;
revoke all on function lead_routing.marketplace_transport_reserve(uuid,text,text),lead_routing.marketplace_transport_finish(uuid,text),
 public.app_marketplace_transport_receipt(text,text,text,uuid,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_transport_receipt(text,text,text,uuid,text,text,timestamptz) to service_role;
create function public.app_marketplace_channel_settings() returns jsonb language sql stable security definer set search_path=pg_catalog,lead_routing as $$
 select jsonb_build_object('send_enabled',exists(select from marketplace_write_control where singleton and enabled)
  and exists(select from marketplace_agent_control where singleton and meta_replies_enabled)
  and not exists(select from public.ai_settings where key='training_mode' and value='true'),
  'assistant_enabled',exists(select from marketplace_agent_control where singleton and enabled) and exists(select from marketplace_write_control where singleton and enabled))
$$;
create function public.app_marketplace_page_verify(p_page text) returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
 update marketplace_page set verified_at=now(),webhook_verified_at=now() where page_id=p_page and enabled;
 return found;
end $$;
create function public.app_marketplace_messenger(p_page text,p_peer text,p_event text,p_at timestamptz,p_content jsonb) returns text
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare account_id constant text:='1316430438228100'; identity_key text; ev text; prior record; target bigint; slot text[]; inbound text:=p_content->>'text'; n integer;
begin
 perform lead_routing.require_marketplace_writes();
 if not exists(select from marketplace_page where page_id=p_page and enabled and verified_at is not null and webhook_verified_at is not null for share)
  then raise exception 'Official Page unavailable' using errcode='55000'; end if;
 if p_peer is null or p_peer !~ '^[0-9]{5,30}$' or coalesce(length(p_event),0) not between 1 and 500 or p_at is null
   or p_at<timestamp with time zone '2000-01-01' or p_at>clock_timestamp()+interval '5 minutes' or jsonb_typeof(p_content) is distinct from 'object'
   or coalesce(length(btrim(inbound)),0) not between 1 and 4000 or (p_content->>'type') not in ('text','attachment','postback')
   or not p_content ? 'type' or octet_length(p_content::text)>16384 then raise exception 'Invalid Messenger event' using errcode='22023'; end if;
 identity_key:='fb:'||encode(sha256(convert_to(jsonb_build_array(p_page,p_peer)::text,'UTF8')),'hex');
 ev:='fb:'||encode(sha256(convert_to(jsonb_build_array(p_page,p_event)::text,'UTF8')),'hex');
 insert into lead_routing.cursor(account) values(account_id) on conflict do nothing;
 perform from lead_routing.cursor where account=account_id for update;
 select c.peer_key,m.content,m.occurred_at into prior from event e join message m using(account,provider_event) join conversation c on c.id=e.conversation
  where e.account=account_id and e.provider_event=ev;
 if found then
   if (prior.peer_key,prior.content,prior.occurred_at) is distinct from (identity_key,p_content,p_at) then raise exception 'Conflicting Page event' using errcode='23505'; end if;
   return 'central';
 end if;
 -- The existing agency AI delivery ledger is authoritative for a historical Page peer.
 if exists(select from ai_private.delivery_jobs j where j.account_id=p_page and j.peer=p_peer and j.channel in ('facebook_1','facebook_2')) then return 'legacy'; end if;
 insert into marketplace_page_peer values(identity_key,p_page,p_peer) on conflict do nothing;
 if lower(btrim(inbound)) in ('stop','unsubscribe','বন্ধ','start','subscribe','আবার চালু') then
   insert into marketplace_consent values(account_id,identity_key,lower(btrim(inbound)) in ('stop','unsubscribe','বন্ধ'),p_at,ev)
   on conflict(account,peer_key) do update set opted_out=excluded.opted_out,occurred_at=excluded.occurred_at,event_id=excluded.event_id
    where marketplace_consent.occurred_at<excluded.occurred_at or (marketplace_consent.occurred_at=excluded.occurred_at and excluded.opted_out);
   insert into conversation(account,peer_key,kind,pending_reason,origin_event) values(account_id,identity_key,'clarification','customer_contact_preference',ev) returning id into target;
 elsif p_content->>'type'='text' and not p_content ? 'contextual' and regexp_count(inbound,'PL-INQUIRY ')=1 then
   slot:=regexp_match(inbound,'(?:^|\n)PL-INQUIRY ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9_-]{1,80}) ([a-z0-9_-]{1,80})$');
   if slot is not null then begin
     target:=marketplace_open('messenger',identity_key,ev,slot[1],slot[2],nullif(slot[3],'-'),nullif(slot[4],'-'));
   exception when invalid_parameter_value then target:=null; end; end if;
 elsif p_content->>'type'='text' and not p_content ? 'contextual' and inbound !~* 'PL-INQUIRY' then
   select count(*),min(c.id) into n,target from conversation c join marketplace_inquiry i on i.conversation=c.id
   where c.peer_key=identity_key and c.closed_at is null and i.channel='messenger' and c.kind='inquiry';
   if n<>1 or exists(select from conversation c where c.peer_key=identity_key and c.closed_at is null and c.kind='clarification' and c.pending_reason<>'customer_contact_preference') then target:=null; end if;
 end if;
 if target is null then target:=marketplace_open('messenger',identity_key,ev,null,null,null,null); end if;
 perform marketplace_save(target,ev,p_at,p_content);
 return 'central';
end $$;

-- Stage replies transactionally with their incoming message. Pause, opt-out, human
-- requests, prior staff intervention and a superseding customer event are checked again before transport.
create function lead_routing.marketplace_stage_triage() returns trigger language plpgsql set search_path=pg_catalog,lead_routing as $$
declare thread record; kind text; scripted text; human boolean; contact boolean;
begin
 if not exists(select from marketplace_agent_control where singleton and enabled) then return new; end if;
 select c.*,i.channel into thread from event e join conversation c on c.id=e.conversation join marketplace_inquiry i on i.conversation=c.id
 where e.account=new.account and e.provider_event=new.provider_event;
 if not found or (thread.channel='website' and new.provider_event not like 'web:%') or (thread.channel='messenger' and new.provider_event not like 'fb:%') then return new; end if;
 contact:=thread.channel='messenger' and new.content->>'type'='text' and new.content->>'text'='CONNECT WHATSAPP' and not new.content ? 'contextual';
 if thread.closed_at is not null or new.occurred_at<clock_timestamp()-interval '24 hours'
  or exists(select from marketplace_consent where account=thread.account and peer_key=thread.peer_key and opted_out)
  or (not contact and (exists(select from marketplace_staff_reply where conversation=thread.id)
  or exists(select from marketplace_triage where conversation=thread.id and disposition='handover'))) then return new; end if;
 human:=new.content->>'type'<>'text' or (new.content->>'text') ~* '(\m(human|operator|representative|agent|complaint|staff)\M|মানুষের (সঙ্গে|সাথে)|কর্মকর্তা|স্টাফ|প্রতিনিধি|অভিযোগ|এজেন্টের)';
 if contact then kind:='acknowledged'; scripted:='আপনার নির্দিষ্ট ইনকোয়ারির জন্য WhatsApp সংযোগের অনুরোধ পেয়েছি।';
 elsif human then kind:='handover'; scripted:='আপনার অনুরোধটি মানব সহায়তার জন্য রাখা হয়েছে।';
 elsif thread.kind='clarification' then kind:='clarification'; scripted:='PROBASH LINK-এ স্বাগতম। আপনি কোন দেশে কী ধরনের কাজ খুঁজছেন? কোনো নির্দিষ্ট এজেন্সি পছন্দ থাকলে তার নামও জানান।';
 elsif exists(select from marketplace_triage where conversation=thread.id) then return new;
 else kind:='acknowledged'; scripted:=case when thread.staff is null then 'আপনার ইনকোয়ারি পেয়েছি। দায়িত্বপ্রাপ্ত স্টাফ নির্ধারণের অপেক্ষায় আছে।' else 'আপনার ইনকোয়ারি দায়িত্বপ্রাপ্ত এজেন্সি ও স্টাফের কাছে পৌঁছেছে। এই কথোপকথনেই প্রশ্ন করতে পারেন।' end; end if;
 insert into marketplace_triage(conversation,provider_event,disposition,reply,state) values(thread.id,new.provider_event,kind,scripted,
  case when thread.channel='website' and kind<>'clarification' then 'published' else 'queued' end);
 return new;
end $$;
create trigger marketplace_stage_triage after insert on message for each row execute function lead_routing.marketplace_stage_triage();
create function public.app_marketplace_web_history(p_session text,p_receipt uuid) returns table(body text,created_at timestamptz,source text)
 language sql stable security definer set search_path=pg_catalog,lead_routing as $$
 with owned as (select i.conversation from marketplace_web_event w join marketplace_inquiry i using(conversation) where i.channel='website' and w.peer_key='web:'||p_session and w.request_id=p_receipt),
 history as (select r.body,r.created_at,'staff'::text as source from owned join marketplace_staff_reply r using(conversation)
 union all select t.reply,t.created_at,'assistant' from owned join marketplace_triage t using(conversation) where state in('published','queued','working'))
 select * from history order by created_at desc limit 50
$$;

create function lead_routing.marketplace_transport_target(p_id bigint) returns table(channel text,recipient text)
language sql stable set search_path=pg_catalog,lead_routing as $$
 select i.channel,case i.channel when 'messenger' then fb.psid else wa.recipient end
 from conversation c join marketplace_inquiry i on i.conversation=c.id
 left join marketplace_page_peer fb on i.channel='messenger' and fb.peer_key=c.peer_key
 left join peer_lane wa on i.channel='whatsapp' and (wa.account,wa.peer_key)=(c.account,c.peer_key) and wa.lane='central'
 where c.id=p_id and c.closed_at is null and exists(select from marketplace_write_control where singleton and enabled)
 and not exists(select from marketplace_consent where (account,peer_key)=(c.account,c.peer_key) and opted_out)
 and (public.app_marketplace_channel_settings()->>'send_enabled')::boolean
 and ((i.channel='messenger' and fb.psid is not null and exists(select from marketplace_page where page_id=fb.page_id and enabled and verified_at is not null and webhook_verified_at is not null))
   or (i.channel='whatsapp' and wa.recipient is not null and exists(select from ai_private.channels b where b.channel='whatsapp' and b.account_id=c.account and b.enabled and b.verified_at is not null and b.webhook_verified_at is not null)))
 and exists(select from event e join message m using(account,provider_event) where e.conversation=c.id and (public.app_marketplace_channel_settings()->>'send_enabled')::boolean
 and ((i.channel='messenger' and e.provider_event like 'fb:%') or (i.channel='whatsapp' and e.provider_event !~ '^(fb|web):')) and m.occurred_at between clock_timestamp()-interval '24 hours' and clock_timestamp() and m.content->>'type' not in('reaction','status'))
$$;
create function public.app_marketplace_agent_claim() returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare job marketplace_triage%rowtype; incoming text; tokens jsonb;
begin
 if not exists(select from marketplace_agent_control where singleton and enabled) or not exists(select from marketplace_write_control where singleton and enabled) then return null; end if;
 select t.* into job from marketplace_triage t join marketplace_inquiry i on i.conversation=t.conversation
 where (t.state='queued' or (t.state='working' and t.lease_until<clock_timestamp()))
 and (i.channel='website' or (public.app_marketplace_channel_settings()->>'send_enabled')::boolean)
 order by t.created_at for update of t skip locked limit 1;
 if not found then return null; end if;
 if (not exists(select from marketplace_inquiry where conversation=job.conversation and channel='website') and not exists(select from marketplace_transport_target(job.conversation)))
  or (exists(select from marketplace_staff_reply where conversation=job.conversation) and not exists(select from message where provider_event=job.provider_event and content->>'text'='CONNECT WHATSAPP'))
  or exists(select from marketplace_triage where conversation=job.conversation and created_at>job.created_at)
 then update marketplace_triage set state='suppressed' where id=job.id; return jsonb_build_object('suppressed',true); end if;
 update marketplace_triage set state='working',lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '2 minutes' where id=job.id returning * into job;
 select m.content->>'text' into incoming from message m join event e using(account,provider_event) where m.provider_event=job.provider_event and e.conversation=job.conversation;
 select coalesce(jsonb_agg(item),'[]'::jsonb) into tokens from (select distinct jsonb_build_object('service',s.id,'country',s.country,'work',s.work,'bn',s.title_bn,'en',s.title_en,'agency',s.agency,'name',p.display_name) item from public_offers s join marketplace_profile p on p.agency=s.agency order by 1 limit 100) offers;
 return jsonb_build_object('id',job.id,'lease',job.lease,'disposition',job.disposition,'text',case when job.disposition='clarification' then incoming end,'offers',tokens);
end $$;
create function public.app_marketplace_agent_begin(p_id uuid,p_lease uuid,p_choice text,p_service text,p_agency text) returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare job marketplace_triage%rowtype; destination record; offer record; msg text; decision text; is_web boolean; connect_request boolean; ticket text;
begin
 select * into job from marketplace_triage where id=p_id and state='working' and lease=p_lease and lease_until>clock_timestamp() for update;
 if not found then return null; end if;
 select exists(select from marketplace_inquiry where conversation=job.conversation and channel='website') into is_web;
 select exists(select from message m join event e using(account,provider_event) join marketplace_inquiry i on i.conversation=e.conversation where e.conversation=job.conversation and m.provider_event=job.provider_event
  and i.channel='messenger' and m.content->>'text'='CONNECT WHATSAPP' and m.content->>'type'='text' and not m.content ? 'contextual') into connect_request;
 select * into destination from marketplace_transport_target(job.conversation);
 if (not found and not is_web) or not exists(select from marketplace_agent_control where singleton and enabled)
   or not exists(select from marketplace_write_control where singleton and enabled) or (not connect_request and exists(select from marketplace_staff_reply where conversation=job.conversation))
   or exists(select from marketplace_triage where conversation=job.conversation and created_at>job.created_at) then
   update marketplace_triage set state='suppressed' where id=job.id; return null; end if;
 msg:=job.reply;decision:=job.disposition;
 if job.disposition='clarification' then
   if p_choice='handover' then decision:='handover';msg:='আপনার অনুরোধটি মানব সহায়তার জন্য রাখা হয়েছে।';
   elsif p_choice='service' then
    select s.* into offer from public_offers s where s.id=p_service and (p_agency is null or s.agency=p_agency) limit 1;
    if found and is_web then msg:='আপনি কি এই কাজটি বোঝাতে চেয়েছেন? '||offer.title_bn||' ('||offer.country||')। ওয়েবসাইটের ফর্মে দেশ ও কাজ নির্বাচন করে নিশ্চিত করুন।';
    elsif found then msg:='আপনি কি এই কাজটি বোঝাতে চেয়েছেন? '||offer.title_bn||' ('||offer.country||')। সম্মত হলে নিচের লাইনটি পাঠান।'||chr(10)||'PL-INQUIRY '||offer.country||' '||offer.work||' '||offer.id||' '||coalesce(p_agency,'-'); end if;
   end if;
 end if;
 update marketplace_triage set reply=msg,disposition=decision,state=case when is_web then 'published' else 'sending' end,lease_until=null where id=job.id;
 if is_web then return null; end if;
 perform marketplace_transport_reserve(job.id,destination.channel,destination.recipient);
 if connect_request then
   if exists(select from conversation c where c.id=job.conversation and c.kind='inquiry' and c.closed_at is null
     and not exists(select from conversation other where (other.account,other.peer_key)=(c.account,c.peer_key) and other.id<>c.id and other.closed_at is null and other.pending_reason is distinct from 'customer_contact_preference')) then
     begin ticket:=marketplace_issue_contact_token(job.conversation);
     exception when object_not_in_prerequisite_state or sqlstate 'PT429' then ticket:=null; end;
   end if;
   msg:=case when ticket ~ '^[0-9a-f]{64}$' then 'এই ইনকোয়ারির জন্য PROBASH LINK-এর অফিসিয়াল WhatsApp চ্যাটে কোডটি পাঠাতে নিচের লিংক খুলুন। কোডটি অন্য কাউকে দেবেন না।'||chr(10)||'https://wa.me/8801321586501?text=PL-CONNECT%20'||ticket
     else 'কোন ইনকোয়ারিটি WhatsApp-এ চালাতে চান তা আগে নিশ্চিত করুন।' end;
 end if;
 return jsonb_build_object('channel',destination.channel,'recipient',destination.recipient,'text',msg);
end $$;
create function public.app_marketplace_agent_finish(p_id uuid,p_lease uuid,p_provider text) returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
 if not exists(select from marketplace_triage where id=p_id and lease=p_lease and state='sending' for update) then return false; end if;
 p_provider:=marketplace_transport_finish(p_id,p_provider);
 update marketplace_triage set state=case when length(p_provider) between 1 and 500 then 'accepted' else 'review' end,
 provider_id=case when length(p_provider) between 1 and 500 then p_provider end where id=p_id and state='sending' and lease=p_lease;
 return found;
end $$;
create or replace function public.app_marketplace_reply_identity(p_id bigint) returns jsonb language sql stable security definer set search_path=pg_catalog,lead_routing as $$
 select jsonb_build_object('subject',auth.uid(),'agency',r.agency,'version',r.version::bigint,'staff',r.staff,'channel',i.channel)
 from conversation c cross join lateral public.app_marketplace_staff_scope(c.agency,c.id,null) r left join marketplace_inquiry i on i.conversation=c.id where c.id=p_id
$$;
create function public.app_marketplace_page_reply_begin(p_key uuid,p_id bigint,p_subject uuid,p_version bigint,p_agency text) returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare recipient_id text; response_text text; prior text;
begin
 select dst.recipient,r.body into recipient_id,response_text from conversation c join marketplace_staff_reply r on r.conversation=c.id cross join lateral marketplace_transport_target(c.id) dst
 where r.request_id=p_key and (r.conversation,r.agency,r.subject,r.version)=(p_id,p_agency,p_subject,p_version) and (c.agency,c.staff,c.version)=(r.agency,r.staff,r.version) and dst.channel='messenger'
 and exists(select from lead_routing.owner_scope(p_id,p_subject) s where (s.agency_id,s.owner_version)=(p_agency,p_version))
 and not exists(select from conversation h where h.account=c.account and h.peer_key=c.peer_key and h.closed_at is null and h.kind='clarification' and h.pending_reason<>'customer_contact_preference');
 if not found then return null; end if;
 insert into marketplace_page_send(request_id,state) values(p_key,'sending') on conflict do nothing;
 if not found then select state into prior from marketplace_page_send where request_id=p_key; return jsonb_build_object('state',case when prior='accepted' then 'accepted' else 'review' end); end if;
 perform marketplace_transport_reserve(p_key,'messenger',recipient_id);
 return jsonb_build_object('state','ready','recipient',recipient_id,'text',response_text);
end $$;
create function public.app_marketplace_page_reply_finish(p_key uuid,p_provider text) returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
 if not exists(select from marketplace_page_send where request_id=p_key and state='sending' for update) then return false;end if;
 p_provider:=marketplace_transport_finish(p_key,p_provider);
 update marketplace_page_send set state=case when length(p_provider) between 1 and 500 then 'accepted' else 'review' end,provider_id=case when length(p_provider) between 1 and 500 then p_provider end where request_id=p_key and state='sending';
 return found;
end $$;
revoke all on function lead_routing.marketplace_stage_triage(),lead_routing.marketplace_transport_target(bigint) from public,anon,authenticated,service_role;
revoke all on function public.app_marketplace_channel_settings(),public.app_marketplace_page_verify(text),public.app_marketplace_messenger(text,text,text,timestamptz,jsonb),public.app_marketplace_web_history(text,uuid),
 public.app_marketplace_agent_claim(),public.app_marketplace_agent_begin(uuid,uuid,text,text,text),public.app_marketplace_agent_finish(uuid,uuid,text),
 public.app_marketplace_page_reply_begin(uuid,bigint,uuid,bigint,text),public.app_marketplace_page_reply_finish(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_channel_settings(),public.app_marketplace_page_verify(text),public.app_marketplace_messenger(text,text,text,timestamptz,jsonb),public.app_marketplace_web_history(text,uuid),
 public.app_marketplace_agent_claim(),public.app_marketplace_agent_begin(uuid,uuid,text,text,text),public.app_marketplace_agent_finish(uuid,uuid,text),
 public.app_marketplace_page_reply_begin(uuid,bigint,uuid,bigint,text),public.app_marketplace_page_reply_finish(uuid,text) to service_role;
commit;
