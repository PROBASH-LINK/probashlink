-- Apply after the patched signed receiver and its staff reply transport have been verified at the provider.
-- This single switch takes effect only for a future peer with no existing or ambiguous historical ownership.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
do $$
begin
 perform from lead_routing.ingress_control where account='1316430438228100' and not allocation_paused for update;
 if not found or not exists(select from lead_routing.marketplace_write_control where singleton and enabled)
  or not exists(select from ai_private.channels where channel='whatsapp' and account_id='1316430438228100' and enabled and verified_at is not null and webhook_verified_at is not null)
 then raise exception 'Verified central WhatsApp intake is unavailable'; end if;
 if not exists(select from lead_routing.marketplace_receiving_directory_staff() d
   join lead_routing.staff s on (s.agency,s.id,s.auth_user_id)=(d.agency,d.staff,d.subject) join lead_routing.agency a on a.id=s.agency
   where a.approved and a.receiving and a.connection_verified_until>now() and s.staff_role='Staff' and s.active and s.available and s.effective_ads and s.lead_permission and not s.suspended and not s.on_leave
    and s.membership_verified_until>now() and (s.duty_until>now() or (s.central_directory_member and s.availability_source='live_crm'))
    and (s.allocation_policy_until is null or s.allocation_policy_until>now()) and (s.working_window is null or s.working_window @>now())
    and (s.max_open_inquiries is null or s.max_open_inquiries>(select count(*) from lead_routing.conversation c where (c.agency,c.staff)=(a.id,s.id) and c.closed_at is null))
    and exists(select from lead_routing.public_offers offer where offer.agency=a.id)) then
  raise exception 'Published inquiry topic with eligible agency and on-duty staff required'; end if;
 update lead_routing.ingress_control set new_peer_lane='central' where account='1316430438228100' and new_peer_lane='legacy';
end $$;
commit;
