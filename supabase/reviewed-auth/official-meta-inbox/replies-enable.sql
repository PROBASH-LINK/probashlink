-- Run only after explicit approval for Staff reply queueing.
begin;
grant execute on function public.official_meta_queue_reply(text,uuid,uuid,text),
  public.official_meta_queue_catalog(text,uuid,uuid,uuid) to authenticated;
commit;
