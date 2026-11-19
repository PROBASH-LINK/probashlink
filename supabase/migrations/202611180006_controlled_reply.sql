-- Central source only. Dispatched messages stay here even after rolling back adoption.
begin;
create table lead_routing.send_attempt (
  request_id uuid primary key, conversation bigint not null references lead_routing.conversation,
  subject uuid not null, owner_version bigint not null, body_digest bytea not null,
  state text not null check(state in ('sending','accepted','review')), provider_id text unique,
  delivery text check(delivery in ('sent','delivered','read','failed')), receipt_at timestamptz,
  started timestamptz not null default now()
);
create unique index one_uncertain_reply on lead_routing.send_attempt(conversation)
  where state in ('sending','review');
alter table lead_routing.send_attempt enable row level security;
create function public.app_routing_reply_identity(p_id bigint) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('subject',auth.uid(),'agency',o.agency_id,'version',o.owner_version)
 from lead_routing.owner_scope(p_id,auth.uid()) o where app_private.session_is_active() is true
$$;
create function public.app_routing_begin_reply(p_id bigint,p_subject uuid,p_version bigint,p_key uuid,
 p_body text,p_smoke_recipient text default null) returns jsonb
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare recipient_id text; prior send_attempt%rowtype; fingerprint bytea;
begin
 if not exists(select 1 from owner_scope(p_id,p_subject) where owner_version=p_version) or
    p_key is null or coalesce(length(trim(p_body)),0) not between 1 and 1900 then raise exception 'Reply not authorized'; end if;
 select l.recipient into strict recipient_id from conversation c join peer_lane l using(account,peer_key)
 where c.id=p_id and l.lane='central' and c.closed_at is null and c.version=p_version for update of c;
 if p_smoke_recipient is not null and recipient_id<>p_smoke_recipient then raise exception 'Smoke target mismatch'; end if;
 fingerprint:=sha256(convert_to(p_body,'UTF8'));
 -- Duplicate requests cannot reach the provider twice even if the first response was lost.
 select * into prior from send_attempt where request_id=p_key;
 if not found then
   if exists(select 1 from send_attempt where conversation=p_id and state in ('sending','review')) then
     return jsonb_build_object('state','review');
   end if;
   if not exists(select 1 from message m join event e using(account,provider_event)
      where e.conversation=p_id and m.occurred_at between now()-interval '24 hours' and now())
      then raise exception 'Customer reply window is closed'; end if;
   insert into send_attempt(request_id,conversation,subject,owner_version,body_digest,state)
     values(p_key,p_id,p_subject,p_version,fingerprint,'sending') on conflict do nothing;
   if found then return jsonb_build_object('state','ready','recipient',recipient_id); end if;
   select * into strict prior from send_attempt where request_id=p_key;
 end if;
 if (prior.conversation,prior.subject,prior.owner_version,prior.body_digest) is distinct from
    (p_id,p_subject,p_version,fingerprint) then raise exception 'Reply request conflict'; end if;
 return jsonb_build_object('state',prior.state);
end $$;
create function public.app_routing_finish_reply(p_key uuid,p_provider text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_provider is not null and length(p_provider) not between 1 and 500 then raise exception 'Invalid provider id'; end if;
 update lead_routing.send_attempt set state=case when p_provider is null then 'review' else 'accepted' end,
   provider_id=p_provider where request_id=p_key and state='sending';
 return found;
end $$;
create function public.app_routing_reply_receipt(p_account text,p_recipient text,p_provider text,p_key uuid,
 p_status text,p_at timestamptz) returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare found_key uuid;
begin
 if p_account is distinct from '1316430438228100' or p_status not in ('sent','delivered','read','failed') or
   p_at is null or length(p_provider) not between 1 and 500 then return false; end if;
 select r.request_id into found_key from send_attempt r join conversation c on c.id=r.conversation
 join peer_lane l using(account,peer_key) where c.account=p_account and l.recipient=p_recipient and
 (r.provider_id=p_provider or (p_key=r.request_id and r.provider_id is null)) and
 (p_key is null or p_key=r.request_id) for update of r;
 if not found then return false; end if;
 update send_attempt set provider_id=p_provider,state='accepted',delivery=p_status,receipt_at=p_at
 where request_id=found_key and (receipt_at is null or p_at>=receipt_at)
 and (delivery is null or delivery='sent' or delivery='delivered' and p_status='read'
      or delivery='failed' and p_status in ('delivered','read'));
 return true;
end $$;
revoke all on function public.app_routing_reply_receipt(text,text,text,uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.app_routing_reply_receipt(text,text,text,uuid,text,timestamptz) to service_role;
-- Legacy send paths must never claim a recipient already pinned to central.
create function public.app_routing_legacy_send_allowed(p_recipient text) returns boolean
language sql stable security definer set search_path='' as $$
 select p_recipient ~ '^[0-9]{5,30}$' and not exists (select 1 from lead_routing.peer_lane
 where account='1316430438228100' and recipient=p_recipient and lane='central')
$$;
revoke all on function public.app_routing_reply_identity(bigint) from public,anon,service_role;
grant execute on function public.app_routing_reply_identity(bigint) to authenticated;
revoke all on function public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text),public.app_routing_finish_reply(uuid,text),public.app_routing_legacy_send_allowed(text) from public,anon,authenticated;
grant execute on function public.app_routing_begin_reply(bigint,uuid,bigint,uuid,text,text),public.app_routing_finish_reply(uuid,text),public.app_routing_legacy_send_allowed(text) to service_role;
commit;
