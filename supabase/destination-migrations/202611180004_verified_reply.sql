begin;
create function public.routing_verified_reply(p_ref text,p_agency text,p_id bigint,p_version bigint,p_subject uuid,p_key uuid)
returns text language sql stable security definer set search_path='' as $$
 select r.body from lead_inbox.reply_intent r join lead_inbox.assignment a using(account,conversation,owner_version)
 join lead_inbox.staff s on (s.agency,s.id)=(a.agency,a.staff)
 join lead_inbox.installation i on i.agency=a.agency and i.project_ref=p_ref
 where a.account='1316430438228100' and a.agency=p_agency and r.conversation=p_id and r.request_id=p_key and
 r.owner_version=p_version and r.central_subject=p_subject and s.central_subject=p_subject and s.enabled and s.access_until>now()
$$;
revoke all on function public.routing_verified_reply(text,text,bigint,bigint,uuid,uuid) from public,anon,authenticated;
grant execute on function public.routing_verified_reply(text,text,bigint,bigint,uuid,uuid) to service_role;
commit;
