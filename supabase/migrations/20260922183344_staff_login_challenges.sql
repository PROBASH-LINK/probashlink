-- OTPs are issued and consumed only through server-side calls using service_role.
create table if not exists public.staff_login_challenges (
  phone text primary key,
  subject_id text not null,
  subject_source text not null check (subject_source in ('staff_list', 'remote_staff_list')),
  challenge_id uuid not null default gen_random_uuid(),
  otp_hash text not null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  sent_at timestamptz,
  consumed_at timestamptz,
  attempts integer not null default 0 check (attempts between 0 and 5),
  window_started_at timestamptz not null default now(),
  requests_in_window integer not null default 1 check (requests_in_window between 1 and 5)
);

alter table public.staff_login_challenges enable row level security;
revoke all on public.staff_login_challenges from public, anon, authenticated;
grant select, insert, update, delete on public.staff_login_challenges to service_role;

-- A per-phone transaction lock makes cooldowns and attempt limits atomic.
create or replace function public.reserve_staff_login_challenge(
  p_phone text,
  p_subject_id text,
  p_subject_source text,
  p_otp_hash text
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  previous public.staff_login_challenges%rowtype;
  next_challenge uuid := gen_random_uuid();
  current_time timestamptz := now();
begin
  if p_phone !~ '^8801[3-9][0-9]{8}$'
     or p_subject_id is null or length(p_subject_id) = 0
     or p_subject_source not in ('staff_list', 'remote_staff_list')
     or p_otp_hash !~ '^[0-9a-f]{64}$' then
    return null;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_phone));
  select * into previous from public.staff_login_challenges
    where phone = p_phone for update;

  if found then
    if previous.issued_at > current_time - interval '60 seconds'
       or (previous.window_started_at > current_time - interval '1 hour'
           and previous.requests_in_window >= 5) then
      return null;
    end if;

    update public.staff_login_challenges set
      subject_id = p_subject_id,
      subject_source = p_subject_source,
      challenge_id = next_challenge,
      otp_hash = p_otp_hash,
      issued_at = current_time,
      expires_at = current_time + interval '5 minutes',
      sent_at = null,
      consumed_at = null,
      attempts = 0,
      window_started_at = case
        when previous.window_started_at > current_time - interval '1 hour'
          then previous.window_started_at else current_time end,
      requests_in_window = case
        when previous.window_started_at > current_time - interval '1 hour'
          then previous.requests_in_window + 1 else 1 end
    where phone = p_phone;
  else
    insert into public.staff_login_challenges
      (phone, subject_id, subject_source, challenge_id, otp_hash, issued_at,
       expires_at, window_started_at, requests_in_window)
    values
      (p_phone, p_subject_id, p_subject_source, next_challenge, p_otp_hash,
       current_time, current_time + interval '5 minutes', current_time, 1);
  end if;

  return next_challenge;
end;
$$;

create or replace function public.mark_staff_login_challenge_sent(
  p_phone text, p_challenge_id uuid
) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.staff_login_challenges set sent_at = now()
  where phone = p_phone and challenge_id = p_challenge_id
    and expires_at > now() and consumed_at is null and sent_at is null;
  return found;
end;
$$;

create or replace function public.cancel_staff_login_challenge(
  p_phone text, p_challenge_id uuid
) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.staff_login_challenges
    set expires_at = now(), otp_hash = ''
  where phone = p_phone and challenge_id = p_challenge_id;
end;
$$;

-- A row lock ensures only one verification can consume a challenge.
create or replace function public.consume_staff_login_challenge(
  p_phone text, p_challenge_id uuid, p_otp_hash text
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  challenge public.staff_login_challenges%rowtype;
begin
  select * into challenge from public.staff_login_challenges
    where phone = p_phone for update;

  if not found or challenge.challenge_id <> p_challenge_id
     or challenge.sent_at is null or challenge.consumed_at is not null
     or challenge.expires_at <= now() or challenge.attempts >= 5 then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;

  update public.staff_login_challenges
    set attempts = attempts + 1
  where phone = p_phone;

  if challenge.otp_hash <> p_otp_hash then
    return pg_catalog.jsonb_build_object('ok', false);
  end if;

  update public.staff_login_challenges
    set consumed_at = now(), otp_hash = ''
  where phone = p_phone;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'subject_id', challenge.subject_id,
    'subject_source', challenge.subject_source
  );
end;
$$;

revoke all on function public.reserve_staff_login_challenge(text,text,text,text) from public, anon, authenticated;
revoke all on function public.mark_staff_login_challenge_sent(text,uuid) from public, anon, authenticated;
revoke all on function public.cancel_staff_login_challenge(text,uuid) from public, anon, authenticated;
revoke all on function public.consume_staff_login_challenge(text,uuid,text) from public, anon, authenticated;
grant execute on function public.reserve_staff_login_challenge(text,text,text,text) to service_role;
grant execute on function public.mark_staff_login_challenge_sent(text,uuid) to service_role;
grant execute on function public.cancel_staff_login_challenge(text,uuid) to service_role;
grant execute on function public.consume_staff_login_challenge(text,uuid,text) to service_role;
