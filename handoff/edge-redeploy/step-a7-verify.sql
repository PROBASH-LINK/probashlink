-- Step A7 (Central, owner approval required): one TEST inquiry for the owner's own staff account (mahmuda staff 11),
-- bind the owner's real WhatsApp peer (event 4 "Test 2") to it, then queue one staff reply under staff 11's session.
-- 1) test inquiry (closed again at the end of the test; row kept for audit)
insert into lead_routing.conversation(account,peer_key,agency,staff,version,kind,inquiry_key,campaign,topic,origin_event,preferred_agency)
values('1316430438228100',
  encode(sha256(('official-meta-staff-reply-test:'||(select peer from lead_routing.official_meta_event where id=4))::bytea),'hex'),
  'mahmuda','11',1,'inquiry',
  encode(sha256('official-meta-staff-reply-test-20261122'::bytea),'hex'),
  'marketplace','["test","official-meta","staff-reply-verification"]',
  (select event_key from lead_routing.official_meta_event where id=4),'mahmuda')
returning id;
-- 2) bind triage event 4 to that inquiry (operator = Claude placeholder uuid, evidence text)
-- select public.official_meta_resolve_triage(4,'1495328603655136',<peer>,<new_id>,'mahmuda','11',1,'00000000-0000-4000-8000-000000000002','Owner-approved staff-reply verification; owner''s own phone');
-- 3) queue one reply as staff 11 (simulated live session, like the inbox checks earlier)
-- begin; select set_config('request.jwt.claims', <staff 11 claims with real session_id>, true); set local role authenticated;
-- select public.official_meta_queue_reply('mahmuda', <thread uuid>, gen_random_uuid(), 'PROBASH LINK: staff reply test — দয়া করে উপেক্ষা করুন'); commit;
-- 4) Edge secret OFFICIAL_META_SEND_ENABLED=true (Terminal) → cron (≤60 s) → dispatcher → Graph → owner's phone
-- 5) observe lead_routing.official_meta_reply status (queued→sending→accepted, provider_id), then receipts (sent/delivered/read) in official_meta_event kind=receipt
-- 6) close the test inquiry: update lead_routing.conversation set closed_at=now() where id=<new_id>;
