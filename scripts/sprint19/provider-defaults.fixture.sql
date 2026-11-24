-- Synthetic-only representation of Central's 24 November default ACL observation.
-- The local rehearsal runs as the postgres object creator. Owner grants are implicit.
alter default privileges for role postgres in schema public grant execute on functions to anon,authenticated,service_role;
alter default privileges for role postgres in schema public grant select,update,usage on sequences to anon,authenticated,service_role;
alter default privileges for role postgres in schema public grant insert,maintain,references,select,update on tables to anon,authenticated,service_role;
revoke usage,create on schema app_private from anon;
grant usage on schema app_private to authenticated;
revoke create on schema app_private from authenticated;
revoke create,usage on schema lead_routing from anon,authenticated;
