-- Include before the Phase 2/3 migrations in the same transaction.
-- The caller must positively identify the isolated project in its dashboard.
do $$
begin
  if not exists (select from pg_namespace where nspname='lead_routing')
    or to_regclass('lead_routing.conversation') is null
    or to_regclass('lead_routing.agency') is null
    or to_regclass('lead_routing.staff') is null
    or to_regclass('auth.sessions') is null
    or to_regprocedure('auth.uid()') is null
    or to_regprocedure('public.app_marketplace_staff_scope(text,bigint,bigint)') is null
    or to_regnamespace('app_private') is null
    or to_regprocedure('app_private.session_is_active()') is null
    or to_regprocedure('lead_routing.owner_scope(bigint,uuid)') is null
    or to_regprocedure('lead_routing.marketplace_member_role(text,text,uuid)') is null
    or not exists (select from pg_publication where pubname='supabase_realtime')
  then
    raise exception 'STAGING_BASELINE_REQUIRED: load the reviewed schema-only Auth and Lead Routing baseline first';
  end if;
end $$;
