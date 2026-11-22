-- Central only. Requires the existing auth.users owner; never change its ownership.
begin;
do $scope$
begin
  if current_user<>(select relowner::regrole::text from pg_class where oid='auth.users'::regclass)
    or not exists(select from pg_roles where rolname='thawabet_ownership_attestor' and not rolcanlogin and not rolbypassrls)
    or not exists(select from pg_class where oid='auth.users'::regclass and relrowsecurity)
    or not has_schema_privilege('thawabet_ownership_attestor','auth','USAGE')
    or to_regprocedure('public.thawabet_snapshot_member_exists(uuid)') is null then raise exception 'REQUIRE_VERIFIED_CENTRAL_AUTH_TABLE_OWNER_AND_PREPARED_ROLE'; end if;
end $scope$;
grant select(id) on auth.users to thawabet_ownership_attestor;
create policy thawabet_snapshot_confirmed_subject on auth.users for select to thawabet_ownership_attestor using (
  deleted_at is null and email_confirmed_at is not null and (banned_until is null or banned_until<=statement_timestamp())
  and public.thawabet_snapshot_member_exists(auth.users.id)
);
commit;
