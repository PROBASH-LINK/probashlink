-- Central role preparation only. This single-install migration makes no actor grants.
begin;
do $scope$
begin
  if current_user<>'postgres' or (select system_identifier::text from pg_control_system())<>'7699971176371556995'
    or to_regprocedure('public.app_my_thawabet_access()') is null
    or to_regclass('thawabet_private.memberships') is null
    or exists(select from pg_roles where rolname='thawabet_ownership_attestor') then
    raise exception 'CENTRAL_ATTESTOR_TARGET_OR_EXISTING_ROLE_REQUIRES_REVIEW';
  end if;
end $scope$;
create role thawabet_ownership_attestor nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema thawabet,thawabet_private to thawabet_ownership_attestor;
grant select(id,username) on thawabet.staff_list to thawabet_ownership_attestor;
grant select(staff_id,auth_user_id,active,verified_at,access_role) on thawabet_private.memberships to thawabet_ownership_attestor;
grant select(id,assigned_to,created_at) on thawabet.leads to thawabet_ownership_attestor;
grant select(id,assigned_staff,assignment_issue,lead_id,created_at) on thawabet_private.conversations to thawabet_ownership_attestor;
grant select(id,conversation_id,created_at) on thawabet_private.messages to thawabet_ownership_attestor;
grant select(id,lead_id,staff_username,actor_id,created_at) on thawabet_private.lead_call_logs to thawabet_ownership_attestor;
create policy thawabet_snapshot_attest on thawabet.staff_list for select to thawabet_ownership_attestor using (true);
create policy thawabet_snapshot_attest on thawabet_private.memberships for select to thawabet_ownership_attestor using (true);
create policy thawabet_snapshot_attest on thawabet.leads for select to thawabet_ownership_attestor using (true);
create policy thawabet_snapshot_attest on thawabet_private.conversations for select to thawabet_ownership_attestor using (true);
create policy thawabet_snapshot_attest on thawabet_private.messages for select to thawabet_ownership_attestor using (true);
create policy thawabet_snapshot_attest on thawabet_private.lead_call_logs for select to thawabet_ownership_attestor using (true);
-- This invoker follows the attestor's membership-table RLS scope. The managed
-- Auth policy references this public name without granting its owner access to
-- the private THAWABET schema.
create function public.thawabet_snapshot_member_exists(p_subject uuid) returns boolean
language sql stable security invoker set search_path='' as $member$
  select exists(select from thawabet_private.memberships m
    where m.auth_user_id=p_subject and m.active and m.verified_at is not null)
$member$;
revoke all on function public.thawabet_snapshot_member_exists(uuid) from public,anon,authenticated,service_role;
grant execute on function public.thawabet_snapshot_member_exists(uuid) to thawabet_ownership_attestor;
-- The three immutable checkpoint chats independently shown to have changed
-- assignment or parent. This manifest authorizes no resource. The destination
-- withholds these chat IDs and their children before creating its read projection.
create function public.thawabet_snapshot_held_chat(p_chat_id text) returns boolean
language sql immutable strict security invoker set search_path='' as $held$
  select encode(sha256(convert_to('thawabet-read-20261119/'||p_chat_id,'UTF8')),'hex') = any(array[
    '02e5f1b788942484d8cf8fae78275bad94cfc2cb264b6649dd307bbd7f63ee6f',
    '30f4d0c639463eec1db77b6d0123e2001150a64c9c6df4792c9009fdeb6e0984',
    'd1479981ce0c5c373228a1022276642c808fcfbed2e307574575efa499bb36c7']::text[])
$held$;
revoke all on function public.thawabet_snapshot_held_chat(text) from public,anon,authenticated,service_role;
grant execute on function public.thawabet_snapshot_held_chat(text) to thawabet_ownership_attestor;
commit;
