create function app_private.session_is_active() returns boolean
language sql stable set search_path='' as $$
  select exists(select from auth.sessions s where s.user_id=auth.uid()
    and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
$$;
