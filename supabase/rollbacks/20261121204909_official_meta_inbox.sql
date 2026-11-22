-- Pause ingress at the Edge Function before applying. Keep captured customer
-- records private for reconciliation and approved retention handling.
begin;
revoke execute on function public.official_meta_staff_attachment(text,bigint) from authenticated;
revoke execute on function public.official_meta_claim_reply(),public.official_meta_finish_reply(uuid,int,text,text) from service_role;
revoke execute on function public.official_meta_queue_reply(text,uuid,uuid,text) from authenticated;
revoke execute on function public.official_meta_accept(jsonb) from service_role;
revoke execute on function public.official_meta_staff_messages(text) from authenticated;
revoke select on public.official_meta_revision from authenticated;
do $$
begin
  if exists (select from pg_publication_tables where pubname='supabase_realtime'
    and schemaname='public' and tablename='official_meta_revision') then
    alter publication supabase_realtime drop table public.official_meta_revision;
  end if;
end $$;
commit;
