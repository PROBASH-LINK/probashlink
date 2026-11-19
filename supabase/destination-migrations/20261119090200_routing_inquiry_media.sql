-- Per-destination proof of current message availability. A caller cannot supply another project's record.
begin;
create function public.routing_visible_media(p_ref text,p_agency text,p_subject uuid,p_id bigint,p_version bigint,p_event text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
   select from lead_inbox.installation i join lead_inbox.assignment a using(agency)
   join lead_inbox.staff s on (s.agency,s.id)=(a.agency,a.staff)
   join lead_inbox.message m using(account,conversation)
   where i.project_ref=p_ref and a.agency=p_agency and a.conversation=p_id and a.owner_version=p_version
     and a.account='1316430438228100' and s.central_subject=p_subject and s.enabled and s.access_until>now()
     and m.provider_event=p_event and m.message_type in ('document','image','audio','video','sticker')
 )
$$;
revoke all on function public.routing_visible_media(text,text,uuid,bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.routing_visible_media(text,text,uuid,bigint,bigint,text) to service_role;
commit;
