begin;

-- Only a receipt in the same browser session can name a website conversation.
create or replace function public.app_marketplace_web_history(p_session text,p_receipt uuid)
returns table(body text,created_at timestamptz,source text)
language sql stable security definer set search_path=pg_catalog,lead_routing as $$
  with owned as (
    select i.conversation from marketplace_web_event w join marketplace_inquiry i using(conversation)
    join conversation c on c.id=i.conversation
    where i.channel='website' and w.peer_key='web:'||p_session and w.request_id=p_receipt and c.peer_key=w.peer_key
  ), history as (
    select r.body,r.created_at,'staff' as source,r.request_id::text as tie
    from owned join marketplace_staff_reply r using(conversation)
    union all
    select t.reply,t.created_at,'assistant',t.id::text from owned join marketplace_triage t using(conversation)
    where t.state='published'
    union all
    select m.content->>'text',m.occurred_at,'customer',m.provider_event
    from owned join event e using(conversation) join message m using(account,provider_event)
    where m.content->>'channel'='website' and m.provider_event like 'web:%' and m.content->>'text' is not null
  )
  select body,created_at,source from history order by created_at desc,tie desc limit 50
$$;

create function public.app_marketplace_web_thread(p_session text,p_receipt uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,lead_routing as $$
  select jsonb_build_object('state',case when c.staff is not null then 'assigned'
    when c.pending_reason='preferred_agency_unavailable_consent_required' then 'consent_required'
    when c.kind='clarification' then 'review' else 'pending' end,
    'closed',c.closed_at is not null,'assignedAgency',c.agency,
    'interest',jsonb_build_object('country',i.country,'work',i.work,'service',i.service,
      'agency',case when c.kind='clarification' then i.requested_agency else c.preferred_agency end),
    'replies',coalesce((select jsonb_agg(to_jsonb(h)-'ordinality' order by h.created_at,h.ordinality)
        from (select body,created_at,source,row_number() over() as ordinality
              from public.app_marketplace_web_history(p_session,p_receipt)) h),'[]'::jsonb))
  from marketplace_web_event w join marketplace_inquiry i using(conversation) join conversation c on c.id=i.conversation
  where i.channel='website' and w.peer_key='web:'||p_session and w.request_id=p_receipt and c.peer_key=w.peer_key
$$;

-- An ordinary reply refers to its receipt; AI enrichment or staff ownership changes
-- between page loads must not turn it into a different inquiry.
create function public.app_marketplace_web_followup(p_session text,p_parent uuid,p_request uuid,p_text text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare
  acct constant text := '1316430438228100';
  peer text := 'web:'||p_session;
  digest bytea := sha256(convert_to(jsonb_build_array('web-followup',p_parent,p_text)::text,'UTF8'));
  prior marketplace_web_event%rowtype;
  owner_thread conversation%rowtype;
begin
  if p_session is null or p_session !~ '^[a-f0-9]{64}$' or p_parent is null or p_request is null or
    coalesce(length(btrim(p_text)),0) not between 1 and 2000 then raise exception 'Invalid reply' using errcode='22023'; end if;
  perform require_marketplace_writes();
  perform from lead_routing.cursor where account=acct for update;
  select c.* into owner_thread from marketplace_web_event w join marketplace_inquiry i using(conversation)
    join conversation c on c.id=i.conversation where (w.peer_key,w.request_id)=(peer,p_parent)
    and i.channel='website' and c.account=acct and c.peer_key=peer for update of c;
  if not found then raise exception 'Unknown inquiry' using errcode='22023'; end if;
  select * into prior from marketplace_web_event where peer_key=peer and request_id=p_request;
  if found then
    if prior.request_digest<>digest or prior.conversation<>owner_thread.id then
      raise exception 'Request conflict' using errcode='23505'; end if;
  else
    if owner_thread.closed_at is not null then raise exception 'Inquiry closed' using errcode='55000'; end if;
    if (select count(*) from marketplace_web_event where peer_key=peer and created_at>now()-interval '1 hour')>=50 then
      raise exception 'Rate limited' using errcode='PT429'; end if;
    insert into marketplace_web_event(peer_key,request_id,conversation,request_digest) values(peer,p_request,owner_thread.id,digest);
    perform marketplace_save(owner_thread.id,peer||':'||p_request::text,now(),jsonb_build_object('text',p_text,'type','text','channel','website'));
  end if;
  return jsonb_build_object('receipt',p_request,'state',public.app_marketplace_web_thread(p_session,p_parent)->>'state');
end $$;
revoke all on function public.app_marketplace_web_thread(text,uuid),public.app_marketplace_web_followup(text,uuid,uuid,text)
  from public,anon,authenticated;
grant execute on function public.app_marketplace_web_thread(text,uuid),public.app_marketplace_web_followup(text,uuid,uuid,text) to service_role;

-- A challenge can complete before enrolment. It never reverses an operator pause.
alter table lead_routing.marketplace_page add column enrolled_at timestamptz;
create or replace function public.app_marketplace_page_verify(p_page text) returns boolean
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
  update marketplace_page set verified_at=now(),webhook_verified_at=now()
    where singleton and page_id=p_page and p_page='1444015505466912';
  return found;
end $$;

create function public.app_marketplace_enroll_page(p_page text) returns boolean
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
  update marketplace_page set enabled=true,enrolled_at=clock_timestamp() where singleton and page_id=p_page and p_page='1444015505466912'
    and verified_at is not null and webhook_verified_at is not null
    and exists(select from marketplace_write_control where singleton and enabled);
  return found;
end $$;
revoke all on function public.app_marketplace_enroll_page(text) from public,anon,authenticated;
grant execute on function public.app_marketplace_enroll_page(text) to service_role;

-- Public catalog CTA exposes only whether this specific channel is open.
create function public.app_marketplace_messenger_entry() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from lead_routing.marketplace_page p
    join lead_routing.marketplace_write_control w on w.singleton=p.singleton
    where p.singleton and w.enabled and p.page_id='1444015505466912' and p.enabled
      and p.verified_at is not null and p.webhook_verified_at is not null and p.enrolled_at is not null)
    and coalesce((public.app_marketplace_channel_settings()->>'send_enabled')::boolean,false)
$$;
revoke all on function public.app_marketplace_messenger_entry() from public;
grant execute on function public.app_marketplace_messenger_entry() to anon,authenticated,service_role;

commit;
