-- The independent destination installation row and membership ACL must match before a write.
begin;
create function public.routing_worker_receive(p_project text,p_agency text,p_account text,p_id bigint,p_staff text,
 p_version bigint,p_event text,p_at timestamptz,p_text text,p_type text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform lead_inbox.receive(p_project,p_agency,p_account,p_id,p_staff,p_version,p_event,p_at,p_text,p_type);
 return jsonb_build_object('agency',p_agency,'event',p_event,'ref',p_project);
end $$;
revoke all on function public.routing_worker_receive(text,text,text,bigint,text,bigint,text,timestamptz,text,text)
 from public,anon,authenticated;
grant execute on function public.routing_worker_receive(text,text,text,bigint,text,bigint,text,timestamptz,text,text)
 to service_role;
commit;
