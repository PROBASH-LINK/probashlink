-- Central managed schema-owner step only. USAGE permits lookup, not reading any table.
begin;
do $guard$
begin
  if current_user<>(select nspowner::regrole::text from pg_namespace where nspname='auth')
    or not exists(select from pg_roles where rolname='thawabet_ownership_attestor' and not rolcanlogin and not rolbypassrls and not rolsuper)
    or to_regprocedure('public.thawabet_snapshot_member_exists(uuid)') is null
    or to_regprocedure('public.app_my_thawabet_access()') is null then
    raise exception 'REQUIRE_VERIFIED_CENTRAL_AUTH_SCHEMA_OWNER_AND_PREPARED_ROLE';
  end if;
end $guard$;
grant usage on schema auth to thawabet_ownership_attestor;
commit;
