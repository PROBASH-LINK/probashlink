-- Pause the AL ISLAH-derived public information coverage. Keep the existing
-- roster, authenticated inboxes, prior assignments and audit history readable.
begin;
update lead_routing.campaign_agency ca set enabled=false
  from lead_routing.marketplace_service s
  where s.campaign=ca.campaign and s.opportunity_type='information'
    and s.publication_source like 'AL ISLAH work_categories · %'
    and ca.agency in('alislah','srp','thawabet','mahmuda','ayman');
update lead_routing.marketplace_service set published_at=null
  where opportunity_type='information' and publication_source like 'AL ISLAH work_categories · %';
commit;
