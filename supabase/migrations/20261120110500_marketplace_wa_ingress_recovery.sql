-- Central only. Keep native routing; retain a signed ordinary message only after a transient Central write failure.
begin;
set local search_path=pg_catalog,lead_routing;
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

-- The native dispatcher reaches this branch only after binding the peer to the
-- Central lane. Consent, proof, reactions and reserved cross-channel IDs keep
-- their original synchronous acknowledgment/error semantics.
create or replace function lead_routing.apply_or_hold_wa_message(
 p_account text,p_event text,p_recipient text,p_at timestamptz,p_content jsonb)
returns text language plpgsql set search_path=pg_catalog,lead_routing as $$
declare
 words text:=btrim(regexp_replace(lower(p_content->>'text'),'[[:space:]।.!?]+',' ','g'));
 a jsonb; key_id bytea; signature bytea; stored bytea; code text;
begin
 if p_account is distinct from '1316430438228100' or p_event ~ '^(web|fb):'
    or p_content->>'type' in ('contact_request','reaction') or p_content->>'text' ~* 'PL-CONNECT'
    or words in ('stop','unsubscribe','বন্ধ','বন্ধ করুন','মেসেজ বন্ধ করুন','মেসেজ দেবেন না','মেসেজ দিবেন না',
      'আমাকে মেসেজ দেবেন না','আমাকে মেসেজ দিবেন না','please stop','stop messaging me','please stop messaging me',
      'stop sending me messages','please stop sending me messages','do not message me','do not contact me',
      'please do not contact me','please unsubscribe me','start','subscribe','আবার চালু','আবার চালু করুন',
      'stop sending messages','please stop sending messages','যোগাযোগ বন্ধ করুন','আমাকে আর মেসেজ পাঠাবেন না',
      'আর মেসেজ পাঠাবেন না','আর বার্তা পাঠাবেন না') then
   return public.app_marketplace_whatsapp(p_account,p_event,p_recipient,p_at,p_content);
 end if;
 a:=jsonb_build_object('p_account',p_account,'p_event',p_event,'p_recipient',p_recipient,
   'p_at',to_char(p_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'p_content',p_content);
 key_id:=sha256(convert_to(jsonb_build_array('whatsapp',p_account,'message',p_event)::text,'UTF8'));
 signature:=sha256(convert_to(a::text,'UTF8'));
 select fingerprint into stored from marketplace_signed_event where event_key=key_id;
 if not found then
   begin
     return public.app_marketplace_whatsapp(p_account,p_event,p_recipient,p_at,p_content);
   exception when serialization_failure or deadlock_detected or lock_not_available or raise_exception
     or insufficient_resources or object_not_in_prerequisite_state then
     get stacked diagnostics code=returned_sqlstate;
   end;
   -- A paused or unverified channel must still fail closed to the provider.
   perform require_marketplace_writes();
   if coalesce(length(p_content->>'text'),0) not between 1 and 4000 or octet_length(p_content::text)>16384
      or p_at<>date_trunc('milliseconds',p_at) or p_at>clock_timestamp()+interval '5 minutes'
      or not exists(select from ai_private.channels where channel='whatsapp' and account_id=p_account and enabled
        and verified_at is not null and webhook_verified_at is not null for share) then
     raise exception 'Central ingress unavailable' using errcode='55000';
   end if;
   insert into marketplace_signed_event(event_key,fingerprint,channel,kind,args,attempts,total_attempts,next_at,diagnostic)
   values(key_id,signature,'whatsapp','message',a,1,1,clock_timestamp()+interval '1 minute','DB_'||code)
   on conflict do nothing;
   select fingerprint into strict stored from marketplace_signed_event where event_key=key_id;
 end if;
 if stored<>signature then
   -- Retain the original, quarantine a conflicting identifier, and never route the replacement.
   update marketplace_signed_event set conflict_at=coalesce(conflict_at,clock_timestamp()),
     failed_at=case when result is null then coalesce(failed_at,clock_timestamp()) else failed_at end,next_at=null
     where event_key=key_id;
 end if;
 return 'central';
end $$;

create or replace function lead_routing.wa_message_replay_allowed(a jsonb)
returns boolean language sql set search_path=pg_catalog,lead_routing as $$
 select a->>'p_account'='1316430438228100' and (a->>'p_at')::timestamptz>clock_timestamp()-interval '24 hours'
   and exists(select from peer_lane l where l.account=a->>'p_account' and l.recipient=a->>'p_recipient' and l.lane='central' for share)
   and not exists(select from message m join ingress_identity i using(account,provider_event)
     where m.account=a->>'p_account' and i.peer_key=encode(sha256(convert_to(a->>'p_recipient','UTF8')),'hex')
     and m.occurred_at>=(a->>'p_at')::timestamptz and m.provider_event<>a->>'p_event')
$$;

create or replace function lead_routing.process_due_wa_messages() returns integer
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare item marketplace_signed_event%rowtype; a jsonb; outcome text; code text; handled integer:=0;
begin
 if not exists(select from marketplace_write_control where singleton and enabled for share)
    or not exists(select from ai_private.channels where channel='whatsapp' and account_id='1316430438228100'
      and enabled and verified_at is not null and webhook_verified_at is not null for share) then return 0; end if;
 for item in select * from marketplace_signed_event where channel='whatsapp' and kind='message'
     and next_at<=clock_timestamp() and conflict_at is null and args->>'p_account'='1316430438228100'
     order by next_at,event_key limit 32 for update skip locked loop
   a:=item.args; outcome:=null; code:=null;
   -- Avoid reversing the native dispatcher's peer-then-cursor order.
   if not pg_try_advisory_xact_lock(hashtextextended((a->>'p_account')||':'||
       encode(sha256(convert_to(a->>'p_recipient','UTF8')),'hex'),1)) then continue; end if;
   if not wa_message_replay_allowed(a) then
     update marketplace_signed_event set next_at=null,failed_at=clock_timestamp(),diagnostic='WA_CONTEXT_CHANGED'
       where event_key=item.event_key;
   else
     begin
       outcome:=public.app_marketplace_whatsapp(a->>'p_account',a->>'p_event',a->>'p_recipient',(a->>'p_at')::timestamptz,a->'p_content');
       if outcome is distinct from 'central' then raise exception 'Unresolved WhatsApp lane' using errcode='55000'; end if;
     exception when others then
       get stacked diagnostics code=returned_sqlstate; outcome:=null;
     end;
     if outcome='central' then
       update marketplace_signed_event set result='central',args=null,next_at=null,diagnostic=null,
         attempts=attempts+1,total_attempts=total_attempts+1 where event_key=item.event_key;
     else
       update marketplace_signed_event set attempts=attempts+1,total_attempts=total_attempts+1,diagnostic='DB_'||code,
         failed_at=case when attempts>=4 then clock_timestamp() end,
         next_at=case attempts when 0 then clock_timestamp()+interval '1 minute' when 1 then clock_timestamp()+interval '5 minutes'
           when 2 then clock_timestamp()+interval '15 minutes' when 3 then clock_timestamp()+interval '1 hour' end
       where event_key=item.event_key;
     end if;
   end if;
   handled:=handled+1;
 end loop;
 return handled;
end $$;

create or replace function lead_routing.retry_wa_message(p_key bytea,p_failed_at timestamptz) returns boolean
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare item marketplace_signed_event%rowtype;
begin
 perform require_marketplace_writes();
 select * into item from marketplace_signed_event where event_key=p_key and failed_at=p_failed_at
    and channel='whatsapp' and kind='message' and result is null and conflict_at is null for update;
 if not found or item.diagnostic not like 'DB\_%' or not wa_message_replay_allowed(item.args) then return false; end if;
 update marketplace_signed_event set attempts=0,failed_at=null,next_at=clock_timestamp() where event_key=item.event_key;
 return true;
end $$;
revoke all on function apply_or_hold_wa_message(text,text,text,timestamptz,jsonb),wa_message_replay_allowed(jsonb),
 process_due_wa_messages(),retry_wa_message(bytea,timestamptz) from public,anon,authenticated,service_role;

-- Preserve the native function OID, owner, ACL, search path and all earlier lane checks.
do $install$
declare f regprocedure:='public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)'::regprocedure;
 original text:='return public.app_marketplace_whatsapp(p_account,p_event,p_recipient,p_at,p_content);';
 replacement text:='return lead_routing.apply_or_hold_wa_message(p_account,p_event,p_recipient,p_at,p_content);';
 digest text; job record;
begin
 select md5(prosrc) into strict digest from pg_proc where oid=f;
 if digest='498a7b85172b6c1564bfce336eb4d8f2' then execute replace(pg_get_functiondef(f),original,replacement);
 elsif digest<>'5c1817b78c2ef8c14e5a143699c79e8e' then raise exception 'Unexpected native WhatsApp dispatcher revision'; end if;
 if (select md5(prosrc) from pg_proc where oid=f)<>'5c1817b78c2ef8c14e5a143699c79e8e' then raise exception 'Dispatcher revision mismatch'; end if;
 select * into job from cron.job where jobname='probashlink-wa-ingress-recovery' and username=current_user;
 if found then
   if job.command<>'select lead_routing.process_due_wa_messages()' or job.schedule<>'* * * * *'
     or job.database<>current_database() or not job.active then raise exception 'Unexpected WhatsApp recovery schedule'; end if;
 else
   perform cron.schedule('probashlink-wa-ingress-recovery','* * * * *','select lead_routing.process_due_wa_messages()');
 end if;
end $install$;
commit;
