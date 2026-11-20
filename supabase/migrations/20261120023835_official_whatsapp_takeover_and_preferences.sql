-- Only the official WhatsApp account's already-central conversations participate.
begin;
set local lock_timeout='3s';
create table lead_routing.official_whatsapp_takeover (
 conversation bigint primary key references lead_routing.conversation, agency text not null, staff text not null,
 subject uuid not null, owner_version bigint not null, taken_at timestamptz not null default now()
);
create table lead_routing.official_whatsapp_preference_event (
 account text not null check(account='1316430438228100'), provider_event text not null, peer_key text not null,
 opted_out boolean not null, occurred_at timestamptz not null,
 source text not null default 'inbound_whatsapp' check(source='inbound_whatsapp'),
 purpose text not null default 'whatsapp_inquiry_replies' check(purpose='whatsapp_inquiry_replies'),
 primary key(account,provider_event)
);
alter table lead_routing.official_whatsapp_takeover enable row level security;
alter table lead_routing.official_whatsapp_preference_event enable row level security;
revoke all on lead_routing.official_whatsapp_takeover,lead_routing.official_whatsapp_preference_event from public,anon,authenticated,service_role;

create function lead_routing.official_whatsapp_preference() returns trigger
language plpgsql security definer set search_path=pg_catalog,lead_routing as $f$
declare peer text; command text; stop boolean;
begin
 command:=lower(btrim(regexp_replace(regexp_replace(new.content->>'text','[[:space:]]+',' ','g'),'[[:space:].!?।]+$','','g')));
 if command in ('stop','unsubscribe','বন্ধ','বন্ধ করুন','মেসেজ বন্ধ করুন','মেসেজ দেবেন না','মেসেজ দিবেন না','আমাকে মেসেজ দেবেন না','আমাকে মেসেজ দিবেন না',
   'please stop','stop messaging me','please stop messaging me','stop sending me messages','please stop sending me messages',
   'do not message me','do not contact me','please do not contact me','please unsubscribe me') then stop:=true;
 elsif lower(btrim(new.content->>'text')) in ('start','subscribe','আবার চালু') then stop:=false;
 else return new; end if;
 select e.peer_key into peer from ingress_identity e join peer_lane l using(account,peer_key)
 where e.account=new.account and e.provider_event=new.provider_event and l.lane='central';
 if peer is null then return new; end if;
 insert into official_whatsapp_preference_event(account,provider_event,peer_key,opted_out,occurred_at)
 values(new.account,new.provider_event,peer,stop,new.occurred_at) on conflict do nothing;
 insert into marketplace_consent(account,peer_key,opted_out,occurred_at,event_id)
 values(new.account,peer,stop,new.occurred_at,new.provider_event)
 on conflict(account,peer_key) do update set opted_out=excluded.opted_out,occurred_at=excluded.occurred_at,event_id=excluded.event_id
 where marketplace_consent.occurred_at<excluded.occurred_at or (marketplace_consent.occurred_at=excluded.occurred_at and excluded.opted_out);
 return new;
end $f$;
create trigger official_whatsapp_preference before insert on lead_routing.message
 for each row when (new.account='1316430438228100' and new.content->>'type'='text' and new.provider_event !~ '^(fb|web):')
 execute function lead_routing.official_whatsapp_preference();

create function lead_routing.official_whatsapp_suppress_taken_job() returns trigger
language plpgsql security definer set search_path='' as $f$
begin
 if exists(select from lead_routing.official_whatsapp_takeover t where t.conversation=new.conversation) then new.state:='suppressed'; end if;
 return new;
end $f$;
create trigger official_whatsapp_suppress_taken_job before insert on lead_routing.marketplace_triage
 for each row when (new.state='queued' and new.provider_event !~ '^(fb|web):') execute function lead_routing.official_whatsapp_suppress_taken_job();

create function public.app_official_whatsapp_take_over(p_agency text,p_id bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $f$
declare owner record; last_decision text;
begin
 perform require_marketplace_writes();
 if auth.uid() is null or not exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) s where s.id=p_id::text) then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
 perform from lead_routing.cursor where account='1316430438228100' for update;
 select c.id,c.agency,c.staff,c.version,i.country,i.work,i.requested_agency into owner
 from conversation c join marketplace_inquiry i on i.conversation=c.id and i.channel='whatsapp'
 join peer_lane l on (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central')
 cross join lateral public.app_marketplace_staff_scope(c.agency,c.id,null) s
 where c.id=p_id and c.account='1316430438228100' and c.agency=p_agency and c.closed_at is null
 and (s.id,s.agency,s.staff,s.version::bigint)=(c.id::text,c.agency,c.staff,c.version)
 for update of c;
 if not found then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
 -- begin() also locks the work row. After taking the locks, a fresh statement sees the winner.
 perform from marketplace_triage t where t.conversation=p_id and t.state in ('queued','working','sending') order by t.id for update;
 if exists(select from marketplace_triage t join marketplace_transport_attempt a on a.id=t.id
   where t.conversation=p_id and t.state='sending' and a.channel='whatsapp' and a.started_at>clock_timestamp()-interval '3 minutes'
   and a.provider_id is null and a.delivery is null) then
   raise exception 'WHATSAPP_AI_SEND_IN_FLIGHT' using errcode='55000'; end if;
 insert into official_whatsapp_takeover(conversation,agency,staff,subject,owner_version)
 values(p_id,owner.agency,owner.staff,auth.uid(),owner.version) on conflict do nothing;
 if found then
   insert into audit(conversation,version,agency,staff,decision,actor)
   values(p_id,owner.version,owner.agency,owner.staff,'official_whatsapp_staff_takeover',auth.uid()::text);
 end if;
 update marketplace_triage t set state='suppressed',lease_until=null where t.conversation=p_id and t.state in('queued','working','sending')
 and not exists(select from marketplace_transport_attempt a where a.id=t.id and (a.provider_id is not null or a.delivery is not null));
 select disposition into last_decision from marketplace_triage where conversation=p_id order by created_at desc,id desc limit 1;
 return jsonb_build_object('state','staff_active','summary',nullif(concat_ws(' · ',owner.country,owner.work,owner.requested_agency,last_decision),''));
end $f$;
revoke all on function lead_routing.official_whatsapp_preference(),lead_routing.official_whatsapp_suppress_taken_job(),
 public.app_official_whatsapp_take_over(text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.app_official_whatsapp_take_over(text,bigint) to authenticated;
do $audit$
begin
 if exists(select from pg_class c cross join lateral aclexplode(c.relacl) a
   where c.oid in('lead_routing.official_whatsapp_takeover'::regclass,'lead_routing.official_whatsapp_preference_event'::regclass)
   and a.grantee<>c.relowner) then raise exception 'Unexpected access on internal WhatsApp data'; end if;
 if exists(select from pg_proc p cross join lateral aclexplode(p.proacl) a
  where p.oid in ('lead_routing.official_whatsapp_preference()'::regprocedure,
  'lead_routing.official_whatsapp_suppress_taken_job()'::regprocedure,'public.app_official_whatsapp_take_over(text,bigint)'::regprocedure)
  and a.privilege_type='EXECUTE' and a.grantee<>p.proowner and not
  (p.oid='public.app_official_whatsapp_take_over(text,bigint)'::regprocedure and a.grantee='authenticated'::regrole::oid)) then
  raise exception 'Unexpected WhatsApp preference/takeover grant'; end if;
end $audit$;
commit;
