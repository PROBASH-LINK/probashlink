-- Central only. Processing a signed event and recording its result share one transaction.
begin;
set local search_path=pg_catalog,lead_routing;


-- Store only the existing one-time challenge digest during a retry. The source
-- receipt, lane, expiry, consent and signed WhatsApp ownership checks still apply.
create function lead_routing.marketplace_connect_digest(p_account text,p_event text,p_recipient text,p_at timestamptz,p_digest text)
returns text language plpgsql set search_path=pg_catalog,lead_routing as $$
declare peer text; proof bytea; original marketplace_contact_event%rowtype; challenge marketplace_contact_token%rowtype;
  c conversation%rowtype; lane_name text; linked bigint;
begin
  perform lead_routing.require_marketplace_writes();
  if p_account is distinct from '1316430438228100' or p_recipient is null or p_recipient !~ '^[0-9]{5,30}$'
    or coalesce(length(p_event),0) not between 1 and 500 or p_event ~ '^(web|fb):' or p_at is null
    or p_at>clock_timestamp()+interval '5 minutes' or p_digest is null or p_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid WhatsApp envelope' using errcode='22023'; end if;
  peer:=encode(sha256(convert_to(p_recipient,'UTF8')),'hex');
  proof:=decode(p_digest,'hex');
  insert into lead_routing.cursor(account) values(p_account) on conflict do nothing;
  perform from lead_routing.cursor where account=p_account for update;
  select * into original from marketplace_contact_event where (account,event_id)=(p_account,p_event);
  if found then
    if (original.wa_peer,original.token_digest,original.occurred_at) is distinct from (peer,proof,p_at) then
      raise exception 'Conflicting provider event' using errcode='23505'; end if;
    return original.result;
  end if;
  if exists(select from ingress_identity where (account,provider_event)=(p_account,p_event))
    or exists(select from event where (account,provider_event)=(p_account,p_event)) then
    raise exception 'Conflicting provider event' using errcode='23505'; end if;
  select new_peer_lane into strict lane_name from ingress_control where account=p_account for share;
  select coalesce((select lane from peer_lane where (account,peer_key,recipient)=(p_account,peer,p_recipient)),lane_name) into lane_name;
  if lane_name='central'  and exists(select from ai_private.channels where channel='whatsapp'
    and account_id=p_account and enabled and verified_at is not null and webhook_verified_at is not null) then
    select * into challenge from marketplace_contact_token where digest=proof and not retired and expires_at>=clock_timestamp()
      and p_at between issued_at-interval '2 minutes' and expires_at for update;
    if found then
      select * into c from conversation where id=challenge.conversation and account=p_account and closed_at is null for update;
      if found and not exists(select from marketplace_consent x where x.account=p_account and x.peer_key in(c.peer_key,peer) and x.opted_out)
        and not exists(select from marketplace_contact_link l join conversation already on already.id=l.conversation
          where already.account=c.account and already.peer_key=c.peer_key and l.wa_peer<>peer)
        and not exists(select from marketplace_contact_link l where l.conversation=c.id)
      then
        insert into peer_lane(account,peer_key,recipient,lane) values(p_account,peer,p_recipient,'central') on conflict do nothing;
        if exists(select from peer_lane where (account,peer_key,recipient,lane)=(p_account,peer,p_recipient,'central')) then
          insert into ingress_identity values(p_account,p_event,peer);
          insert into marketplace_contact_link(conversation,account,wa_peer,last_inbound) values(c.id,p_account,peer,p_at);
          update marketplace_contact_token set retired=true where digest=proof;
          insert into marketplace_customer_identity(account,peer_key) values(p_account,peer) on conflict do nothing;
          insert into audit(conversation,version,agency,staff,decision,actor) values(c.id,c.version,c.agency,c.staff,
            'whatsapp_contact_verified','whatsapp_customer');
          linked:=c.id;
        end if;
      end if;
    end if;
  end if;
  insert into marketplace_contact_event values(p_account,p_event,peer,proof,p_at,lane_name,linked);
  return lane_name;
end $$;

create function lead_routing.marketplace_dispatch_wa_digest(p_account text,p_event text,p_recipient text,p_at timestamptz,p_content jsonb,p_proof text default null)
returns text language plpgsql set search_path=pg_catalog,lead_routing as $$
declare requested text; existing text; history text; peer text; choice text; saved boolean; held jsonb; original_peer text;
begin
 if p_account is distinct from '1316430438228100' or p_recipient is null or p_recipient !~ '^[0-9]{5,30}$' or coalesce(length(p_event),0) not between 1 and 500
   or p_at is null or jsonb_typeof(p_content) is distinct from 'object' or (p_proof is not null and p_proof !~ '^[a-f0-9]{64}$') then raise exception 'Invalid bound ingress' using errcode='22023';end if;
 select new_peer_lane into strict requested from ingress_control where account=p_account for share;
 peer:=encode(sha256(convert_to(p_recipient,'UTF8')),'hex');
 -- Concurrent deliveries for one peer must choose the same lane before either legacy or central processing begins.
 perform pg_advisory_xact_lock(hashtextextended(p_account||':'||peer,1));
 select envelope into held from marketplace_identity_hold where (business,account,provider_event,kind)=('1388377416316756',p_account,p_event,'message');
 if found then
  if held->>'reason'='historical_identity_review' and held is distinct from jsonb_build_object('reason','historical_identity_review','peer_key',peer,'at',p_at,'content',p_content) then
   raise exception 'Held provider identity changed' using errcode='23505'; end if;
  return 'central';
 end if;
 select lane into existing from peer_lane where (account,peer_key,recipient)=(p_account,peer,p_recipient);
 if existing is null and requested='central' then
   history:=marketplace_historical_wa(p_account,p_recipient);
   if history='review' then
    saved:=public.app_marketplace_identity_hold('1388377416316756',p_account,p_event,'message',jsonb_build_object('reason','historical_identity_review','peer_key',peer,'at',p_at,'content',p_content));
    if saved is not true then raise exception 'Review queue unavailable'; end if;return 'central';
   end if;
 end if;
 choice:=coalesce(existing,case when history='legacy' then 'legacy' else requested end);
 insert into peer_lane values(p_account,peer,p_recipient,choice) on conflict do nothing;
 select lane into strict choice from peer_lane where (account,peer_key,recipient)=(p_account,peer,p_recipient);
 -- A one-time proof never falls back into a legacy chat transcript.
 if p_proof is not null then perform lead_routing.marketplace_connect_digest(p_account,p_event,p_recipient,p_at,p_proof);return 'central'; end if;
 if choice='legacy' then
  if exists(select from marketplace_contact_event where account=p_account and event_id=p_event) then raise exception 'Conflicting contact event' using errcode='23505';end if;
  insert into ingress_identity values(p_account,p_event,peer) on conflict do nothing;
  select peer_key into strict original_peer from ingress_identity where account=p_account and provider_event=p_event;
  if original_peer<>peer then raise exception 'Conflicting provider identity' using errcode='23505';end if;
  return 'legacy';
 end if;
 return public.app_marketplace_whatsapp(p_account,p_event,p_recipient,p_at,p_content);
end $$;

create or replace function public.app_marketplace_connect_whatsapp(p_account text,p_event text,p_recipient text,p_at timestamptz,p_token text)
returns text language plpgsql security definer set search_path='' as $$
begin
 if coalesce(length(p_token),0)>64 then raise exception 'Invalid contact request' using errcode='22023'; end if;
 return lead_routing.marketplace_connect_digest(p_account,p_event,p_recipient,p_at,
   encode(sha256(convert_to(case when p_token ~ '^[a-f0-9]{64}$' then p_token else '' end,'UTF8')),'hex'));
end $$;

create or replace function public.app_marketplace_wa_dispatch(p_account text,p_event text,p_recipient text,p_at timestamptz,p_content jsonb,p_proof text default null)
returns text language plpgsql security definer set search_path='' as $$
begin
 if p_proof is not null and p_proof !~ '^(|[a-f0-9]{64})$' then raise exception 'Invalid contact proof' using errcode='22023'; end if;
 return lead_routing.marketplace_dispatch_wa_digest(p_account,p_event,p_recipient,p_at,p_content,
   case when p_proof is not null then encode(sha256(convert_to(p_proof,'UTF8')),'hex') end);
end $$;

create table if not exists lead_routing.marketplace_signed_event (
 event_key bytea primary key, fingerprint bytea not null,
 channel text not null check(channel in ('messenger','whatsapp')),
 kind text not null check(kind in ('message','receipt','identity_hold')),
 args jsonb, result text, attempts integer not null default 0, total_attempts integer not null default 0,
 received_at timestamptz not null default clock_timestamp(), next_at timestamptz default clock_timestamp(),
 failed_at timestamptz, conflict_at timestamptz, diagnostic text,
 check ((result is null)=(args is not null)),
 check ((next_at is not null)=(result is null and failed_at is null))
);
create index if not exists marketplace_signed_event_due on marketplace_signed_event(next_at,event_key) where next_at is not null;
create index if not exists marketplace_signed_event_failed on marketplace_signed_event(failed_at desc) where failed_at is not null;
alter table marketplace_signed_event enable row level security;
revoke all on marketplace_signed_event from public,anon,authenticated,service_role;

-- Only a signed, peer/receipt-bound failure may contribute a provider error code.
alter table marketplace_transport_attempt add column provider_error_code text;
alter table send_attempt add column provider_error_code text;
alter table marketplace_pending_receipt add column provider_error_code text;

create function lead_routing.marketplace_apply_signed_event(p_channel text,p_kind text,a jsonb)
returns text language plpgsql set search_path=pg_catalog,lead_routing as $$
declare
 lane text; saved jsonb; incoming jsonb; at_time timestamptz;
 peer text; provider_mid text; request_key uuid; received_status text; matched boolean; known boolean; code text;
begin
 if p_channel='messenger' and not exists(select from marketplace_page where page_id='1444015505466912'
     and enabled and verified_at is not null and webhook_verified_at is not null) then
   raise exception 'Official Page unavailable' using errcode='55000';
 end if;
 if p_channel='whatsapp' and not exists(select from ai_private.channels where channel='whatsapp'
     and account_id='1316430438228100' and enabled and verified_at is not null and webhook_verified_at is not null) then
   raise exception 'Central number unavailable' using errcode='55000';
 end if;
 if p_kind='identity_hold' then
   if public.app_marketplace_identity_hold('1388377416316756','1316430438228100',a->>'p_event',a->>'p_kind',a->'p_payload') is not true then
     raise exception 'Identity hold unavailable' using errcode='55000';
   end if;
   return 'central';
 end if;
 at_time:=(a->>'p_at')::timestamptz;
 if p_kind='receipt' then
   peer:=a->>'p_peer'; provider_mid:=a->>'p_provider'; request_key:=(a->>'p_key')::uuid; received_status:=a->>'p_status';
   code:=case when received_status='failed' and a->>'error_code' ~ '^META_ERROR_[0-9]{1,10}$' then a->>'error_code' end;
   matched:=public.app_marketplace_transport_receipt(p_channel,a->>'p_account',peer,request_key,provider_mid,received_status,at_time);
   if p_channel='whatsapp' and not matched then
     known:=public.app_routing_reply_receipt(a->>'p_account',peer,provider_mid,request_key,received_status,at_time);
   end if;
   if code is not null then
     -- The receipt RPCs above already matched account, peer, provider and optional callback nonce.
     if matched then
       update marketplace_transport_attempt set provider_error_code=code where channel=p_channel and provider_id=provider_mid
        and delivery='failed' and peer_hash=sha256(convert_to(peer,'UTF8'));
     elsif known then
       update send_attempt set provider_error_code=code where provider_id=provider_mid and delivery='failed';
     end if;
     update marketplace_pending_receipt p set provider_error_code=code where
       (p.channel,p.peer_hash,p.provider,p.status)=(p_channel,sha256(convert_to(peer,'UTF8')),provider_mid,'failed');
   end if;
   if p_channel='whatsapp' and not matched and not known then
     incoming:=jsonb_strip_nulls(jsonb_build_object('channel','whatsapp','account_id',a->>'p_account','provider_id',provider_mid,
       'peer',peer,'status',received_status,'event_time',a->>'p_at','job_id',request_key,'error_code',code));
     saved:=public.ai_whatsapp_reaction('receipt',incoming);
     if coalesce((saved->>'handled')::boolean,false)=false then perform public.ai_channel_delivery('receipt',incoming); end if;
   end if;
   return 'central';
 end if;
 if p_channel='messenger' then
   lane:=public.app_marketplace_receive_page(a->>'p_page',a->>'p_peer',a->>'p_event',at_time,a->'p_content');
 else
   lane:=marketplace_dispatch_wa_digest(a->>'p_account',a->>'p_event',a->>'p_recipient',at_time,a->'p_content',a->>'proof_digest');
 end if;
 if lane='central' then return lane; end if;
 if lane is distinct from 'legacy' or p_channel<>'whatsapp' or a ? 'proof_digest' then
   raise exception 'Ingress unresolved' using errcode='55000';
 end if;
 -- Keep the historical CRM lane and its native operation/AI queues. Save the
 -- legacy result atomically as well, including when a retry first determines the lane.
 incoming:=jsonb_build_object('account_id',a->>'p_account','event_id',a->>'p_event','peer',a->>'p_recipient','event_time',a->>'p_at');
 if a->'p_content'->>'type'='reaction' then
   perform public.ai_whatsapp_reaction('ingest',incoming||jsonb_build_object('emoji',a->>'reaction_emoji','target_wamid',a->'p_content'->'routing'->>'replyTo'));
 else
   incoming:=incoming||jsonb_strip_nulls(jsonb_build_object('channel','whatsapp','text',a->'p_content'->>'text','name',coalesce(a->>'legacy_name',''),
     'message_type',a->'p_content'->>'type','media',a->'p_content'->'media','routing',a->'p_content'->'routing'));
   saved:=public.ai_channel_delivery('ingest',incoming);
   if saved->>'id' is not null and at_time>clock_timestamp()-interval '24 hours' then
     perform public.app_operations_inbound((saved->>'id')::uuid);
   end if;
 end if;
 return 'legacy_saved';
end $$;

-- Take a shared lock against a concurrent pause or re-enrollment. A provider
-- retry from before this enrollment cannot become a new CRM inquiry later.
create function lead_routing.marketplace_page_event_current(p_event_at timestamptz,p_received_at timestamptz)
returns boolean language sql set search_path=pg_catalog,lead_routing as $$
 select exists(select from marketplace_page p
   where p.singleton and p.page_id='1444015505466912' and p.enabled
     and p.verified_at is not null and p.webhook_verified_at is not null and p.enrolled_at is not null
     and p_event_at >= p.enrolled_at and p_received_at >= p.enrolled_at for share of p)
$$;
revoke all on function lead_routing.marketplace_page_event_current(timestamptz,timestamptz)
 from public,anon,authenticated,service_role;

-- Row locks and the exception subtransaction make a partial Lead, alert or queued
-- reply impossible when the downstream operation fails. Never issue a Graph call here.
create function lead_routing.marketplace_process_signed_event(p_key bytea)
returns text language plpgsql set search_path=pg_catalog,lead_routing as $$
declare item marketplace_signed_event%rowtype; outcome text; code text; current_time_at timestamptz:=clock_timestamp();
begin
 select * into strict item from marketplace_signed_event where event_key=p_key for update;
 if item.result is not null then return item.result; end if;
 if item.failed_at is not null then return 'review'; end if;
 -- Scoped WhatsApp capture predates multi-channel intake. Its compact envelope
 -- has no legacy_name, reaction or proof key; retain its stale-context guard.
 if item.channel='whatsapp' and item.kind='message' and not (item.args ?| array['legacy_name','reaction_emoji','proof_digest'])
     and to_regprocedure('lead_routing.wa_message_replay_allowed(jsonb)') is not null then
   if not lead_routing.wa_message_replay_allowed(item.args) then
     update marketplace_signed_event set failed_at=current_time_at,next_at=null,diagnostic='WA_CONTEXT_CHANGED' where event_key=p_key;
     return 'review';
   end if;
 end if;
 if item.channel='messenger' and not marketplace_page_event_current((item.args->>'p_at')::timestamptz,item.received_at) then
   update marketplace_signed_event set failed_at=current_time_at,next_at=null,diagnostic='PAGE_ENROLLMENT_CHANGED' where event_key=p_key;
   return 'review';
 end if;
 if item.next_at>current_time_at then return 'pending'; end if;
 begin
   outcome:=marketplace_apply_signed_event(item.channel,item.kind,item.args);
 exception when others then
   get stacked diagnostics code=returned_sqlstate;
 end;
 if outcome is not null then
   update marketplace_signed_event set result=outcome,args=null,next_at=null,diagnostic=null,
     attempts=attempts+1,total_attempts=total_attempts+1 where event_key=p_key;
   return outcome;
 end if;
 update marketplace_signed_event set attempts=attempts+1,total_attempts=total_attempts+1,diagnostic='DB_'||coalesce(code,'P0001'),
    failed_at=case when attempts>=4 then current_time_at end,
    next_at=case attempts when 0 then current_time_at+interval '1 minute' when 1 then current_time_at+interval '5 minutes'
      when 2 then current_time_at+interval '15 minutes' when 3 then current_time_at+interval '1 hour' end where event_key=p_key;
 return case when item.attempts>=4 then 'review' else 'pending' end;
end $$;

create function public.app_marketplace_accept_signed_event(p_channel text,p_kind text,p_args jsonb)
returns text language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare account text; identity jsonb; key_id bytea; signature bytea; prior marketplace_signed_event%rowtype; outcome text; internal_peer text;
begin
 if p_channel is null or p_kind is null or p_channel not in('messenger','whatsapp') or p_kind not in('message','receipt','identity_hold')
   or jsonb_typeof(p_args) is distinct from 'object' or octet_length(p_args::text)>262144 then
    raise exception 'Invalid signed event' using errcode='22023';
 end if;
 account:=case when p_channel='messenger' and p_kind='message' then p_args->>'p_page' else p_args->>'p_account' end;
 if (p_channel='messenger' and (account is distinct from '1444015505466912' or p_kind='identity_hold'))
   or (p_channel='whatsapp' and account is distinct from '1316430438228100')
   or (p_kind='identity_hold' and p_args->>'p_business' is distinct from '1388377416316756')
   or (p_kind<>'receipt' and coalesce(length(p_args->>'p_event'),0) not between 1 and 700)
   or p_args ? 'p_proof' or (p_args ? 'proof_digest' and coalesce(p_args->>'proof_digest','') !~ '^[a-f0-9]{64}$') then
   raise exception 'Invalid signed account or event' using errcode='22023';
 end if;
 -- Keep setup-only deliveries outside the durable CRM ledger, including a
 -- fresh redelivery whose original provider timestamp predates activation.
 if p_channel='messenger' and not marketplace_page_event_current((p_args->>'p_at')::timestamptz,clock_timestamp()) then
   return 'review';
 end if;
 identity:=case p_kind when 'receipt' then jsonb_build_array(p_args->>'p_peer',p_args->>'p_provider',p_args->>'p_status',
     extract(epoch from (p_args->>'p_at')::timestamptz),p_args->>'p_key',p_args->>'error_code')
   when 'identity_hold' then jsonb_build_array(p_args->>'p_kind',p_args->>'p_event')
   else to_jsonb(p_args->>'p_event') end;
 key_id:=sha256(convert_to(jsonb_build_array(p_channel,account,p_kind,identity)::text,'UTF8'));
 signature:=sha256(convert_to((p_args-'legacy_name')::text,'UTF8'));
 insert into marketplace_signed_event(event_key,fingerprint,channel,kind,args)
   values(key_id,signature,p_channel,p_kind,p_args) on conflict do nothing;
 select * into strict prior from marketplace_signed_event where event_key=key_id for update;
 if prior.fingerprint<>signature then
   update marketplace_signed_event set conflict_at=coalesce(conflict_at,clock_timestamp()),
     failed_at=case when result is null then coalesce(failed_at,clock_timestamp()) else failed_at end,
     next_at=null where event_key=key_id;
   return 'review';
 end if;
 outcome:=marketplace_process_signed_event(key_id);
 if p_kind='message' and outcome in('pending','review') and p_args->'p_content'->>'type'='text'
     and phase5_contact_command(p_args->'p_content'->>'text') is true then
   internal_peer:=case p_channel when 'messenger' then 'fb:'||encode(sha256(convert_to(
     jsonb_build_array(account,p_args->>'p_peer')::text,'UTF8')),'hex')
     else encode(sha256(convert_to(p_args->>'p_recipient','UTF8')),'hex') end;
   -- No cursor or further work after this lock: the failed attempt already
   -- released its subtransaction's locks. An authorizing worker sees this STOP
   -- after this transaction commits, even when its preference write was paused.
   perform pg_advisory_xact_lock(phase5_contact_lock_key('1316430438228100',internal_peer));
 end if;
 return outcome;
end $$;

create function lead_routing.marketplace_process_due_events() returns integer
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare work record; processed integer:=0;
begin
 for work in select event_key from marketplace_signed_event where next_at<=clock_timestamp()
   order by next_at,event_key limit 32 for update skip locked loop
   perform marketplace_process_signed_event(work.event_key);
   processed:=processed+1;
 end loop;
 return processed;
end $$;

revoke all on function marketplace_connect_digest(text,text,text,timestamptz,text),
 marketplace_dispatch_wa_digest(text,text,text,timestamptz,jsonb,text),marketplace_apply_signed_event(text,text,jsonb),
 marketplace_process_signed_event(bytea),public.app_marketplace_accept_signed_event(text,text,jsonb),
 marketplace_process_due_events() from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_accept_signed_event(text,text,jsonb) to service_role;

-- Transfer the existing scoped timer only after the shared worker exists.
-- This keeps accepted work moving during a staggered Edge release.
do $upgrade$
begin
 if to_regclass('cron.job') is not null then
   if exists(select from cron.job where jobname='probashlink-wa-ingress-recovery' and active and username=current_user
      and database=current_database() and schedule='* * * * *' and command='select lead_routing.process_due_wa_messages()') then
     perform cron.schedule('probashlink-wa-ingress-recovery','* * * * *','select lead_routing.marketplace_process_due_events()');
   end if;
 end if;
end $upgrade$;
commit;
