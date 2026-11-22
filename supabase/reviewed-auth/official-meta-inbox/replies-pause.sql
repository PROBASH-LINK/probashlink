-- Disable Staff queue writes without changing ingress, history, or existing jobs.
begin;
revoke execute on function public.official_meta_queue_reply(text,uuid,uuid,text),
  public.official_meta_queue_catalog(text,uuid,uuid,uuid) from authenticated;
commit;
