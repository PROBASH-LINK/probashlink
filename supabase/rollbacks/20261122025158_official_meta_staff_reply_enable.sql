-- Central qxuxaymcsrjpzjserwzd only. Reverse Step A: stop the dispatcher heartbeat and close the staff queue. Receive path untouched.
begin;
select cron.unschedule(jobid) from cron.job where jobname='official-meta-dispatch';
revoke execute on function public.official_meta_queue_reply(text,uuid,uuid,text) from authenticated;
commit;
-- Also set OFFICIAL_META_SEND_ENABLED=false (Edge secret) before or after this file.
