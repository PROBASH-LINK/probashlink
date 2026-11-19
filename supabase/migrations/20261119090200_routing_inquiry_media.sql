-- Central only. Metadata is read by the broker after validating the actual caller and destination.
begin;
create function public.routing_private_media(p_subject uuid,p_agency text,p_id bigint,p_version bigint,p_event text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_strip_nulls(jsonb_build_object(
   'id',m.content#>>'{media,id}','filename',m.content#>>'{media,filename}',
   'type',m.content->>'type','sha256',m.content#>>'{media,sha256}'))
 from lead_routing.owner_scope(p_id,p_subject) s
 join lead_routing.event e on e.conversation=p_id
 join lead_routing.message m using(account,provider_event)
 where s.agency_id=p_agency and s.owner_version=p_version
   and e.account='1316430438228100' and e.provider_event=p_event
   and m.content->>'type' in ('document','image','audio','video','sticker')
   and (m.content#>>'{media,id}') ~ '^[0-9]{5,40}$'
$$;
revoke all on function public.routing_private_media(uuid,text,bigint,bigint,text) from public,anon,authenticated;
grant execute on function public.routing_private_media(uuid,text,bigint,bigint,text) to service_role;
commit;
