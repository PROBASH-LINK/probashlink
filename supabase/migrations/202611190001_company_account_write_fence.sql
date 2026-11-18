-- Central qxuxaymcsrjpzjserwzd only. Install inactive after verifying the project in the console.
-- At the approved cutover of exactly one company, the migration owner separately executes:
--   select app_private.fence_company_account_writes('<verified company ID>');
-- Drain pre-install legacy transactions and commit the activation before the final phone delta.
-- Old reads stay available. This guard covers this RPC and its private implementation.
-- Reopening Central writes requires reconciliation of any later destination edits first.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';

-- Both entry points were fingerprinted from the Central catalog on 2026-11-18.
do $verify$
begin
  if md5(pg_get_functiondef(to_regprocedure('public.app_company_my_account(text,text,boolean)')))
       is distinct from '0805a14eda38ff9a885ca685d7ece976'
     or md5(pg_get_functiondef(to_regprocedure('app_private.company_my_account(text,text,boolean)')))
       is distinct from 'e5012e41de53cdbd407b796932f86f3a' then
    raise exception 'CENTRAL_ACCOUNT_DEFINITION_CHANGED';
  end if;
end;
$verify$;

create table app_private.company_account_write_fence (
  company text primary key check(company in ('thawabet','srp','mahmuda','ayman')),
  fenced_at timestamptz,
  fenced_by name,
  check((fenced_at is null)=(fenced_by is null))
);
alter table app_private.company_account_write_fence enable row level security;
revoke all on app_private.company_account_write_fence from public,anon,authenticated,service_role;
insert into app_private.company_account_write_fence(company) values('thawabet'),('srp'),('mahmuda'),('ayman');

-- Only the database operator can activate the fence. The row update waits for all writes
-- already holding a share lock on the same company. Repeated activation retains its timestamp.
create function app_private.fence_company_account_writes(p_company text) returns void
language plpgsql security invoker set search_path='' as $$
begin
  update app_private.company_account_write_fence
    set fenced_at=coalesce(fenced_at,clock_timestamp()),fenced_by=coalesce(fenced_by,session_user)
    where company=p_company;
  if not found then raise exception 'INVALID_COMPANY' using errcode='22023'; end if;
end;
$$;
revoke all on function app_private.fence_company_account_writes(text) from public,anon,authenticated,service_role;

-- Keep the row lock until the outer phone transaction commits. A missing row also closes writes.
create function app_private.allow_legacy_company_account_write(p_company text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from app_private.company_account_write_fence where company=p_company and fenced_at is null for share;
  if not found then raise exception 'COMPANY_ACCOUNT_WRITES_MOVED' using errcode='PT409'; end if;
end;
$$;
revoke all on function app_private.allow_legacy_company_account_write(text) from public,anon,authenticated,service_role;

do $patch$
declare
  target regprocedure := 'app_private.company_my_account(text,text,boolean)'::regprocedure;
  original text := pg_get_functiondef(target);
  legacy_owner name := pg_get_userbyid((select proowner from pg_proc where oid=target));
  anchor text := '  EXECUTE format(''UPDATE %I.staff_list SET phone=$1 WHERE id::text=$2 RETURNING phone'',p_company)';
begin
  if legacy_owner in ('anon','authenticated','service_role','authenticator') or
      cardinality(string_to_array(original,anchor))<>2 then
    raise exception 'CENTRAL_ACCOUNT_PATCH_NOT_VERIFIED';
  end if;
  execute format('grant execute on function app_private.allow_legacy_company_account_write(text) to %I',legacy_owner);
  execute replace(original,anchor,
      '  PERFORM app_private.allow_legacy_company_account_write(p_company);'||chr(10)||anchor);
end;
$patch$;
commit;
