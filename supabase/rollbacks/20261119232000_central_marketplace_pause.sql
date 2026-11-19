-- Local release artifact. Run against the separately verified Central target only after approval.
-- Retain assignments, replies, consent, memberships, profiles, audit rows and both rotation positions.
begin;
update lead_routing.marketplace_control set registry_writes_enabled=false where singleton;
update lead_routing.marketplace_write_control set enabled=false where singleton;
update lead_routing.ingress_control set allocation_paused=true where account='1316430438228100';
commit;
