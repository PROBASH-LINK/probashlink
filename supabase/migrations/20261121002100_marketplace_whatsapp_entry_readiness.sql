-- Add one public readiness bit to the existing catalog. Its grants and public rows are preserved.
begin;
do $guard$
begin
 if (select md5(prosrc) from pg_proc where oid='public.app_marketplace_catalog()'::regprocedure)
    is distinct from 'e113e73a19f5f6df9d5aaf14680ab15c' then
   raise exception 'Catalog definition changed; review before replacing';
 end if;
end $guard$;
create or replace function public.app_marketplace_catalog() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('agencies',coalesce((
   select jsonb_agg(jsonb_build_object('id',p.agency,'name',p.display_name,'registration',p.registration,'type',p.kind) order by a.position)
   from lead_routing.marketplace_profile p join lead_routing.agency a on a.id=p.agency where p.published
 ),'[]'::jsonb),'offerings',coalesce((
   select jsonb_agg(jsonb_build_object('serviceId',s.id,'agency',s.agency,'country',s.country,
       'work',s.work,'bn',s.title_bn,'en',s.title_en,'opportunityType',d.opportunity_type) order by s.id,s.agency)
   from lead_routing.public_offers s join lead_routing.marketplace_service d using(id)
 ),'[]'::jsonb),'whatsappReady',case
   when coalesce((public.app_marketplace_channel_settings()->>'send_enabled')::boolean,false)
    and exists(select from lead_routing.ingress_control i join ai_private.channels b on b.account_id=i.account
      where i.account='1316430438228100' and i.new_peer_lane='central' and not i.allocation_paused
        and b.channel='whatsapp' and b.enabled and b.verified_at is not null and b.webhook_verified_at is not null)
   then exists(
     select from lead_routing.staff s join lead_routing.agency a on a.id=s.agency
     where a.approved and a.receiving and a.connection_verified_until>now()
       and s.staff_role='Staff' and s.active and not s.suspended and not s.on_leave
       and s.available and s.effective_ads and s.lead_permission and s.membership_verified_until>now()
       and (s.duty_until>now() or (s.central_directory_member and s.availability_source='live_crm'))
       and (s.allocation_policy_until is null or s.allocation_policy_until>now())
       and (s.working_window is null or s.working_window @> now())
       and (s.max_open_inquiries is null or s.max_open_inquiries>(select count(*) from lead_routing.conversation c
         where c.closed_at is null and (c.agency,c.staff)=(a.id,s.id)))
       and exists(select from lead_routing.public_offers o where o.agency=a.id)
       and exists(select from lead_routing.marketplace_receiving_directory_staff() d
         where (d.agency,d.staff,d.subject)=(s.agency,s.id,s.auth_user_id))
   ) else false end)
$$;
commit;
