-- Bind independently reviewed terms to the existing Sprint 15 partial-cash receipt writer.
-- No operational record is changed by this migration or by review/approval.
begin;
set local lock_timeout='5s';

-- Keep original terms and the FK to the retained task over downgrade and reapplication.
create table if not exists app_private.s18_receipt_terms (
  task_id uuid primary key references app_private.s18_tasks(id),
  posting_request uuid not null unique default gen_random_uuid(),
  account_id uuid not null,
  amount numeric(14,2) not null check(amount>0 and amount<=10000000000),
  balance_revision text not null check(balance_revision ~ '^[0-9a-f]{64}$')
);
alter table app_private.s18_receipt_terms enable row level security;
revoke all on app_private.s18_receipt_terms from public,anon,authenticated,service_role;
create or replace trigger s18_immutable_receipt_terms before update or delete or truncate
on app_private.s18_receipt_terms for each statement execute function app_private.s11_protect_audit();

create function app_private.s18_prepare_receipt(task_key uuid,cash_account uuid,amount_text text,balance_revision text)
returns void language plpgsql set search_path='' as $$
declare t app_private.s18_tasks; who uuid:=app_private.s11_actor(); options jsonb; due numeric;
begin
  select * into strict t from app_private.s18_tasks where id=task_key;
  if who is null or t.module<>'finance' or t.creator<>who or t.assignee<>who or t.creator_role<>'finance_staff'
    or t.assignee_role<>'finance_staff' or t.status<>'assigned' then raise insufficient_privilege;end if;
  if amount_text is null or amount_text !~ '^(0|[1-9][0-9]{0,10})(\.[0-9]{1,2})?$'
    or balance_revision is null or balance_revision !~ '^[0-9a-f]{64}$' or cash_account is null then
    raise exception 'INVALID_RECEIPT_TERMS' using errcode='22023';end if;
  options:=public.s15_staff_receipt_options('finance_staff',t.agency,t.record_id,0,1);
  if options->>'available' is distinct from 'true' then raise exception 'RECEIPT_WRITER_UNAVAILABLE' using errcode='55000';end if;
  if not exists(select from jsonb_array_elements(options->'accounts') a where a->>'id'=cash_account::text) then raise insufficient_privilege;end if;
  select (p->>'due')::numeric into due from jsonb_array_elements(options->'passports') p
    where p->>'id'=t.record_id and p->>'revision'=balance_revision;
  if due is null then raise exception 'STALE_OR_UNAVAILABLE_BALANCE' using errcode='40001';end if;
  if amount_text::numeric<=0 or amount_text::numeric>=due or amount_text::numeric>10000000000 then
    raise exception 'INVALID_PARTIAL_PAYMENT' using errcode='22023';end if;
  insert into app_private.s18_receipt_terms(task_id,account_id,amount,balance_revision) values(task_key,cash_account,amount_text::numeric,balance_revision);
end $$;

create function app_private.s18_receipt_terms(task_key uuid) returns jsonb language sql stable set search_path='' as $$
  -- Called after role, tenant, source and workflow visibility checks by the core reader.
  select jsonb_build_object('amount',f.amount::text,'accountId',case when t.creator=auth.uid() then f.account_id end,
    'accountRef',left(encode(sha256(convert_to(f.account_id::text,'UTF8')),'hex'),12))
  from app_private.s18_receipt_terms f join app_private.s18_tasks t on t.id=f.task_id
  where f.task_id=task_key and t.module='finance'
$$;

create function app_private.s18_post_receipt(task_key uuid) returns void language plpgsql set search_path='' as $$
declare t app_private.s18_tasks; f app_private.s18_receipt_terms; who uuid:=app_private.s11_actor(); posted jsonb; native_org uuid;
begin
  select * into strict t from app_private.s18_tasks where id=task_key for update;
  select * into strict f from app_private.s18_receipt_terms where task_id=t.id;
  if who is null or t.module<>'finance' or t.status<>'approved' or t.creator<>who or t.assignee<>who or t.submitted_by is distinct from who
    or t.creator_role<>'finance_staff' or t.assignee_role<>'finance_staff' or t.verified_by is null or t.decided_by is null
    or who in (t.verified_by,t.decided_by) or t.verified_by=t.decided_by then raise insufficient_privilege;end if;
  if t.expires_at is null or t.expires_at<=clock_timestamp() then raise exception 'APPROVAL_EXPIRED' using errcode='40001';end if;
  if not coalesce(app_private.s18_effective(t.verified_role,t.agency,t.verified_by) @> array['finance.payment.verify','workflow.approve'],false)
    or not coalesce(app_private.s18_effective(t.decided_role,t.agency,t.decided_by) @> array['finance.payment.approve','workflow.approve'],false)
    then raise insufficient_privilege;end if;
  -- The caller's checked, confirmed execution command owns all grant and task locks.
  -- The native writer rechecks passport ownership, balance version, account and posting authority and posts atomically.
  native_org:=app_private.s15_collector(t.agency);
  if native_org is null then raise insufficient_privilege;end if;
  perform pg_advisory_xact_lock(hashtextextended(native_org::text,0));
  -- A previously recorded native transfer cannot attest a new workflow execution.
  if exists(select from app_private.s15_posted_requests n where n.org=native_org and n.request_id=f.posting_request)
    then raise exception 'POSTING_REQUEST_ALREADY_USED' using errcode='40001';end if;
  posted:=public.s15_staff_receipt_create('finance_staff',t.agency,t.record_id::bigint,f.account_id,f.posting_request,
    f.amount::text,f.balance_revision,true);
  if posted->>'ok' is distinct from 'true' or posted->>'status' is distinct from 'approved' or
    not exists(select from app_private.s15_posted_requests h where h.actor=who and h.agency=t.agency
      and h.org=native_org and h.request_id=f.posting_request and h.receipt_id::text=posted->>'id') then
    raise exception 'POSTING_UNCONFIRMED' using errcode='55000';end if;
end $$;

revoke all on function app_private.s18_prepare_receipt(uuid,uuid,text,text),app_private.s18_receipt_terms(uuid),
  app_private.s18_post_receipt(uuid) from public,anon,authenticated,service_role;
commit;
