begin;
-- All caller information arrives from a verified central server request, not user-editable metadata.
create function public.routing_staff_visible(p_subject uuid,p_agency text,p_ids bigint[])
returns table(id text,version text)
language sql stable security definer set search_path=pg_catalog as $$
 select a.conversation::text,a.owner_version::text
 from lead_inbox.assignment a join lead_inbox.staff s on (s.agency,s.id)=(a.agency,a.staff)
 where a.agency=p_agency and a.conversation=any(p_ids) and cardinality(p_ids)<=50
 and s.central_subject=p_subject and s.enabled and s.access_until>now()
 order by a.conversation desc
$$;
create function public.routing_staff_messages(p_subject uuid,p_agency text,p_id bigint,p_version bigint,
  p_before_time timestamptz default null,p_before_event text default null)
returns table(provider_event text,occurred_at timestamptz,body text,kind text)
language sql stable security definer set search_path=pg_catalog as $$
 select m.provider_event,m.occurred_at,m.body,m.kind
 from lead_inbox.read_owned(p_subject,p_agency,p_id,p_version) m
 where p_before_time is null or (m.occurred_at,m.provider_event)<(p_before_time,p_before_event)
 order by m.occurred_at desc,m.provider_event desc limit 50
$$;
create function public.routing_staff_request_reply(p_subject uuid,p_agency text,p_id bigint,p_version bigint,
 p_key uuid,p_body text) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform lead_inbox.request_reply(p_subject,p_agency,p_id,p_version,p_key,p_body);
 return true;
end $$;
revoke all on function public.routing_staff_visible(uuid,text,bigint[]), public.routing_staff_messages(uuid,text,bigint,bigint,timestamptz,text),
 public.routing_staff_request_reply(uuid,text,bigint,bigint,uuid,text) from public,anon,authenticated;
grant execute on function public.routing_staff_visible(uuid,text,bigint[]), public.routing_staff_messages(uuid,text,bigint,bigint,timestamptz,text),
 public.routing_staff_request_reply(uuid,text,bigint,bigint,uuid,text) to service_role;
commit;
