-- Separate opt-in operation. Install only after approving the production
-- scheduler, deploying the worker and populating both Vault entries.
select cron.schedule('probashlink-official-meta-dispatch','* * * * *',$dispatch$
  select net.http_post(
    url := rtrim(project.decrypted_secret,'/')||'/functions/v1/official-meta-inbox/dispatch',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token.decrypted_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  from vault.decrypted_secrets project cross join vault.decrypted_secrets token
  where project.name='official_meta_dispatch_origin' and token.name='official_meta_dispatch_token'
    and rtrim(project.decrypted_secret,'/') ~ '^https://[a-z0-9]+\.supabase\.co$'
    and length(token.decrypted_secret)>=24
    and (exists(select from lead_routing.official_meta_reply where status='queued' and next_attempt<=now())
      or exists(select from lead_routing.official_meta_reply where status='sending' and next_attempt<now()-interval '5 minutes')
      or exists(
        select from lead_routing.official_meta_reply r
        join lead_routing.official_meta_thread t on t.id=r.thread
        join lead_routing.official_meta_event e on (e.channel,e.account,e.peer)=(t.channel,t.account,t.peer)
        where r.status='uncertain' and e.channel='whatsapp' and e.kind='receipt'
          and e.payload->>'biz_opaque_callback_data'=r.request_id::text
          and e.received_at>=r.created_at
          and length(e.payload->>'id') between 1 and 500 and e.payload->>'id' ~ '^[A-Za-z0-9_.+=:/-]+$'
      ));
$dispatch$);
