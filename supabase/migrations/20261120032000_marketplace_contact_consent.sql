-- A private website receipt or a verified Messenger request issues a short-lived
-- challenge. A signed inbound on the configured WhatsApp number completes it.
begin;
set local search_path=pg_catalog,lead_routing;
create table lead_routing.marketplace_contact_token (
  digest bytea primary key, conversation bigint not null references marketplace_inquiry(conversation),
  issued_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null,
  retired boolean not null default false
);
create index marketplace_token_source on marketplace_contact_token(conversation,issued_at desc);
create table lead_routing.marketplace_contact_link (
  conversation bigint primary key references marketplace_inquiry(conversation), account text not null,
  wa_peer text not null, connected_at timestamptz not null default now(), last_inbound timestamptz not null,
  foreign key(account,wa_peer) references peer_lane(account,peer_key)
);
create index marketplace_link_peer on marketplace_contact_link(account,wa_peer);
create table lead_routing.marketplace_contact_event (
  account text not null, event_id text not null, wa_peer text not null, token_digest bytea not null,
  occurred_at timestamptz not null, result text not null check(result in ('central','legacy')),
  conversation bigint references marketplace_inquiry(conversation), primary key(account,event_id)
);
alter table marketplace_contact_token enable row level security;
alter table marketplace_contact_link enable row level security;
alter table marketplace_contact_event enable row level security;
revoke all on marketplace_contact_token,marketplace_contact_link,marketplace_contact_event from public,anon,authenticated,service_role;

create function lead_routing.marketplace_issue_contact_token(p_conversation bigint) returns text
language plpgsql set search_path=pg_catalog,lead_routing as $$
declare secret text;
begin
  perform lead_routing.require_marketplace_writes();
  perform from lead_routing.cursor where account='1316430438228100' for update;
  perform from conversation c join marketplace_inquiry i on i.conversation=c.id
    where c.id=p_conversation and c.closed_at is null and i.channel in ('website','messenger')
      and not exists(select from marketplace_consent where (account,peer_key)=(c.account,c.peer_key) and opted_out)
      and not exists(select from marketplace_contact_link where conversation=c.id) for update of c;
  if not found then raise exception 'Contact request unavailable' using errcode='55000'; end if;
  if (select count(*) from marketplace_contact_token where conversation=p_conversation and issued_at>now()-interval '10 minutes')>=5
    then raise exception 'Rate limited' using errcode='PT429'; end if;
  secret:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  update marketplace_contact_token set retired=true where conversation=p_conversation and not retired;
  insert into marketplace_contact_token(digest,conversation,expires_at)
    values(sha256(convert_to(secret,'UTF8')),p_conversation,clock_timestamp()+interval '10 minutes');
  return secret;
end $$;
create function public.app_marketplace_web_contact_token(p_session text,p_receipt uuid,p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare target bigint;
begin
  if p_confirmed is not true or p_session is null or p_session !~ '^[a-f0-9]{64}$' or p_receipt is null then
    raise exception 'Explicit contact consent required' using errcode='22023'; end if;
  select c.id into target from marketplace_web_event w join conversation c on c.id=w.conversation
    join marketplace_inquiry i on i.conversation=c.id and i.channel='website'
    where (w.peer_key,w.request_id)=('web:'||p_session,p_receipt) and c.peer_key=w.peer_key and c.closed_at is null;
  if not found then raise exception 'Contact request unavailable' using errcode='22023'; end if;
  return jsonb_build_object('token',lead_routing.marketplace_issue_contact_token(target),'expiresIn',600);
end $$;

create function public.app_marketplace_connect_whatsapp(p_account text,p_event text,p_recipient text,p_at timestamptz,p_token text)
returns text language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare peer text; proof bytea; original marketplace_contact_event%rowtype; challenge marketplace_contact_token%rowtype;
  c conversation%rowtype; lane_name text; linked bigint;
begin
  perform lead_routing.require_marketplace_writes();
  if p_account is distinct from '1316430438228100' or p_recipient is null or p_recipient !~ '^[0-9]{5,30}$'
    or coalesce(length(p_event),0) not between 1 and 500 or p_event ~ '^(web|fb):' or p_at is null
    or p_at>clock_timestamp()+interval '5 minutes' or coalesce(length(p_token),0)>64 then
    raise exception 'Invalid WhatsApp envelope' using errcode='22023'; end if;
  peer:=encode(sha256(convert_to(p_recipient,'UTF8')),'hex');
  proof:=sha256(convert_to(coalesce(p_token,''),'UTF8'));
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
  if lane_name='central' and p_token ~ '^[a-f0-9]{64}$' and exists(select from ai_private.channels where channel='whatsapp'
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

-- Incoming ordinary messages are attached only with a single unambiguous
-- verified inquiry or an explicit reference owned by this signed WhatsApp peer.
create or replace function lead_routing.marketplace_save_linked_whatsapp(p_account text,p_peer text,p_event text,p_at timestamptz,p_content jsonb)
returns boolean language plpgsql set search_path=pg_catalog,lead_routing as $$
declare target bigint; active_count int; marker text[]; reference_id text; incoming text:=p_content->>'text';
begin
  if exists(select from marketplace_contact_event where (account,event_id)=(p_account,p_event)) then
    raise exception 'Conflicting provider event' using errcode='23505'; end if;
  if lower(btrim(incoming)) in ('stop','unsubscribe','বন্ধ','start','subscribe','আবার চালু') then return false; end if;
  select count(*),min(c.id) into active_count,target from marketplace_contact_link l join conversation c on c.id=l.conversation
    where (l.account,l.wa_peer)=(p_account,p_peer) and c.closed_at is null;
  if active_count=0 then return false; end if;
  reference_id:=substring(incoming from '^Inquiry #([1-9][0-9]{0,17})(?:[[:space:]]|$)');
  if reference_id is not null and p_content->>'type'='text' and not p_content ? 'routing' then
    select c.id into target from marketplace_contact_link l join conversation c on c.id=l.conversation
      where (l.account,l.wa_peer,c.id)=(p_account,p_peer,reference_id::bigint) and c.closed_at is null;
    if not found then return false; end if;
  elsif active_count<>1 or p_content ? 'routing' or exists(select from conversation c where (c.account,c.peer_key)=(p_account,p_peer)
    and c.closed_at is null and c.pending_reason is distinct from 'customer_contact_preference') then target:=null;
  end if;
  if incoming ~* 'PL-INQUIRY' then
    if target is not null and p_content->>'type'='text' and not p_content ? 'routing' and regexp_count(incoming,'PL-INQUIRY ')=1 then
      marker:=regexp_match(incoming,'(?:^|\n)PL-INQUIRY ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9][a-z0-9_-]{0,79}) ([a-z0-9_-]{1,80}) ([a-z0-9_-]{1,80})$');
    end if;
    if marker is not null and exists(select from conversation where id=target and kind='clarification' and pending_reason='inquiry_context_required') then
      begin
        perform lead_routing.marketplace_complete_context(target,marker[1],marker[2],nullif(marker[3],'-'),nullif(marker[4],'-'));
      exception when invalid_parameter_value then target:=null; end;
    elsif marker is not null and exists(select from marketplace_inquiry i where i.conversation=target and
      (i.country,i.work,i.service) is not distinct from (marker[1],marker[2],nullif(marker[3],'-'))) then
      if not exists(select from conversation c where c.id=target and
        (nullif(marker[4],'-') is null or marker[4] in(c.preferred_agency,c.agency))) then target:=null; end if;
    elsif marker is not null then return false;
    else target:=null; end if;
  end if;
  if target is null then
    insert into conversation(account,peer_key,kind,pending_reason,origin_event)
      values(p_account,p_peer,'clarification','unconfirmed_reply_context',p_event) returning id into target;
    insert into audit(conversation,version,decision,actor) values(target,0,'unconfirmed_reply_context','whatsapp_customer');
  else
    update marketplace_contact_link set last_inbound=greatest(last_inbound,p_at) where conversation=target;
  end if;
  perform lead_routing.marketplace_save(target,p_event,p_at,p_content);
  return true;
end $$;
create function lead_routing.marketplace_verified_contact(p_conversation bigint) returns text
language sql stable set search_path=pg_catalog,lead_routing as $$
  select wa.recipient from marketplace_contact_link l join conversation c on c.id=l.conversation and c.closed_at is null
    join peer_lane wa on (wa.account,wa.peer_key,wa.lane)=(l.account,l.wa_peer,'central')
    where l.conversation=p_conversation and l.last_inbound between statement_timestamp()-interval '24 hours' and statement_timestamp()
      and exists(select from marketplace_write_control where singleton and enabled)
      and exists(select from ai_private.channels b where b.channel='whatsapp' and b.account_id=l.account and b.enabled
        and b.verified_at is not null and b.webhook_verified_at is not null)
      and not exists(select from marketplace_consent x where x.account=l.account and x.peer_key in(l.wa_peer,c.peer_key) and x.opted_out)
      and not exists(select from conversation h where h.account=l.account and h.peer_key=l.wa_peer and h.closed_at is null
        and h.kind='clarification' and h.pending_reason<>'customer_contact_preference')
$$;
revoke all on function lead_routing.marketplace_issue_contact_token(bigint),lead_routing.marketplace_verified_contact(bigint),
  public.app_marketplace_web_contact_token(text,uuid,boolean),public.app_marketplace_connect_whatsapp(text,text,text,timestamptz,text)
  from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_web_contact_token(text,uuid,boolean),
  public.app_marketplace_connect_whatsapp(text,text,text,timestamptz,text) to service_role;
commit;
