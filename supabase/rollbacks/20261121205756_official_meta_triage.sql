begin;
revoke execute on function public.official_meta_staff_catalog(text,uuid),public.official_meta_queue_catalog(text,uuid,uuid,uuid) from authenticated;
revoke execute on function public.official_meta_catalog_for_claim(uuid,int) from service_role;
revoke execute on function public.official_meta_triage(bigint),
  public.official_meta_resolve_triage(bigint,text,text,bigint,text,text,bigint,uuid,text),
  public.official_meta_recover_replies() from service_role;
commit;
