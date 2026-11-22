-- Central qxuxaymcsrjpzjserwzd / WhatsApp 1316430438228100. Reviewed against exact hosted definitions.
-- Default agency for Central WhatsApp inquiries whose customer selected no agency.
-- Installs inert: lead_routing.central_default_route.enabled stays false until 04-activate.sql.
-- Owner decision: the manual override is open to the Master identity alone (require_marketplace_master); it does not use the
-- hosted reviewer registry, which is empty on Central. It can never move a lead to an agency the customer did not choose.
begin;
set local lock_timeout='5s';
select pg_advisory_xact_lock(hashtextextended('lead_routing/central_default_release',0));
do $check$
declare a record;
begin
  for a in select * from (values
    -- replaced below
    ('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','8b3470fa13bd0d6ea6654efb673770f1'),
    ('lead_routing.assign_pending(bigint,text)','c15b13600b63893e35ef4b6a65770cba'),
    ('lead_routing.marketplace_operating_threads(text,bigint)','5426ed6b5893cb3cf5c10fd0de92321b'),
    -- relied upon unchanged
    ('public.app_marketplace_wa_dispatch(text,text,text,timestamptz,jsonb,text)','90a3208d4457f5894f5ff930cb23f5be'),
    ('lead_routing.apply_or_hold_wa_message(text,text,text,timestamptz,jsonb)','f52979a548877025d0dd75fa5fb2c90a'),
    ('lead_routing.process_due_wa_messages()','461b7f0fa36784e5343b7959c497f739'),
    ('lead_routing.persist_message(text,text,text,timestamptz,jsonb)','4225cd54036b7c98c734ae5c53fdd275'),
    ('lead_routing.marketplace_open_request(text,text,text,text,text,text,text,boolean)','b17f39bbfd34f093a83aac15704f0ec3'),
    ('lead_routing.marketplace_save(bigint,text,timestamptz,jsonb)','28a792d69f9cecc809fb58ff57c75053'),
    ('lead_routing.marketplace_stage_triage()','bb889d5af53bab9f34c4caa68c8a5089'),
    ('lead_routing.journal_owner()','77e4d28620cc623b87ef2def54be3822'),
    ('lead_routing.notify_communication_inbox()','8b8ff18dbe1cab247b433b41342a5b3a'),
    ('lead_routing.official_whatsapp_preference()','bb7cd95262515e119e48ed2488f944e6'),
    ('lead_routing.mahmuda_legacy_preference(text)','8d83bfcac6579bc11757922c38025cad'),
    ('lead_routing.marketplace_directory_staff()','6152b755ae5aa707e163de74b357f0cc'),
    ('lead_routing.marketplace_receiving_directory_staff()','3cddc09a8a2415d7b862a3ce81db968d'),
    ('lead_routing.mahmuda_chats_owned(text,boolean,bigint)','63086990f2eeff6677dafa44ba93e45c'),
    ('lead_routing.reply_inbox_routes(bigint)','33fb2c0f773082118b7b9d9beee5f23c'),
    ('lead_routing.marketplace_transport_target(bigint)','17df985e37013a44859c4f6495c6fc83'),
    ('lead_routing.marketplace_operating_conditions(text,bigint)','ea52925157fa50fd746d23745727ded2'),
    ('lead_routing.marketplace_due_internal_notices(text,bigint)','06bbe7594e70350ee630e186755bf953'),
    ('lead_routing.marketplace_handoff_words(text)','d80e4dd1cdfbba27e079424be685630d'),
    ('lead_routing.marketplace_open(text,text,text,text,text,text,text)','ee88aacff23873b1dffac8a42f1a89d7'),
    ('lead_routing.marketplace_complete_context(bigint,text,text,text,text)','61a48dc522fee127c3e4f93e5a9ade6b'),
    ('lead_routing.marketplace_route_new_handover()','5bfbd23b39be0bcf3a4e8ce3b6dfe260'),
    ('lead_routing.marketplace_localize_initial_reply()','bc4a5f5b9c68305f5dd99e8b16fcbd13'),
    ('lead_routing.marketplace_handoff_agencies(text)','84cad992d942a7ea5e8338d4fbfe4f28'),
    ('lead_routing.refresh_marketplace_directory(boolean)','fc0ff183678f4acd0a9844f5a2cc354b'),
    ('lead_routing.current_staff_can_receive(text,text,uuid)','f65974b033eeb2bbeff99ebebbc956b1'),
    ('lead_routing.assign_campaign_pending(bigint,text)','9f90226105306c2dc8475b7055365ff7'),
    ('lead_routing.require_marketplace_master(uuid)','17b645f3a6a8aea670249d9237bae584'),
    ('lead_routing.require_marketplace_writes()','fcda106eb6ea6ddf946022b2cc59d061')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(a.signature))) is distinct from a.digest then
      raise exception 'Unexpected function revision: %',a.signature;
    end if;
  end loop;
end $check$;
do $pre$
begin
  -- Ledgers kept by an earlier removal may remain. Any installed routine or schedule means the package is present.
  if exists(select from pg_proc p where p.pronamespace='lead_routing'::regnamespace and p.proname like 'central_default_%')
    or to_regprocedure('public.app_central_default_monitor(uuid)') is not null
    or exists(select from pg_proc p where p.pronamespace='public'::regnamespace and p.proname='app_central_default_override')
    then raise exception 'Package already present'; end if;
  if not exists(select from lead_routing.ingress_control where account='1316430438228100' and new_peer_lane='central')
    or not exists(select from ai_private.channels where channel='whatsapp' and account_id='1316430438228100' and enabled
      and verified_at is not null and webhook_verified_at is not null)
    then raise exception 'Central WhatsApp binding or ingress unavailable'; end if;
  if not exists(select from lead_routing.agency a join lead_routing.marketplace_profile p on p.agency=a.id and p.published
      where a.id='mahmuda' and a.approved)
    then raise exception 'Default agency is not an approved published agency'; end if;
  if has_function_privilege('anon','public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','execute')
    or has_function_privilege('authenticated','public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','execute')
    then raise exception 'Unexpected public ingress permissions'; end if;
  if exists(select from cron.job where jobname='probashlink-central-default-recovery')
    then raise exception 'Recovery schedule already present'; end if;
  -- The intake is SECURITY DEFINER: its owner must be the role that creates the private helpers it calls.
  if (select p.proowner from pg_proc p where p.oid='public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)'::regprocedure)
    <>(select r.oid from pg_roles r where r.rolname=current_user) then raise exception 'Install as the owner of the intake'; end if;
end $pre$;

-- One row. Nothing routes by default while enabled is false.
create table if not exists lead_routing.central_default_route (
  account text primary key check (account='1316430438228100'),
  agency text not null references lead_routing.agency(id),
  enabled boolean not null default false,
  unmapped_ads boolean not null default true,
  adopt_holds_since timestamptz not null default clock_timestamp(),
  changed_at timestamptz not null default clock_timestamp()
);
-- A conversation is listed here only because no agency was selected by its customer.
-- The claim is permanent: later configuration never moves it to another agency.
create table if not exists lead_routing.central_default_inquiry (
  conversation bigint primary key references lead_routing.conversation(id),
  agency text not null references lead_routing.agency(id),
  source text not null check (source in ('new_contact','adopted_hold','allocator','recovery','override')),
  claimed_at timestamptz not null default clock_timestamp()
);
create table if not exists lead_routing.central_default_recovery (
  conversation bigint primary key references lead_routing.conversation(id),
  attempts integer not null default 0 check (attempts>=0),
  errors integer not null default 0 check (errors>=0),
  state text not null default 'retry' check (state in ('retry','failed','assigned')),
  first_at timestamptz not null default clock_timestamp(),
  last_at timestamptz not null default clock_timestamp(),
  next_at timestamptz,
  last_error text
);
create table if not exists lead_routing.central_default_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  request_id uuid unique,
  conversation bigint references lead_routing.conversation(id),
  action text not null,
  outcome text not null,
  detail jsonb not null default '{}'::jsonb,
  actor text not null
);
alter table lead_routing.central_default_route enable row level security;
alter table lead_routing.central_default_inquiry enable row level security;
alter table lead_routing.central_default_recovery enable row level security;
alter table lead_routing.central_default_log enable row level security;
revoke all on lead_routing.central_default_route,lead_routing.central_default_inquiry,
  lead_routing.central_default_recovery,lead_routing.central_default_log from public, anon, authenticated, service_role;
insert into lead_routing.central_default_route(account,agency,enabled) values('1316430438228100','mahmuda',false)
  on conflict(account) do update set agency=excluded.agency,enabled=false,changed_at=clock_timestamp();

create function lead_routing.central_default_agency(p_account text) returns text
language sql stable set search_path = pg_catalog, lead_routing as $$
  select r.agency from central_default_route r join agency a on a.id=r.agency
  where r.account=p_account and r.enabled and a.approved
    and exists(select from marketplace_profile p where p.agency=a.id and p.published)
$$;

-- Listed agencies a customer names in their own words. A name counts at the start of a word, so Bengali
-- case endings and the short public names are recognised, together with every hosted alias and licence number.
create function lead_routing.central_default_named(p_text text) returns text[]
language sql immutable set search_path = pg_catalog, lead_routing as $$
  select array_agg(distinct a.id order by a.id) from (values
    ('alislah','al islah'),
    ('alislah','alislah'),
    ('alislah',U&'!0986!09b2 !0987!09b8!09b2!09be!09b9' UESCAPE '!'),
    ('thawabet','thawabet'),
    ('thawabet',U&'!09a5!09be!0993!09af!09bc!09be!09ac!09c7!09a4' UESCAPE '!'),
    ('thawabet',U&'!09a5!09be!0993!09af!09bc!09be!09ac!09c7!099f' UESCAPE '!'),
    ('srp','srp'),
    ('srp','s r p'),
    ('srp',U&'!098f!09b8!0986!09b0!09aa!09bf' UESCAPE '!'),
    ('srp',U&'!098f!09b8 !0986!09b0 !09aa!09bf' UESCAPE '!'),
    ('ayman','ayman'),
    ('ayman',U&'!0986!09af!09bc!09ae!09be!09a8' UESCAPE '!'),
    ('ayman',U&'!0986!0987!09ae!09be!09a8' UESCAPE '!'),
    ('mahmuda','mahmuda'),
    ('mahmuda',U&'!09ae!09be!09b9!09ae!09c1!09a6!09be' UESCAPE '!')
  ) a(id,term)
  where position(rtrim(marketplace_handoff_words(a.term)) in marketplace_handoff_words(p_text))>0
     or a.id=any(marketplace_handoff_agencies(p_text))
$$;

-- The customer selected another listed agency, or named an agency only to refuse it. Such a message keeps
-- the hosted path, where the reviewed intake routes or holds it for the named agency. A refusal counts on the
-- line that names the agency, so the site's own "Not selected" lines are not read as one.
create function lead_routing.central_default_names_other(p_text text,p_agency text) returns boolean
language sql immutable set search_path = pg_catalog, lead_routing as $$
  select coalesce((select bool_or(named<>p_agency) from unnest(central_default_named(p_text)) named),false)
    or exists(select from regexp_split_to_table(p_text,'\n') line
      where central_default_named(line) is not null and line ~* U&'(\m(not|except|instead|either|versus|switch|change)\M|don.t want|!099a!09be!0987 !09a8!09be|!09ac!09be!09a6!09c7|!09ac!09a6!09b2|!09aa!09b0!09bf!09ac!09b0!09cd!09a4!09a8|!0985!09a8!09cd!09af !098f!099c!09c7!09a8!09cd!09b8!09bf|!09a8!09df|!09a8!09af!09bc)' UESCAPE '!')
$$;

-- Ordinary customer content with no catalogue selection, typed reference, quote or protocol command.
-- The site's own message carries an agency line: only "no preference" or the default agency itself is unspecified.
-- An ad click is kept as attribution only; it never selects an agency.
create function lead_routing.central_default_plain(p_content jsonb,p_ads boolean,p_agency text) returns boolean
language sql immutable set search_path = pg_catalog, lead_routing as $$
  select coalesce(
    p_content->>'type' in ('text','image','document','audio','video','sticker','location','contacts')
    and length(coalesce(p_content->>'text',''))>0
    and (p_content->>'text') !~* '(PL-INQUIRY|Inquiry #)'
    and (p_content->>'text') !~* '(^|[[:space:]])(PL-[a-z]+|CONNECT WHATSAPP)([[:space:]]|$)'
    and not exists(select from regexp_matches(p_content->>'text',U&'(?:Preferred agency:|!09aa!099b!09a8!09cd!09a6!09c7!09b0 !098f!099c!09c7!09a8!09cd!09b8!09bf:)[[:blank:]]*([^\n]*)' UESCAPE '!','gi') line
      where not (btrim(line[1]) in ('No preference',U&'!09aa!099b!09a8!09cd!09a6 !09a8!09bf!09b0!09cd!09a6!09bf!09b7!09cd!099f !0995!09b0!09bf!09a8!09bf' UESCAPE '!')
        or coalesce(central_default_named(line[1])=array[p_agency],false)))
    and (not p_content ? 'routing' or (
      jsonb_typeof(p_content->'routing')='object'
      and ((p_content->'routing') - 'uncertain' - 'source' - 'click')='{}'::jsonb
      and (p_ads or not ((p_content->'routing') ?| array['source','click'])))),
    false)
$$;

-- An approved campaign or catalogue prefill, or a click on an ad that is mapped to a campaign, keeps its reviewed campaign path.
create function lead_routing.central_default_campaign(p_content jsonb) returns boolean
language sql stable set search_path = pg_catalog, lead_routing as $$
  select exists(select from intake_choice x where x.enabled and x.ad_id<>'' and x.ad_id=p_content#>>'{routing,source}')
    or (p_content->>'type'='text' and exists(select from intake_choice x where x.enabled
      and x.ad_id=coalesce(p_content#>>'{routing,source}','')
      and md5(x.customer_text)=md5(p_content->>'text') and x.customer_text=p_content->>'text'))
$$;

-- A quote is unambiguous only when it points at this same inquiry's own inbound or outbound message.
create function lead_routing.central_default_own_reference(p_id bigint,p_account text,p_reference text) returns boolean
language sql stable set search_path = pg_catalog, lead_routing as $$
  select exists(select from event e where (e.account,e.provider_event,e.conversation)=(p_account,p_reference,p_id))
    or exists(select from send_attempt a where a.conversation=p_id and a.provider_id=p_reference)
    or exists(select from marketplace_triage t where t.conversation=p_id and t.provider_id=p_reference)
    or exists(select from marketplace_triage t join marketplace_transport_attempt a on a.id=t.id
      where t.conversation=p_id and a.provider_id=p_reference)
    or exists(select from official_wa_template_attempt w join marketplace_transport_attempt a on a.id=w.request_id
      where w.conversation=p_id and a.provider_id=p_reference)
$$;

-- A message of this conversation quotes or names another agency's lead of the same customer, or came through
-- an advert that is mapped to another agency.
create function lead_routing.central_default_references_other(p_id bigint,p_agency text) returns boolean
language sql stable set search_path = pg_catalog, lead_routing as $$
  select exists(
    select from event e join message m using(account,provider_event)
    cross join lateral (select coalesce(m.content#>>'{routing,replyTo}','') as quoted,
      substring(m.content->>'text' from '(?i)Inquiry #([0-9]{1,18})') as typed,
      m.content#>>'{routing,source}' as ad) r
    where e.conversation=p_id and (
      exists(select from conversation o left join marketplace_inquiry oi on oi.conversation=o.id
        where (o.account,o.peer_key)=(e.account,(select c.peer_key from conversation c where c.id=p_id)) and o.id<>p_id
          and coalesce(o.agency,o.preferred_agency,oi.requested_agency,(select d.agency from central_default_inquiry d where d.conversation=o.id))
            is distinct from p_agency
          and (o.id::text=r.typed
            or exists(select from event q where q.conversation=o.id and q.provider_event=r.quoted)
            or exists(select from send_attempt a where a.conversation=o.id and a.provider_id=r.quoted)))
      or exists(select from intake_choice x where x.enabled and x.ad_id<>'' and x.ad_id=r.ad and x.preferred_agency is distinct from p_agency)))
$$;

-- Any message of this conversation names another agency, or carries the site's agency line for one.
create function lead_routing.central_default_names_hold_other(p_id bigint,p_agency text) returns boolean
language sql stable set search_path = pg_catalog, lead_routing as $$
  select exists(select from event e join message m using(account,provider_event) where e.conversation=p_id
    and (central_default_names_other(m.content->>'text',p_agency)
      or exists(select from regexp_matches(m.content->>'text',U&'(?:Preferred agency:|!09aa!099b!09a8!09cd!09a6!09c7!09b0 !098f!099c!09c7!09a8!09cd!09b8!09bf:)[[:blank:]]*([^\n]*)' UESCAPE '!','gi') line
        where not (btrim(line[1]) in ('No preference',U&'!09aa!099b!09a8!09cd!09a6 !09a8!09bf!09b0!09cd!09a6!09bf!09b7!09cd!099f !0995!09b0!09bf!09a8!09bf' UESCAPE '!')
          or coalesce(central_default_named(line[1])=array[p_agency],false)))))
$$;

-- A WhatsApp hold of a customer on the Central lane. Website, Messenger and legacy threads are never in scope.
create function lead_routing.central_default_hold(p_id bigint) returns boolean
language sql stable set search_path = pg_catalog, lead_routing as $$
  select exists(
    select from conversation c
    where c.id=p_id and c.account='1316430438228100' and c.closed_at is null and c.kind='clarification' and c.staff is null
      and c.pending_reason is distinct from 'customer_contact_preference'
      and exists(select from peer_lane l where (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central'))
      and not exists(select from marketplace_inquiry i where i.conversation=c.id and i.channel<>'whatsapp')
      and exists(select from event e where e.conversation=c.id)
      and not exists(select from event e where e.conversation=c.id and e.provider_event ~ '^(web|fb):')
  )
$$;

-- A held first contact may join the default agency only when every message in it is ordinary content and
-- neither the customer nor the assistant recorded another agency. Quotes, typed references, markers,
-- campaign texts and consent cases stay in review. A hold that only carries emoji reactions is harmless
-- and may follow the customer's own inquiry. p_complete additionally requires real content, so a lone
-- STOP or reaction never opens an inquiry.
create function lead_routing.central_default_adoptable(p_id bigint,p_ads boolean,p_complete boolean) returns boolean
language sql stable set search_path = pg_catalog, lead_routing as $$
  select exists(
    select from conversation c
    cross join lateral (select r.agency from central_default_route r where r.account=c.account) own
    cross join lateral (
      select count(*) as events,
        count(*) filter(where m.provider_event is null
          or not (central_default_plain(m.content,p_ads,own.agency) or m.content->>'type'='reaction')
          or central_default_names_other(m.content->>'text',own.agency)
          or central_default_campaign(m.content)) as blocked,
        count(*) filter(where m.content->>'type'='reaction') as reactions,
        count(*) filter(where central_default_plain(m.content,p_ads,own.agency)
          and not (m.content->>'type'='text' and mahmuda_legacy_preference(m.content->>'text') is not null)) as genuine
      from event e left join message m using(account,provider_event) where e.conversation=c.id
    ) x
    where c.id=p_id and central_default_hold(c.id)
      and not exists(select from marketplace_inquiry i where i.conversation=c.id and i.requested_agency is not null)
      and not exists(select from marketplace_triage t where t.conversation=c.id and t.intake_agency is not null
        and t.intake_agency is distinct from own.agency)
      -- A message held while another agency served this customer, or quoting that agency's lead, belongs to that history.
      and not exists(select from conversation o left join marketplace_inquiry oi on oi.conversation=o.id
        where (o.account,o.peer_key)=(c.account,c.peer_key) and o.id<>c.id and o.kind in ('inquiry','legacy')
          and coalesce(o.agency,o.preferred_agency,oi.requested_agency,(select d.agency from central_default_inquiry d where d.conversation=o.id))
            is distinct from own.agency
          and (o.closed_at is null or o.closed_at>(select min(a.created_at) from audit a where a.conversation=c.id)))
      and not central_default_references_other(c.id,own.agency)
      and x.blocked=0
      and (c.pending_reason='inquiry_context_required' or (p_ads and c.pending_reason='unconfirmed_campaign_or_preference')
        or (c.pending_reason='unconfirmed_reply_context' and x.reactions=x.events))
      and (not p_complete or x.genuine>0)
  )
$$;

-- Turn one held first contact into the default agency's inquiry. History, origin event and identity stay in place.
create function lead_routing.central_default_adopt(p_hold bigint,p_agency text,p_actor text,p_source text) returns bigint
language plpgsql set search_path = pg_catalog, lead_routing as $$
declare h conversation%rowtype;
begin
  select * into strict h from conversation where id=p_hold and account='1316430438228100'
    and closed_at is null and kind='clarification' and staff is null for update;
  update conversation set kind='inquiry',campaign='central-default',topic='Central WhatsApp inquiry',
    inquiry_key=encode(sha256(convert_to('central-default:'||coalesce(h.origin_event,h.id::text),'UTF8')),'hex'),
    pending_reason=null where id=h.id;
  insert into marketplace_inquiry(conversation,channel) values(h.id,'whatsapp') on conflict(conversation) do nothing;
  update message m set status='applied',next_attempt='infinity' from event e where e.conversation=h.id
    and (m.account,m.provider_event)=(e.account,e.provider_event) and m.status='pending' and m.next_attempt='infinity';
  -- An unsent assistant question must not reach a customer who now has a Staff owner.
  update marketplace_triage set state='suppressed',lease_until=null where conversation=h.id and state in ('queued','working');
  insert into audit(conversation,version,decision,actor) values(h.id,h.version,'central_default_inquiry_adopted',p_actor);
  insert into central_default_inquiry(conversation,agency,source) values(h.id,p_agency,p_source);
  -- Allocation bookkeeping starts fresh: the hold-phase retries are not the inquiry's.
  delete from central_default_recovery where conversation=h.id;
  return h.id;
end $$;

-- Move one held message thread into its customer's inquiry. Mirrors the reviewed Master resolution:
-- events are re-linked and the hold is closed.
create function lead_routing.central_default_merge(p_target bigint,p_hold bigint,p_actor text) returns void
language plpgsql set search_path = pg_catalog, lead_routing as $$
declare h conversation%rowtype; t conversation%rowtype;
begin
  select * into strict t from conversation where id=p_target and account='1316430438228100' and closed_at is null and kind='inquiry';
  select * into strict h from conversation where id=p_hold and account=t.account and peer_key=t.peer_key
    and closed_at is null and kind='clarification' and staff is null and id<>t.id for update;
  update marketplace_triage set state='suppressed',lease_until=null where conversation=h.id and state in ('queued','working');
  update marketplace_triage set conversation=t.id where conversation=h.id;
  update event set conversation=t.id where account=t.account and conversation=h.id;
  update message m set status='applied',next_attempt='infinity' from event e where e.conversation=t.id
    and (m.account,m.provider_event)=(e.account,e.provider_event) and m.status='pending' and m.next_attempt='infinity';
  update conversation set closed_at=clock_timestamp(),pending_reason='central_default_merged' where id=h.id;
  insert into audit(conversation,version,decision,actor) values(h.id,h.version,'central_default_hold_merged',p_actor);
end $$;

create function lead_routing.central_default_absorb(p_target bigint,p_account text,p_peer text,p_actor text) returns integer
language plpgsql set search_path = pg_catalog, lead_routing as $$
declare held record; ads boolean; moved integer:=0;
begin
  select r.unmapped_ads into ads from central_default_route r where r.account=p_account;
  for held in select h.id from conversation h where (h.account,h.peer_key)=(p_account,p_peer) and h.closed_at is null
      and h.kind='clarification' and h.pending_reason is distinct from 'customer_contact_preference' and h.id<>p_target
      order by h.id loop
    if central_default_adoptable(held.id,coalesce(ads,false),false) then
      perform central_default_merge(p_target,held.id,p_actor);
      moved:=moved+1;
    end if;
  end loop;
  if moved>0 then
    -- The owner's open inbox refreshes from this journal row.
    insert into audit(conversation,version,agency,staff,decision,actor)
      select c.id,c.version,c.agency,c.staff,'central_default_messages_merged',p_actor from conversation c where c.id=p_target;
  end if;
  return moved;
end $$;

-- Allocation for a default inquiry. A fault never undoes the stored inquiry or message: the inquiry waits
-- and the scheduled recovery owns the retries, the limit and the history.
create function lead_routing.central_default_allocate(p_id bigint,p_account text,p_actor text) returns void
language plpgsql set search_path = pg_catalog, lead_routing as $$
declare code text;
begin
  begin
    perform assign_pending(p_id,p_account);
  exception when others then
    get stacked diagnostics code=returned_sqlstate;
    insert into central_default_recovery as r(conversation,attempts,errors,state,next_at,last_error)
      values(p_id,1,1,'retry',clock_timestamp()+interval '1 minute',code)
      on conflict(conversation) do update set attempts=r.attempts+1,errors=r.errors+1,
        state=case when r.errors+1>=5 then 'failed' else 'retry' end,
        next_at=case when r.errors+1>=5 then null else clock_timestamp()+interval '1 minute' end,
        last_error=excluded.last_error,last_at=clock_timestamp();
    insert into central_default_log(conversation,action,outcome,detail,actor)
      values(p_id,'allocate','error',jsonb_build_object('sqlstate',code,'during','intake'),p_actor);
    -- The existing SLA rules read this reason, so a faulting allocation still alerts the supervisor.
    update conversation set pending_reason='no_eligible_agency_or_staff' where id=p_id and staff is null and pending_reason is null;
  end;
end $$;

create function lead_routing.central_default_open(p_account text,p_peer text,p_event text,p_agency text,p_actor text,p_source text)
returns bigint language plpgsql set search_path = pg_catalog, lead_routing as $$
declare first_hold bigint; target bigint;
begin
  select min(h.id) into first_hold from conversation h where (h.account,h.peer_key)=(p_account,p_peer) and h.closed_at is null
    and h.kind='clarification' and h.pending_reason is distinct from 'customer_contact_preference';
  if first_hold is null then
    insert into conversation(account,peer_key,kind,campaign,topic,inquiry_key,origin_event)
      values(p_account,p_peer,'inquiry','central-default','Central WhatsApp inquiry',
        encode(sha256(convert_to('central-default:'||p_event,'UTF8')),'hex'),p_event) returning id into target;
    insert into marketplace_inquiry(conversation,channel) values(target,'whatsapp');
    insert into audit(conversation,version,decision,actor) values(target,0,'central_default_inquiry_opened',p_actor);
    insert into central_default_inquiry(conversation,agency,source) values(target,p_agency,p_source);
  else
    target:=central_default_adopt(first_hold,p_agency,p_actor,case when p_source='new_contact' then 'adopted_hold' else p_source end);
    perform central_default_absorb(target,p_account,p_peer,p_actor);
  end if;
  perform central_default_allocate(target,p_account,p_actor);
  return target;
end $$;

-- Closes a first-contact lead that no Staff member has touched, so the customer's own choice can take its place.
-- The row is locked first: a Staff reply that commits at the same moment keeps the lead open.
create function lead_routing.central_default_supersede(p_id bigint,p_actor text) returns boolean
language plpgsql set search_path = pg_catalog, lead_routing as $$
declare c conversation%rowtype; context marketplace_inquiry%rowtype;
begin
  select * into c from conversation where id=p_id and closed_at is null and kind='inquiry' and campaign='central-default' for update;
  if not found then return false; end if;
  select * into context from marketplace_inquiry where conversation=c.id;
  if context.country is not null or context.work is not null
    or exists(select from marketplace_staff_reply r where r.conversation=c.id)
    or exists(select from send_attempt a where a.conversation=c.id)
    or exists(select from official_whatsapp_takeover t where t.conversation=c.id)
    or exists(select from official_wa_template_attempt w where w.conversation=c.id) then return false; end if;
  update marketplace_triage set state='suppressed',lease_until=null where conversation=c.id and state in ('queued','working');
  update conversation set closed_at=clock_timestamp() where id=c.id;
  insert into audit(conversation,version,agency,staff,decision,actor)
    values(c.id,c.version,c.agency,c.staff,'central_default_superseded_by_selection',p_actor);
  return true;
end $$;

-- Called by the Central WhatsApp intake while it holds the account cursor. Returns the conversation that
-- must receive this message, or null to leave the reviewed existing path untouched.
-- p_slot is the customer's catalogue selection (country, work, service, agency) when the message carries one.
create function lead_routing.central_default_target(p_account text,p_peer text,p_event text,p_content jsonb,p_slot text[]) returns bigint
language plpgsql set search_path = pg_catalog, lead_routing as $$
declare
  route central_default_route%rowtype; fallback text; chosen text; context marketplace_inquiry%rowtype;
  body text:=p_content->>'text'; kind text:=p_content->>'type'; quoted text:=p_content#>>'{routing,replyTo}';
  open_count integer; sole conversation%rowtype; mine boolean;
begin
  fallback:=central_default_agency(p_account);
  if fallback is null then return null; end if;
  select * into strict route from central_default_route where account=p_account;
  if central_default_campaign(p_content) then return null; end if;
  select count(*) into open_count from conversation c where (c.account,c.peer_key)=(p_account,p_peer)
    and c.closed_at is null and c.kind in ('inquiry','legacy');
  -- Several open inquiries: the owner is never guessed.
  if open_count>1 then return null; end if;
  if open_count=1 then
    select c.* into strict sole from conversation c where (c.account,c.peer_key)=(p_account,p_peer)
      and c.closed_at is null and c.kind in ('inquiry','legacy');
    -- Only the default agency's own WhatsApp inquiry is handled here. Every other owner keeps the existing path.
    mine:=sole.kind='inquiry' and exists(select from marketplace_inquiry i where (i.conversation,i.channel)=(sole.id,'whatsapp'))
      and coalesce(sole.agency,sole.preferred_agency,(select d.agency from central_default_inquiry d where d.conversation=sole.id))
        is not distinct from fallback;
  end if;

  if p_slot is not null then
    -- A catalogue selection from a customer whose only lead is the default agency's first-contact inquiry.
    if open_count<>1 or not mine or sole.campaign is distinct from 'central-default'
      or not exists(select from central_default_inquiry d where d.conversation=sole.id)
      or not exists(select from published_services s where (s.country,s.work)=(p_slot[1],p_slot[2])
        and (p_slot[3]='-' or s.id=p_slot[3])) then return null; end if;
    chosen:=nullif(p_slot[4],'-');
    if chosen is not null and not exists(select from marketplace_profile p where p.agency=chosen and p.published) then return null; end if;
    select * into strict context from marketplace_inquiry where conversation=sole.id;
    if chosen is null or chosen=fallback then
      if context.country is null and context.work is null then
        -- The selection completes the same lead. A second lead would leave every later message without an owner.
        update marketplace_inquiry set country=p_slot[1],work=p_slot[2],service=nullif(p_slot[3],'-'),requested_agency=chosen
          where conversation=sole.id;
        -- The hosted topic key, so a later selection of the same job meets the hosted confirmation rule.
        update conversation set topic=jsonb_build_array(p_slot[1],p_slot[2],nullif(p_slot[3],'-'))::text,
          preferred_agency=coalesce(chosen,preferred_agency) where id=sole.id;
        insert into inquiry_alias(account,peer_key,inquiry_key,conversation)
          values(p_account,p_peer,encode(sha256(convert_to(jsonb_build_array('marketplace',
            jsonb_build_array(p_slot[1],p_slot[2],nullif(p_slot[3],'-'))::text,chosen)::text,'UTF8')),'hex'),sole.id)
          on conflict(account,peer_key,inquiry_key) do update set conversation=excluded.conversation
            where exists(select from conversation o where o.id=inquiry_alias.conversation and o.closed_at is not null);
        insert into audit(conversation,version,agency,staff,decision,actor)
          values(sole.id,sole.version,sole.agency,sole.staff,'customer_supplied_inquiry_context','whatsapp_customer');
        return sole.id;
      elsif (context.country,context.work,context.service) is not distinct from (p_slot[1],p_slot[2],nullif(p_slot[3],'-')) then
        return sole.id;
      end if;
      -- A different job is a separate lead, opened by the hosted path.
      return null;
    end if;
    -- The customer now selects another agency. A first-contact lead that no Staff member has answered gives way to that choice.
    perform central_default_supersede(sole.id,'whatsapp_customer');
    return null;
  end if;

  if open_count=1 then
    if not mine then return null; end if;
    -- The customer names another agency in their own words. An unanswered first-contact lead gives way, and the
    -- hosted path holds the message for the named agency; an answered lead keeps the message with its owner.
    if kind='text' and quoted is null and central_default_names_other(body,fallback) and sole.campaign='central-default'
      and exists(select from central_default_inquiry d where d.conversation=sole.id) then
      if central_default_supersede(sole.id,'whatsapp_customer') then return null; end if;
      insert into audit(conversation,version,agency,staff,decision,actor)
        values(sole.id,sole.version,sole.agency,sole.staff,'central_default_other_agency_named','whatsapp_customer');
    end if;
    if quoted is not null then
      if ((p_content->'routing') - 'replyTo' - 'uncertain')<>'{}'::jsonb
        or (kind is distinct from 'reaction' and not central_default_own_reference(sole.id,p_account,quoted)) then return null; end if;
    elsif not central_default_plain(p_content,route.unmapped_ads,fallback) then return null; end if;
  elsif quoted is not null or not central_default_plain(p_content,route.unmapped_ads,fallback)
    or (kind='text' and mahmuda_legacy_preference(body) is not null)
    or central_default_names_other(body,fallback) then return null;
  end if;
  -- Any hold that is not itself an unspecified first contact keeps this customer in human review.
  if exists(select from conversation h where (h.account,h.peer_key)=(p_account,p_peer) and h.closed_at is null
      and h.kind='clarification' and h.pending_reason is distinct from 'customer_contact_preference'
      and not central_default_adoptable(h.id,route.unmapped_ads,false)) then return null; end if;
  if open_count=1 then
    perform central_default_absorb(sole.id,p_account,p_peer,'whatsapp_customer');
    return sole.id;
  end if;
  return central_default_open(p_account,p_peer,p_event,fallback,'whatsapp_customer','new_contact');
end $$;

-- Called by the intake after a message is stored. A default inquiry gets one automatic reply at most:
-- once an earlier assistant job exists, a later voice note, photo or reaction queues nothing.
create function lead_routing.central_default_saved(p_target bigint,p_event text) returns void
language sql set search_path = pg_catalog, lead_routing as $$
  update marketplace_triage t set state='suppressed',lease_until=null
  where t.conversation=p_target and t.provider_event=p_event and t.state in ('queued','working')
    and exists(select from central_default_inquiry d where d.conversation=p_target)
    and exists(select from marketplace_triage o where o.conversation=p_target and o.id<>t.id)
$$;

-- Called by the allocator for a Central WhatsApp inquiry with no customer-selected agency.
create function lead_routing.central_default_claim(p_id bigint,p_account text) returns text
language plpgsql set search_path = pg_catalog, lead_routing as $$
declare claimed text;
begin
  select d.agency into claimed from central_default_inquiry d where d.conversation=p_id;
  if found then return claimed; end if;
  claimed:=central_default_agency(p_account);
  if claimed is null then return null; end if;
  -- Only Central-lane inquiries opened since activation are claimed; a legacy-lane selection or an inquiry that
  -- waited before activation keeps the hosted allocation.
  if not exists(select from conversation c join marketplace_inquiry i on i.conversation=c.id
      join central_default_route r on r.account=c.account
      where c.id=p_id and i.created_at>=r.adopt_holds_since
        and exists(select from peer_lane l where (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central'))) then return null; end if;
  -- A customer who named another agency in their own words keeps the hosted allocation, unchanged by this package.
  if exists(select from event e join message m using(account,provider_event) where e.conversation=p_id
      and central_default_names_other(m.content->>'text',claimed)) then return null; end if;
  insert into central_default_inquiry(conversation,agency,source) values(p_id,claimed,'allocator');
  insert into audit(conversation,version,decision,actor)
    select c.id,c.version,'central_default_agency_applied',current_user from conversation c where c.id=p_id;
  return claimed;
end $$;

-- The owner can open the inquiry in main CHATS: signed origin, WhatsApp inquiry and a currently valid Staff directory membership.
create function lead_routing.central_default_inbox_ready(p_id bigint) returns boolean
language sql stable set search_path = pg_catalog, lead_routing as $$
  select exists(
    select from conversation c
    join marketplace_inquiry i on i.conversation=c.id and i.channel='whatsapp'
    join ingress_identity g on (g.account,g.provider_event,g.peer_key)=(c.account,c.origin_event,c.peer_key)
    join staff s on (s.agency,s.id)=(c.agency,c.staff)
    join agency a on a.id=c.agency
    where c.id=p_id and c.account='1316430438228100' and c.kind='inquiry' and c.staff is not null
      and s.staff_role='Staff' and s.active and not s.suspended and s.lead_permission
      and s.membership_verified_until>statement_timestamp()
      and a.approved and a.connection_verified_until>statement_timestamp()
      and exists(select from marketplace_directory_staff() m where (m.agency,m.staff,m.subject)=(s.agency,s.id,s.auth_user_id))
  )
$$;

-- One status per stage for a provider event, read from the existing ledgers. The provider id itself is
-- never returned, because a WhatsApp message id embeds the customer's number: only its digest is shown.
create function lead_routing.central_default_trace(p_event text) returns jsonb
language sql stable set search_path = pg_catalog, lead_routing as $$
  with k as (select '1316430438228100'::text as account,
      sha256(convert_to(jsonb_build_array('whatsapp','1316430438228100','message',p_event)::text,'UTF8')) as signed_key),
  i as (select g.peer_key from ingress_identity g,k where (g.account,g.provider_event)=(k.account,p_event)),
  q as (select s.* from marketplace_signed_event s,k where s.event_key=k.signed_key),
  h as (select x.envelope->>'reason' as reason from marketplace_identity_hold x,k
    where (x.account,x.provider_event,x.kind)=(k.account,p_event,'message')),
  m as (select msg.occurred_at from message msg,k where (msg.account,msg.provider_event)=(k.account,p_event)),
  c as (select conv.* from event e join conversation conv on conv.id=e.conversation,k where (e.account,e.provider_event)=(k.account,p_event))
  select jsonb_build_object(
    'event',(select encode(k.signed_key,'hex') from k),
    'receive',case when exists(select from i) or exists(select from q) or exists(select from h) then 'received' else 'not_recorded' end,
    'persist',case when exists(select from m) then 'stored'
      when exists(select from h) then 'held_for_identity_review'
      when exists(select from q where conflict_at is not null) then 'conflict_quarantined'
      when exists(select from q where failed_at is not null) then 'failed'
      when exists(select from q where next_at is not null) then 'retry_scheduled'
      when exists(select from i) then 'legacy_lane' else 'not_recorded' end,
    'deduplicate',case when exists(select from q where conflict_at is not null) then 'conflicting_redelivery'
      when exists(select from m) then 'single_record' else 'not_applicable' end,
    'route',(select case when c.kind='inquiry' and exists(select from central_default_inquiry d where d.conversation=c.id) then 'default_agency'
      when c.kind='clarification' and c.pending_reason='central_default_merged' then 'merged_into_inquiry'
      when c.kind='clarification' and c.closed_at is not null then 'review_closed'
      when c.kind='clarification' then 'human_review:'||coalesce(c.pending_reason,'unspecified') else c.kind end from c),
    'assign',(select case when c.staff is not null then 'assigned'
      when c.kind='inquiry' and exists(select from central_default_recovery r where r.conversation=c.id and r.state='failed') then 'parked_after_faults'
      when c.kind='inquiry' then 'waiting:'||coalesce(c.pending_reason,'unassigned') else 'not_applicable' end from c),
    'inbox',(select case when c.staff is null then 'not_applicable' when c.closed_at is not null then 'closed'
      when not central_default_inbox_ready(c.id) then 'owner_access_unavailable'
      when exists(select from conversation held where (held.account,held.peer_key)=(c.account,c.peer_key) and held.closed_at is null
        and held.kind='clarification' and held.pending_reason is distinct from 'customer_contact_preference') then 'visible_reply_blocked_by_hold'
      else 'visible_to_owner' end from c),
    'conversation',(select c.id from c),'agency',(select c.agency from c),'staff',(select c.staff from c),
    'version',(select c.version from c),'occurredAt',(select m.occurred_at from m),
    'assignedAt',(select min(a.created_at) from audit a join c on c.id=a.conversation where a.decision='assign' and a.version=c.version),
    'retry',(select jsonb_build_object('attempts',q.total_attempts,'nextAt',q.next_at,'failedAt',q.failed_at,'diagnostic',q.diagnostic) from q))
$$;

-- Scheduled every minute. Re-runs the reviewed allocator for the default agency's waiting inquiries, adopts
-- unspecified first contacts that were held, and merges held messages into the customer's own default inquiry.
-- Never touches another agency's inquiry. An idle minute takes no routing lock.
create function lead_routing.central_default_recover(p_limit integer default 25) returns jsonb
language plpgsql set search_path = pg_catalog, lead_routing as $$
declare
  acct constant text:='1316430438228100'; route central_default_route%rowtype; fallback text;
  waiting_ids bigint[]; hold_peers text[]; item bigint; peer text; prior central_default_recovery%rowtype;
  assigned integer:=0; waiting integer:=0; failed integer:=0; adopted integer:=0; merged integer:=0; moved integer;
  owner text; code text; tries integer; faults integer; target bigint; first_hold bigint; open_count integer; sole conversation%rowtype;
begin
  if p_limit is null or p_limit not between 1 and 200 then raise exception 'Invalid recovery batch' using errcode='22023'; end if;
  if not pg_try_advisory_xact_lock(hashtextextended('lead_routing.central_default_recover',0)) then
    return jsonb_build_object('busy',true); end if;
  select * into route from central_default_route where account=acct;
  if not found then return jsonb_build_object('configured',false); end if;
  if not exists(select from marketplace_write_control where singleton and enabled) then return jsonb_build_object('paused',true); end if;
  fallback:=central_default_agency(acct);

  -- Candidates are read before the routing lock. Each one is checked again under the lock before it is changed.
  select array_agg(x.id order by x.due,x.id) into waiting_ids from (
    select c.id,coalesce(r.next_at,'-infinity'::timestamptz) as due
    from conversation c join marketplace_inquiry i on i.conversation=c.id and i.channel='whatsapp'
    left join central_default_inquiry d on d.conversation=c.id
    left join central_default_recovery r on r.conversation=c.id
    where c.account=acct and c.closed_at is null and c.kind='inquiry' and c.staff is null
      -- A claim is served even while the route is paused. An inquiry that waited before activation is not swept in.
      and (d.conversation is not null or (route.enabled and fallback is not null and i.created_at>=route.adopt_holds_since
        and exists(select from peer_lane l where (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central'))
        and (c.preferred_agency=fallback or (c.preferred_agency is null and i.requested_agency is null))))
      and coalesce(r.state,'retry')='retry' and coalesce(r.next_at,'-infinity'::timestamptz)<=clock_timestamp()
    order by 2,1 limit p_limit) x;
  if route.enabled and fallback is not null then
    select array_agg(x.peer_key order by x.first_hold) into hold_peers from (
      select h.peer_key,min(h.id) as first_hold
      from conversation h
      where h.account=acct and h.closed_at is null and h.kind='clarification'
        and h.pending_reason is distinct from 'customer_contact_preference'
        and exists(select from peer_lane l where (l.account,l.peer_key,l.lane)=(h.account,h.peer_key,'central'))
      group by h.peer_key
      -- Only customers this run can act on are selected, so one that it cannot help never crowds out another.
      having not bool_or(exists(select from central_default_recovery r where r.conversation=h.id
          and (r.state='failed' or r.next_at>clock_timestamp())))
        and case (select count(*) from conversation o where (o.account,o.peer_key)=(acct,h.peer_key)
            and o.closed_at is null and o.kind in ('inquiry','legacy'))
          when 0 then bool_and(central_default_adoptable(h.id,route.unmapped_ads,false))
            and bool_or(central_default_adoptable(h.id,route.unmapped_ads,true))
            and min((select min(a.created_at) from audit a where a.conversation=h.id))>=route.adopt_holds_since
          when 1 then bool_or(central_default_adoptable(h.id,route.unmapped_ads,false))
            and exists(select from conversation o join marketplace_inquiry i on i.conversation=o.id and i.channel='whatsapp'
              where (o.account,o.peer_key)=(acct,h.peer_key) and o.closed_at is null and o.kind='inquiry'
                and coalesce(o.agency,o.preferred_agency,(select d.agency from central_default_inquiry d where d.conversation=o.id))=fallback)
          else false end
      order by 2 limit p_limit) x;
  end if;
  if waiting_ids is null and hold_peers is null then
    return jsonb_build_object('assigned',0,'waiting',0,'failed',0,'adopted',0,'merged',0);
  end if;

  -- Same order as intake, allocation and review: every routing decision for this number serializes here.
  insert into lead_routing.cursor(account) values(acct) on conflict do nothing;
  perform from lead_routing.cursor where account=acct for update;
  -- The route may have been paused or removed while this run waited for the lock.
  select * into route from central_default_route where account=acct;
  fallback:=central_default_agency(acct);
  if not found or not route.enabled or fallback is null then hold_peers:=null; end if;

  foreach item in array coalesce(waiting_ids,'{}'::bigint[]) loop
    if not exists(select from conversation c where c.id=item and c.account=acct and c.closed_at is null
        and c.kind='inquiry' and c.staff is null) then continue; end if;
    select * into prior from central_default_recovery where conversation=item;
    if found and (prior.state<>'retry' or prior.next_at>clock_timestamp()) then continue; end if;
    code:=null; owner:=null;
    begin
      perform assign_pending(item,acct);
      select c.staff into owner from conversation c where c.id=item;
    exception when others then
      get stacked diagnostics code=returned_sqlstate;
    end;
    tries:=coalesce(prior.attempts,0)+1;
    if code is not null then
      faults:=coalesce(prior.errors,0)+1;
      insert into central_default_recovery as r(conversation,attempts,errors,state,next_at,last_error)
        values(item,tries,faults,case when faults>=5 then 'failed' else 'retry' end,
          case when faults>=5 then null else clock_timestamp()+interval '5 minutes' end,code)
        on conflict(conversation) do update set attempts=excluded.attempts,errors=excluded.errors,state=excluded.state,
          next_at=excluded.next_at,last_error=excluded.last_error,last_at=clock_timestamp();
      insert into central_default_log(conversation,action,outcome,detail,actor)
        values(item,'allocate',case when faults>=5 then 'failed' else 'error' end,
          jsonb_build_object('attempt',tries,'errors',faults,'sqlstate',code),'central_default_recovery');
      if faults>=5 then failed:=failed+1; end if;
    elsif owner is not null then
      insert into central_default_recovery as r(conversation,attempts,errors,state,next_at)
        values(item,tries,0,'assigned',null)
        on conflict(conversation) do update set attempts=excluded.attempts,errors=0,state='assigned',next_at=null,
          last_error=null,last_at=clock_timestamp();
      insert into central_default_log(conversation,action,outcome,detail,actor)
        values(item,'allocate','assigned',jsonb_build_object('attempt',tries),'central_default_recovery');
      assigned:=assigned+1;
    else
      -- No eligible Staff is a wait, not a fault: keep retrying, quickly at first and then every fifteen minutes.
      insert into central_default_recovery as r(conversation,attempts,errors,state,next_at)
        values(item,tries,0,'retry',clock_timestamp()+case when tries<=3 then interval '1 minute'
          when tries<=6 then interval '5 minutes' else interval '15 minutes' end)
        on conflict(conversation) do update set attempts=excluded.attempts,errors=0,state='retry',next_at=excluded.next_at,
          last_error=null,last_at=clock_timestamp();
      if tries in (1,4,7) or tries%50=0 then
        insert into central_default_log(conversation,action,outcome,detail,actor)
          values(item,'allocate','waiting_for_staff',jsonb_build_object('attempt',tries),'central_default_recovery');
      end if;
      waiting:=waiting+1;
    end if;
  end loop;

  foreach peer in array coalesce(hold_peers,'{}'::text[]) loop
    select min(h.id) into first_hold from conversation h where (h.account,h.peer_key)=(acct,peer) and h.closed_at is null
      and h.kind='clarification' and h.pending_reason is distinct from 'customer_contact_preference';
    if first_hold is null then continue; end if;
    code:=null; target:=null; moved:=0;
    begin
      select count(*) into open_count from conversation c where (c.account,c.peer_key)=(acct,peer)
        and c.closed_at is null and c.kind in ('inquiry','legacy');
      if open_count=0 then
        if not exists(select from conversation h where (h.account,h.peer_key)=(acct,peer) and h.closed_at is null
            and h.kind='clarification' and h.pending_reason is distinct from 'customer_contact_preference'
            and not central_default_adoptable(h.id,route.unmapped_ads,false))
          and exists(select from conversation h where (h.account,h.peer_key)=(acct,peer) and h.closed_at is null
            and h.kind='clarification' and central_default_adoptable(h.id,route.unmapped_ads,true)) then
          target:=central_default_open(acct,peer,
            (select coalesce(h.origin_event,h.id::text) from conversation h where h.id=first_hold),
            fallback,'central_default_recovery','recovery');
        end if;
      elsif open_count=1 then
        select c.* into strict sole from conversation c where (c.account,c.peer_key)=(acct,peer)
          and c.closed_at is null and c.kind in ('inquiry','legacy');
        if sole.kind='inquiry' and exists(select from marketplace_inquiry i where (i.conversation,i.channel)=(sole.id,'whatsapp'))
          and coalesce(sole.agency,sole.preferred_agency,(select d.agency from central_default_inquiry d where d.conversation=sole.id))
            is not distinct from fallback then
          moved:=central_default_absorb(sole.id,acct,peer,'central_default_recovery');
          if moved>0 then target:=sole.id; end if;
        end if;
      end if;
    exception when others then
      get stacked diagnostics code=returned_sqlstate; target:=null; moved:=0;
    end;
    if code is not null then
      -- A persistent fault parks this customer's holds after five tries instead of failing every minute.
      insert into central_default_recovery as r(conversation,attempts,errors,state,next_at,last_error)
        values(first_hold,1,1,'retry',clock_timestamp()+interval '5 minutes',code)
        on conflict(conversation) do update set attempts=r.attempts+1,errors=r.errors+1,
          state=case when r.errors+1>=5 then 'failed' else 'retry' end,
          next_at=case when r.errors+1>=5 then null else clock_timestamp()+interval '5 minutes' end,
          last_error=excluded.last_error,last_at=clock_timestamp();
      insert into central_default_log(conversation,action,outcome,detail,actor)
        values(first_hold,'adopt_hold','error',jsonb_build_object('sqlstate',code),'central_default_recovery');
      if exists(select from central_default_recovery r where r.conversation=first_hold and r.state='failed') then failed:=failed+1; end if;
    elsif target is not null then
      insert into central_default_log(conversation,action,outcome,detail,actor)
        select c.id,case when moved>0 then 'merge_hold' else 'adopt_hold' end,
          case when c.staff is null then 'waiting_for_staff' else 'assigned' end,
          jsonb_build_object('hold',first_hold,'merged',moved),'central_default_recovery' from conversation c where c.id=target;
      if moved>0 then merged:=merged+moved; else adopted:=adopted+1; end if;
    end if;
  end loop;
  return jsonb_build_object('assigned',assigned,'waiting',waiting,'failed',failed,'adopted',adopted,'merged',merged);
end $$;

-- Master view of the pipeline: counts, the items that need a person, the 20 newest inbound stage traces and
-- the newest recovery history. No message text, no customer number and no provider message id.
create function public.app_central_default_monitor(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, lead_routing as $$
declare acct constant text:='1316430438228100'; ads boolean; result jsonb;
begin
  perform require_marketplace_master(p_org);
  select coalesce(r.unmapped_ads,false) into ads from central_default_route r where r.account=acct;
  select jsonb_build_object(
    'asOf',statement_timestamp(),
    'route',(select jsonb_build_object('agency',r.agency,'enabled',r.enabled,'effectiveAgency',central_default_agency(acct),
      'unmappedAds',r.unmapped_ads,'adoptHoldsSince',r.adopt_holds_since,'changedAt',r.changed_at,
      'receivingStaff',(select count(*) from marketplace_receiving_directory_staff() s where s.agency=r.agency))
      from central_default_route r where r.account=acct),
    'inquiries',(select jsonb_build_object('claimed',count(*),'assigned',count(*) filter(where c.staff is not null),
      'waiting',count(*) filter(where c.staff is null and c.closed_at is null),
      'ownerAccessUnavailable',count(*) filter(where c.staff is not null and c.closed_at is null and not central_default_inbox_ready(c.id)))
      from central_default_inquiry d join conversation c on c.id=d.conversation),
    'recovery',(select jsonb_build_object('retrying',count(*) filter(where r.state='retry'),'failed',count(*) filter(where r.state='failed'))
      from central_default_recovery r join conversation c on c.id=r.conversation where c.closed_at is null and c.staff is null),
    'review',(select jsonb_build_object('holds',count(*),'adoptable',count(*) filter(where central_default_adoptable(h.id,coalesce(ads,false),true)))
      from conversation h where h.account=acct and h.closed_at is null and h.kind='clarification' and central_default_hold(h.id)),
    'ingress',(select jsonb_build_object('retryScheduled',count(*) filter(where s.next_at is not null and s.failed_at is null and s.conflict_at is null),
      'failed',count(*) filter(where s.failed_at is not null),'conflicts',count(*) filter(where s.conflict_at is not null))
      from marketplace_signed_event s where s.channel='whatsapp' and s.kind='message'),
    'identityHolds',(select count(*) from marketplace_identity_hold x where x.account=acct and x.kind='message'),
    -- What a person has to look at, with the ids the override needs. Fifty of each at most.
    'attention',jsonb_build_object(
      'waiting',coalesce((select jsonb_agg(x) from (select jsonb_build_object('inquiry',c.id::text,'reason',c.pending_reason,
          'state',coalesce(r.state,'retry'),'attempts',coalesce(r.attempts,0),'lastError',r.last_error) x
        from central_default_inquiry d join conversation c on c.id=d.conversation
        left join central_default_recovery r on r.conversation=c.id
        where c.staff is null and c.closed_at is null order by c.id limit 50) w),'[]'::jsonb),
      'holds',coalesce((select jsonb_agg(x) from (select jsonb_build_object('hold',h.id::text,'reason',h.pending_reason,
          'adoptable',central_default_adoptable(h.id,coalesce(ads,false),true),
          'openInquiries',(select coalesce(jsonb_agg(o.id::text order by o.id),'[]'::jsonb) from conversation o
            where (o.account,o.peer_key)=(h.account,h.peer_key) and o.closed_at is null and o.kind='inquiry')) x
        from conversation h where h.account=acct and h.closed_at is null and h.kind='clarification' and central_default_hold(h.id) order by h.id limit 50) w),'[]'::jsonb),
      'failedInbound',coalesce((select jsonb_agg(x) from (select jsonb_build_object('event',encode(s.event_key,'hex'),
          'failedAt',s.failed_at,'diagnostic',s.diagnostic,'replayable',s.args is not null and s.conflict_at is null and s.result is null) x
        from marketplace_signed_event s where s.channel='whatsapp' and s.kind='message' and s.failed_at is not null and s.result is null
        order by s.failed_at desc limit 50) w),'[]'::jsonb)),
    'recent',coalesce((select jsonb_agg(central_default_trace(e.provider_event) order by e.occurred_at desc,e.provider_event desc)
      from (select m.provider_event,m.occurred_at from message m where m.account=acct and m.provider_event !~ '^(web|fb):'
        order by m.occurred_at desc,m.provider_event desc limit 20) e),'[]'::jsonb),
    'history',coalesce((select jsonb_agg(jsonb_build_object('at',l.at,'conversation',l.conversation::text,'action',l.action,
      'outcome',l.outcome,'detail',l.detail - 'note' - 'result','actor',l.actor) order by l.id desc)
      from (select * from central_default_log order by id desc limit 30) l),'[]'::jsonb)
  ) into result;
  return result;
end $$;

-- Master-only manual override. Each request is recorded once and replays its recorded result.
--   retry    re-run the allocator now for a waiting or parked WhatsApp inquiry
--   adopt    confirm that a held first contact belongs to the default agency
--   attach   put a held message into the open WhatsApp inquiry of the same customer named in p_target
--   dismiss  close a held message that must not be routed, releasing the customer's other conversation
--   replay   re-submit a failed stored inbound event, named by the event key the monitor shows
-- A hold in which the customer chose another agency, a consent case, and a website or Messenger thread are never accepted.
create function public.app_central_default_override(p_org uuid,p_request uuid,p_action text,p_id bigint,p_target bigint,p_event text,p_note text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, lead_routing as $$
declare
  actor uuid; acct constant text:='1316430438228100'; c conversation%rowtype; sole conversation%rowtype; goal conversation%rowtype;
  prior central_default_log%rowtype; item marketplace_signed_event%rowtype; a jsonb; owner_agency text;
  fallback text; target bigint; open_count integer; outcome text; result jsonb;
begin
  perform require_marketplace_master(p_org);
  actor:=auth.uid();
  perform require_marketplace_writes();
  if p_request is null or p_action is null or p_action not in ('retry','adopt','attach','dismiss','replay')
    or (p_action='replay')<>(p_event is not null) or (p_action='replay')<>(p_id is null) or p_id<=0
    or (p_action='attach')<>(p_target is not null) or p_target<=0 or p_target=p_id
    or p_event !~ '^[0-9a-f]{64}$' or p_note is null or length(btrim(p_note)) not between 3 and 500
    then raise exception 'INVALID_OVERRIDE' using errcode='22023'; end if;
  if p_action='replay' then
    -- Keep the recovery worker's order: stored event, then customer, then the routing cursor. Never wait for the event row.
    begin
      select * into item from marketplace_signed_event where event_key=decode(p_event,'hex') for update nowait;
    exception when lock_not_available then
      raise exception 'OVERRIDE_BUSY' using errcode='55P03';
    end;
    if not found or item.channel<>'whatsapp' or item.kind<>'message' or item.result is not null or item.args is null
      or item.conflict_at is not null or item.failed_at is null or item.args->>'p_account' is distinct from acct
      or item.fingerprint<>sha256(convert_to(item.args::text,'UTF8'))
      or item.event_key<>sha256(convert_to(jsonb_build_array('whatsapp',acct,'message',item.args->>'p_event')::text,'UTF8'))
      or not exists(select from peer_lane l where l.account=acct and l.recipient=item.args->>'p_recipient' and l.lane='central')
      or not exists(select from ai_private.channels ch where ch.channel='whatsapp' and ch.account_id=acct and ch.enabled
        and ch.verified_at is not null and ch.webhook_verified_at is not null)
      -- Never behind a later message of the same customer: the hosted recovery refuses that order too.
      or exists(select from message m join ingress_identity g using(account,provider_event)
        where m.account=acct and g.peer_key=encode(sha256(convert_to(item.args->>'p_recipient','UTF8')),'hex')
          and m.occurred_at>=(item.args->>'p_at')::timestamptz and m.provider_event<>item.args->>'p_event') then
      -- A request that already ran is answered from its record below; anything else has changed.
      if not exists(select from central_default_log l where l.request_id=p_request) then
        raise exception 'OVERRIDE_STATE_CHANGED' using errcode='55000'; end if;
    elsif not pg_try_advisory_xact_lock(hashtextextended(acct||':'||
        encode(sha256(convert_to(item.args->>'p_recipient','UTF8')),'hex'),1)) then
      raise exception 'OVERRIDE_BUSY' using errcode='55P03';
    end if;
  end if;
  insert into lead_routing.cursor(account) values(acct) on conflict do nothing;
  perform from lead_routing.cursor where account=acct for update;
  select * into prior from central_default_log where request_id=p_request;
  if found then
    if (prior.actor,prior.action,prior.conversation,prior.detail->>'target',prior.detail->>'event')
      is distinct from (actor::text,'override_'||p_action,p_id,p_target::text,p_event)
      then raise exception 'OVERRIDE_REQUEST_CONFLICT' using errcode='23505'; end if;
    return prior.detail->'result';
  end if;
  fallback:=central_default_agency(acct);
  if p_action='replay' then
    a:=item.args;
    outcome:=public.app_marketplace_whatsapp(a->>'p_account',a->>'p_event',a->>'p_recipient',(a->>'p_at')::timestamptz,a->'p_content');
    if outcome is distinct from 'central' then raise exception 'REPLAY_NOT_ACCEPTED' using errcode='55000'; end if;
    update marketplace_signed_event set result='central',args=null,next_at=null,failed_at=null,diagnostic=null,
      attempts=attempts+1,total_attempts=total_attempts+1 where event_key=item.event_key;
    select e.conversation into strict target from event e where (e.account,e.provider_event)=(acct,a->>'p_event');
  else
    select * into c from conversation where id=p_id and account=acct and closed_at is null for update;
    if not found or c.staff is not null then raise exception 'OVERRIDE_STATE_CHANGED' using errcode='55000'; end if;
    if p_action='retry' then
      if c.kind<>'inquiry' or not exists(select from marketplace_inquiry i where (i.conversation,i.channel)=(c.id,'whatsapp'))
        then raise exception 'OVERRIDE_NOT_ALLOWED' using errcode='55000'; end if;
      -- Only an inquiry the default route serves: a claim, the default agency chosen, or unspecified since activation.
      if not exists(select from central_default_inquiry d where d.conversation=c.id) and c.preferred_agency is distinct from fallback
        and not (c.preferred_agency is null and fallback is not null and exists(select from marketplace_inquiry i join central_default_route r on r.account=acct
          where i.conversation=c.id and i.requested_agency is null and i.created_at>=r.adopt_holds_since))
        then raise exception 'OVERRIDE_NOT_ALLOWED' using errcode='55000'; end if;
      update central_default_recovery set state='retry',errors=0,next_at=null,last_error=null,last_at=clock_timestamp()
        where conversation=c.id;
      perform assign_pending(c.id,acct);
      target:=c.id;
    else
      -- Every hold action is limited to a WhatsApp hold on the Central lane that records no customer decision.
      if not central_default_hold(c.id)
        or c.pending_reason in ('customer_consent_review_required','confirm_new_inquiry_or_change_of_preference')
        or exists(select from marketplace_inquiry i where i.conversation=c.id and i.requested_agency is not null)
        then raise exception 'OVERRIDE_NOT_ALLOWED' using errcode='55000'; end if;
      -- A hold in which the customer or the assistant recorded another agency is that agency's to review.
      if fallback is not null and (central_default_names_hold_other(c.id,fallback)
          or exists(select from marketplace_triage t where t.conversation=c.id and t.intake_agency is not null and t.intake_agency is distinct from fallback))
        then raise exception 'OVERRIDE_NOT_ALLOWED' using errcode='55000'; end if;
      if p_action='dismiss' then
        update marketplace_triage set state='suppressed',lease_until=null where conversation=c.id and state in ('queued','working');
        update conversation set closed_at=clock_timestamp() where id=c.id;
        target:=c.id;
      else
        select count(*) into open_count from conversation o where (o.account,o.peer_key)=(acct,c.peer_key)
          and o.closed_at is null and o.kind in ('inquiry','legacy');
        if p_action='attach' then
          select * into goal from conversation o where o.id=p_target and (o.account,o.peer_key)=(acct,c.peer_key)
            and o.closed_at is null and o.kind='inquiry'
            and exists(select from marketplace_inquiry i where (i.conversation,i.channel)=(o.id,'whatsapp')) for update;
          if not found then raise exception 'OVERRIDE_NOT_ALLOWED' using errcode='55000'; end if;
        elsif open_count=1 then
          select o.* into strict goal from conversation o where (o.account,o.peer_key)=(acct,c.peer_key)
            and o.closed_at is null and o.kind in ('inquiry','legacy');
          if goal.kind<>'inquiry' or not exists(select from marketplace_inquiry i where (i.conversation,i.channel)=(goal.id,'whatsapp'))
            or coalesce(goal.agency,goal.preferred_agency,(select d.agency from central_default_inquiry d where d.conversation=goal.id))
              is distinct from fallback then raise exception 'OVERRIDE_NOT_ALLOWED' using errcode='55000'; end if;
        elsif open_count<>0 or fallback is null then
          raise exception 'OVERRIDE_NOT_ALLOWED' using errcode='55000';
        end if;
        -- The inbox that would receive the message. The Master may accept content the automatic rule holds,
        -- never a message in which the customer or the assistant recorded a different agency.
        owner_agency:=case when goal.id is null then fallback else coalesce(goal.agency,goal.preferred_agency,
          (select d.agency from central_default_inquiry d where d.conversation=goal.id)) end;
        if owner_agency is null or central_default_names_hold_other(c.id,owner_agency)
          or central_default_references_other(c.id,owner_agency)
          or exists(select from marketplace_triage t where t.conversation=c.id and t.intake_agency is not null
            and t.intake_agency is distinct from owner_agency)
          or exists(select from marketplace_contact_link l join conversation linked on linked.id=l.conversation
            where (l.account,l.wa_peer)=(acct,c.peer_key) and linked.closed_at is null)
          then raise exception 'OVERRIDE_NOT_ALLOWED' using errcode='55000'; end if;
        if goal.id is null then
          target:=central_default_adopt(c.id,fallback,actor::text,'override');
          perform central_default_absorb(target,acct,c.peer_key,actor::text);
          perform central_default_allocate(target,acct,actor::text);
        else
          perform central_default_merge(goal.id,c.id,actor::text);
          -- Other harmless holds of this customer follow into the default agency's inquiry. Another agency's inquiry takes only the named one.
          if owner_agency is not distinct from fallback then perform central_default_absorb(goal.id,acct,c.peer_key,actor::text); end if;
          target:=goal.id;
        end if;
      end if;
    end if;
  end if;
  select jsonb_build_object('lead',o.id::text,'version',o.version::text,'state',case when o.closed_at is not null then 'closed'
    when o.staff is not null then 'assigned' else coalesce(o.pending_reason,'unassigned') end)
    into strict result from conversation o where o.id=target;
  insert into audit(conversation,version,agency,staff,decision,actor)
    select o.id,o.version,o.agency,o.staff,'central_default_override_'||p_action,actor::text from conversation o where o.id=target;
  insert into central_default_log(request_id,conversation,action,outcome,detail,actor)
    values(p_request,p_id,'override_'||p_action,result->>'state',
      jsonb_build_object('note',btrim(p_note),'event',p_event,'target',p_target::text,'lead',target::text,'result',result),actor::text);
  return result;
end $$;

revoke all on function lead_routing.central_default_agency(text),lead_routing.central_default_named(text),
  lead_routing.central_default_names_other(text,text),lead_routing.central_default_plain(jsonb,boolean,text),
  lead_routing.central_default_campaign(jsonb),lead_routing.central_default_own_reference(bigint,text,text),
  lead_routing.central_default_references_other(bigint,text),lead_routing.central_default_names_hold_other(bigint,text),
  lead_routing.central_default_supersede(bigint,text),lead_routing.central_default_hold(bigint),lead_routing.central_default_adoptable(bigint,boolean,boolean),
  lead_routing.central_default_adopt(bigint,text,text,text),lead_routing.central_default_merge(bigint,bigint,text),
  lead_routing.central_default_absorb(bigint,text,text,text),lead_routing.central_default_allocate(bigint,text,text),
  lead_routing.central_default_open(text,text,text,text,text,text),
  lead_routing.central_default_target(text,text,text,jsonb,text[]),lead_routing.central_default_saved(bigint,text),
  lead_routing.central_default_claim(bigint,text),lead_routing.central_default_inbox_ready(bigint),
  lead_routing.central_default_trace(text),lead_routing.central_default_recover(integer) from public,anon,authenticated,service_role;
revoke all on function public.app_central_default_monitor(uuid),
  public.app_central_default_override(uuid,uuid,text,bigint,bigint,text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_central_default_monitor(uuid),
  public.app_central_default_override(uuid,uuid,text,bigint,bigint,text,text) to authenticated;

do $install$
declare source text; needle text;
begin
  -- Each anchor is counted in the pinned definition before it is replaced.
  source:=pg_get_functiondef('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)'::regprocedure);
  needle:=$old$    if slot is not null then
      begin$old$;
  if (length(source)-length(replace(source,needle,'')))/length(needle)<>1 then raise exception 'Unexpected anchor: intake selection'; end if;
  source:=replace(source,needle,$new$    target:=lead_routing.central_default_target(p_account,peer,p_event,p_content,slot);
    if target is not null then null;
    elsif slot is not null then
      begin$new$);
  needle:=$old$  else perform lead_routing.marketplace_save(target,p_event,p_at,p_content); end if;$old$;
  if (length(source)-length(replace(source,needle,'')))/length(needle)<>1 then raise exception 'Unexpected anchor: intake save'; end if;
  source:=replace(source,needle,$new$  else perform lead_routing.marketplace_save(target,p_event,p_at,p_content);
    perform lead_routing.central_default_saved(target,p_event); end if;$new$);
  if md5(source)<>'e406f5d3bb4f82d146adb1c8d5dd5a94' then raise exception 'Unexpected replacement: app_marketplace_whatsapp'; end if;
  execute source;

  source:=pg_get_functiondef('lead_routing.assign_pending(bigint,text)'::regprocedure);
  needle:=$old$picked record; reason text;$old$;
  if (length(source)-length(replace(source,needle,'')))/length(needle)<>1 then raise exception 'Unexpected anchor: allocator variables'; end if;
  source:=replace(source,needle,$new$picked record; reason text; fallback text;$new$);
  needle:=$old$  perform lead_routing.refresh_marketplace_directory(false);$old$;
  if (length(source)-length(replace(source,needle,'')))/length(needle)<>1 then raise exception 'Unexpected anchor: allocator directory'; end if;
  source:=replace(source,needle,$new$  -- A Central WhatsApp inquiry with no customer-selected agency belongs to the configured default agency.
  if inquiry.preferred_agency is null and context.channel='whatsapp' and context.requested_agency is null then
    fallback:=lead_routing.central_default_claim(p_id,p_account);
  end if;
  perform lead_routing.refresh_marketplace_directory(false);$new$);
  needle:=$old$        and (inquiry.preferred_agency is null or a.id=inquiry.preferred_agency)
        and exists (select from public_offers offer where offer.agency=a.id$old$;
  if (length(source)-length(replace(source,needle,'')))/length(needle)<>1 then raise exception 'Unexpected anchor: allocator agency'; end if;
  source:=replace(source,needle,$new$        and (inquiry.preferred_agency is null or a.id=inquiry.preferred_agency) and (fallback is null or a.id=fallback)
        and (fallback is not null or exists (select from public_offers offer where offer.agency=a.id$new$);
  needle:=$old$            and (context.work is null or offer.work=context.work))))
        and s.staff_role='Staff'$old$;
  if (length(source)-length(replace(source,needle,'')))/length(needle)<>1 then raise exception 'Unexpected anchor: allocator offers'; end if;
  source:=replace(source,needle,$new$            and (context.work is null or offer.work=context.work)))))
        and s.staff_role='Staff'$new$);
  needle:=$old$      if inquiry.preferred_agency is null then update lead_routing.cursor set last_agency=picked.agency$old$;
  if (length(source)-length(replace(source,needle,'')))/length(needle)<>1 then raise exception 'Unexpected anchor: allocator rotation'; end if;
  source:=replace(source,needle,$new$      if inquiry.preferred_agency is null and fallback is null then update lead_routing.cursor set last_agency=picked.agency$new$);
  if md5(source)<>'a26f4d58909dc5e510c536e108e1b1da' then raise exception 'Unexpected replacement: assign_pending'; end if;
  execute source;

  source:=pg_get_functiondef('lead_routing.marketplace_operating_threads(text,bigint)'::regprocedure);
  needle:=$old$coalesce(c.agency,c.preferred_agency,i.requested_agency)$old$;
  if (length(source)-length(replace(source,needle,'')))/length(needle)<>2 then raise exception 'Unexpected anchor: operating threads'; end if;
  source:=replace(source,needle,$new$coalesce(c.agency,c.preferred_agency,i.requested_agency,(select d.agency from lead_routing.central_default_inquiry d where d.conversation=c.id))$new$);
  if md5(source)<>'41097f8307def28c07bc3fa8c1ed7266' then raise exception 'Unexpected replacement: marketplace_operating_threads'; end if;
  execute source;
end $install$;

select cron.schedule('probashlink-central-default-recovery','* * * * *','select lead_routing.central_default_recover()');

do $post$
declare x regprocedure; who text; t text; h record;
begin
  for h in select * from (values
    ('public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)','e406f5d3bb4f82d146adb1c8d5dd5a94'),
    ('lead_routing.assign_pending(bigint,text)','a26f4d58909dc5e510c536e108e1b1da'),
    ('lead_routing.marketplace_operating_threads(text,bigint)','41097f8307def28c07bc3fa8c1ed7266')
  ) v(signature,digest) loop
    if md5(pg_get_functiondef(to_regprocedure(h.signature))) is distinct from h.digest then
      raise exception 'Unexpected function revision: %',h.signature;
    end if;
  end loop;
  for h in select * from (values
    ('lead_routing.central_default_agency(text)','1d94ffbfec6bbb263d79f491f7e07ca9'),
    ('lead_routing.central_default_named(text)','c7f0282c800836a917538cbe6fa627f5'),
    ('lead_routing.central_default_names_other(text,text)','0ba08bf9eb8d9b618382b2f1ae642893'),
    ('lead_routing.central_default_plain(jsonb,boolean,text)','93df4853f8b1ab051cf49ed61788cb83'),
    ('lead_routing.central_default_campaign(jsonb)','5345b3eddd999047f08e829bc03bc9da'),
    ('lead_routing.central_default_own_reference(bigint,text,text)','e17bac8ebb289f87fd7918dbb12a6d7e'),
    ('lead_routing.central_default_references_other(bigint,text)','a303b8ef8623a59f4a5f78a31c4e7267'),
    ('lead_routing.central_default_names_hold_other(bigint,text)','3b645b0d334b0af2e984c279a44ceb0b'),
    ('lead_routing.central_default_supersede(bigint,text)','90acd3ffc82cfcc3b0ae47aaa7be1bd7'),
    ('lead_routing.central_default_hold(bigint)','d93eb01d7f0d795fa097ef5914090a47'),
    ('lead_routing.central_default_adoptable(bigint,boolean,boolean)','d5d6b4340f9d883817e14fa0868db9a4'),
    ('lead_routing.central_default_adopt(bigint,text,text,text)','3d38cd69c9312cd4d7eebd72a6236f5e'),
    ('lead_routing.central_default_merge(bigint,bigint,text)','634a3bb899715fd51d60bdc3424f2b94'),
    ('lead_routing.central_default_absorb(bigint,text,text,text)','0fc8cc11e0ac1d7646ca4b5b7d701f9f'),
    ('lead_routing.central_default_allocate(bigint,text,text)','690f997d0caf8f961525c27d79098b93'),
    ('lead_routing.central_default_open(text,text,text,text,text,text)','92fcfc70ba6d664bfd90e7c0b53398b2'),
    ('lead_routing.central_default_target(text,text,text,jsonb,text[])','3f35192e61f7ba5a31dd6a3e366f929e'),
    ('lead_routing.central_default_saved(bigint,text)','ec289cf5d1c1755ce2e8118ad837b89f'),
    ('lead_routing.central_default_claim(bigint,text)','37a05dab8d91bb74410716cc65d05302'),
    ('lead_routing.central_default_inbox_ready(bigint)','a4a2740a229466fddf6c07773cb9d83b'),
    ('lead_routing.central_default_trace(text)','2911a361622c3293f1dc8368355dc7d0'),
    ('lead_routing.central_default_recover(integer)','4985871db7fd62e27a4f4604d01f641f')
  ) v(signature,digest) loop
    if not exists(select from pg_proc p where p.oid=to_regprocedure(h.signature) and not p.prosecdef and md5(p.prosrc)=h.digest) then
      raise exception 'Unexpected private function revision: %',h.signature;
    end if;
  end loop;
  for h in select * from (values
    ('public.app_central_default_monitor(uuid)','066bf4d9c5bc4f07be382a749cf877cf'),
    ('public.app_central_default_override(uuid,uuid,text,bigint,bigint,text,text)','3d673537fc1f6cbfae06009ffc04b334')
  ) v(signature,digest) loop
    if not exists(select from pg_proc p where p.oid=to_regprocedure(h.signature) and p.prosecdef and md5(p.prosrc)=h.digest) then
      raise exception 'Unexpected Master function revision: %',h.signature;
    end if;
    if has_function_privilege('anon',h.signature,'EXECUTE') or has_function_privilege('service_role',h.signature,'EXECUTE')
      or not has_function_privilege('authenticated',h.signature,'EXECUTE') then
      raise exception 'Unexpected Master function grant: %',h.signature;
    end if;
  end loop;
  -- The four ledgers have exactly the reviewed columns, whether created now or kept by an earlier removal.
  for h in select * from (values
    ('central_default_route','account,agency,enabled,unmapped_ads,adopt_holds_since,changed_at'),
    ('central_default_inquiry','conversation,agency,source,claimed_at'),
    ('central_default_recovery','conversation,attempts,errors,state,first_at,last_at,next_at,last_error'),
    ('central_default_log','id,at,request_id,conversation,action,outcome,detail,actor')
  ) v(signature,digest) loop
    if (select string_agg(a.attname::text,',' order by a.attnum) from pg_attribute a
        where a.attrelid=('lead_routing.'||h.signature)::regclass and a.attnum>0 and not a.attisdropped) is distinct from h.digest then
      raise exception 'Unexpected ledger columns: %',h.signature;
    end if;
  end loop;
  foreach t in array array['central_default_route','central_default_inquiry','central_default_recovery','central_default_log'] loop
    if not exists(select from pg_class where oid=('lead_routing.'||t)::regclass and relrowsecurity) then raise exception 'Missing RLS: %',t; end if;
    foreach who in array array['anon','authenticated','service_role'] loop
      if has_table_privilege(who,'lead_routing.'||t,'SELECT,INSERT,UPDATE,DELETE') then
        raise exception 'Unexpected private routing table grant: %, %',who,t; end if;
    end loop;
  end loop;
  foreach who in array array['anon','authenticated','service_role'] loop
    for x in select p.oid::regprocedure from pg_proc p where p.pronamespace='lead_routing'::regnamespace and p.proname like 'central_default_%' loop
      if has_function_privilege(who,x,'EXECUTE') then raise exception 'Unexpected private function grant: %, %',who,x; end if;
    end loop;
  end loop;
  if exists(select from pg_proc p where ((p.pronamespace='lead_routing'::regnamespace and p.proname like 'central_default_%')
        or (p.pronamespace='public'::regnamespace and p.proname like 'app_central_default_%'))
      and p.proowner<>(select f.proowner from pg_proc f where f.oid='public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)'::regprocedure))
    or exists(select from pg_class c where c.relnamespace='lead_routing'::regnamespace and c.relname like 'central_default_%' and c.relkind='r'
      and c.relowner<>(select f.proowner from pg_proc f where f.oid='public.app_marketplace_whatsapp(text,text,text,timestamptz,jsonb)'::regprocedure))
    then raise exception 'Package objects must be owned by the intake owner'; end if;
  if not exists(select from lead_routing.central_default_route where account='1316430438228100' and agency='mahmuda' and not enabled)
    or lead_routing.central_default_agency('1316430438228100') is not null then raise exception 'Default route must install inert'; end if;
  if 1<>(select count(*) from cron.job where jobname='probashlink-central-default-recovery' and schedule='* * * * *'
      and command='select lead_routing.central_default_recover()' and active) then raise exception 'Recovery schedule missing'; end if;
end $post$;
commit;
