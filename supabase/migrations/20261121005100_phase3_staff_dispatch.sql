begin;

-- Called with the signed-in Staff JWT immediately before a reserved Meta send.
-- No recipient, agency, identity or message body is returned to the caller.
create function public.app_marketplace_staff_can_dispatch(
  p_id bigint, p_key uuid, p_route text, p_recipient text
) returns boolean
language plpgsql stable security definer set search_path = pg_catalog, lead_routing as $$
declare
  source_channel text;
  owner record;
begin
  if auth.uid() is null or p_key is null or p_recipient is null or p_recipient !~ '^[0-9]{5,30}$'
     or (public.app_marketplace_channel_settings()->>'send_enabled')::boolean is not true then
    return false;
  end if;
  select g.agency, g.staff, g.version::bigint as version, i.channel into owner
  from conversation c join marketplace_inquiry i on i.conversation=c.id
  cross join lateral public.app_marketplace_staff_scope(c.agency,c.id,null) g
  where c.id=p_id and c.account='1316430438228100' and c.closed_at is null
    and (c.id::text,c.agency,c.staff,c.version)=(g.id,g.agency,g.staff,g.version::bigint);
  if not found then return false; end if;
  source_channel := owner.channel;

  if p_route='linked_whatsapp' then
    return source_channel in ('website','messenger')
      and marketplace_verified_contact(p_id) is not distinct from p_recipient
      and exists(select from marketplace_contact_staff_reply r
        join marketplace_transport_attempt a on a.id=r.request_id
        where (r.request_id,r.conversation,r.agency,r.staff,r.version,r.subject)=
          (p_key,p_id,owner.agency,owner.staff,owner.version,auth.uid())
          and r.state='sending' and a.channel='whatsapp' and a.peer_hash=sha256(convert_to(p_recipient,'UTF8'))
          and a.provider_id is null and a.delivery is null);
  end if;

  if p_route is distinct from source_channel or p_route not in ('whatsapp','messenger')
    or not exists(select from marketplace_transport_target(p_id) dst
      where (dst.channel,dst.recipient)=(p_route,p_recipient))
    or exists(select from conversation c join conversation held using(account,peer_key)
      where c.id=p_id and held.closed_at is null and held.kind='clarification'
        and held.pending_reason<>'customer_contact_preference') then
    return false;
  end if;
  return exists(select from marketplace_staff_reply r
    where (r.request_id,r.conversation,r.agency,r.staff,r.version,r.subject)=
          (p_key,p_id,owner.agency,owner.staff,owner.version,auth.uid())
      and case p_route
        when 'whatsapp' then exists(select from send_attempt a
          where (a.request_id,a.conversation,a.subject,a.owner_version)=(r.request_id,r.conversation,r.subject,r.version)
            and a.body_digest=sha256(convert_to(r.body,'UTF8')) and a.state='sending'
            and a.provider_id is null and a.delivery is null)
        when 'messenger' then exists(select from marketplace_page_send s
          join marketplace_transport_attempt a on a.id=s.request_id
          where s.request_id=r.request_id and s.state='sending' and a.channel='messenger'
            and a.peer_hash=sha256(convert_to(p_recipient,'UTF8')) and a.provider_id is null and a.delivery is null)
      end);
end $$;

revoke all on function public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_staff_can_dispatch(bigint,uuid,text,text) to authenticated;
commit;
