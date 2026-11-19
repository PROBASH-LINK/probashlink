-- Routing authority is accessed through the scoped functions; private roster
-- and rotation state have no direct client read or write policy.
begin;
alter table lead_routing.agency enable row level security;
alter table lead_routing.staff enable row level security;
alter table lead_routing.cursor enable row level security;
commit;
