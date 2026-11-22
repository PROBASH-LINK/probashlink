-- Central qxuxaymcsrjpzjserwzd only. Step A of the Official Meta staff-reply rollout (owner approved 2026-11-22 09:05 Dhaka).
-- 1) Staff may queue a text reply on an inquiry they own (ownership, 24h window and stop words are checked inside the RPC).
-- 2) A pg_cron job drives the dispatcher once per minute while work exists; the worker token lives in Vault, never in the job text.
begin;

grant execute on function public.official_meta_queue_reply(text,uuid,uuid,text) to authenticated;

-- Dispatcher heartbeat. Mirrors ai-channel-recovery: fire only when a reply is queued/sending/uncertain.
select cron.unschedule(jobid) from cron.job where jobname='official-meta-dispatch';
select cron.schedule('official-meta-dispatch','* * * * *', $job$
 select net.http_post(url:='https://qxuxaymcsrjpzjserwzd.supabase.co/functions/v1/official-meta-inbox/dispatch',
  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='official_meta_worker_token')),
  body:='{}'::jsonb,timeout_milliseconds:=20000)
 where exists(select 1 from vault.secrets where name='official_meta_worker_token')
  and exists(select 1 from lead_routing.official_meta_reply where status in ('queued','sending','uncertain'));
$job$);

commit;
