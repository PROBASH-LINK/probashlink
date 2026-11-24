-- After reverting the application, close the Sprint 13 entry points. Preserve grants, source evidence and audit history.
begin;
revoke all on function public.s13_central_agencies(),public.s13_central_section(text,text,text,text,int,int),
  public.s13_central_task_status(text,bigint,text,text,bigint,boolean) from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
