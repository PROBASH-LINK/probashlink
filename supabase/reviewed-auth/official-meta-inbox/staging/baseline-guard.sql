-- Disposable local Supabase only. Preserve genuine Supabase Auth tables and functions.
do $$ begin
  if to_regnamespace('lead_routing') is not null or to_regnamespace('app_private') is not null
    or to_regclass('auth.sessions') is null then
    raise exception 'FRESH_SUPABASE_FIXTURE_REQUIRED';
  end if;
end $$;
