-- Direct bKash Tokenized Checkout ledger (owner decision, 27 Nov 2026: no aggregator).
-- One row per payment intent a staff member creates for a customer; the customer pays against it on bKash's hosted page.
-- The database owns the state machine (created → checkout_created → paid | failed | cancelled | expired), the amount
-- check on settlement, trxID uniqueness and company isolation. All access goes through bkash_payment_action().
-- Prepared for review; apply only with the owner's separate migration approval. No seed, no change to existing tables.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;

create table if not exists app_private.bkash_payments(
 id uuid primary key default gen_random_uuid(),
 company text not null references lead_routing.agency(id),
 purpose text not null check(purpose in ('medical','registration','takamol','police_clearance','mofa','service')),
 customer_name text not null check(length(customer_name) between 2 and 120 and customer_name !~ '[[:cntrl:]]'),
 passport_no text check(passport_no is null or passport_no ~ '^[A-Z0-9-]{4,24}$'),
 mobile text check(mobile is null or mobile ~ '^01[3-9][0-9]{8}$'),
 amount_minor bigint not null check(amount_minor between 100 and 50000000),
 currency text not null default 'BDT' check(currency='BDT'),
 status text not null default 'created' check(status in ('created','checkout_created','paid','failed','cancelled','expired')),
 payment_id text unique check(payment_id is null or payment_id ~ '^[A-Za-z0-9]{8,64}$'),
 trx_id text unique check(trx_id is null or trx_id ~ '^[A-Za-z0-9]{6,32}$'),
 payer_reference text check(payer_reference is null or length(payer_reference)<=64),
 receipt_ref text check(receipt_ref is null or length(receipt_ref)<=64),
 note text check(note is null or (length(note) between 1 and 300 and note !~ '[[:cntrl:]]')),
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 paid_at timestamptz,
 check((status='paid') = (trx_id is not null and paid_at is not null))
);
create index if not exists bkash_payments_company_order on app_private.bkash_payments(company,created_at desc,id);
create index if not exists bkash_payments_status on app_private.bkash_payments(company,status) where status in ('created','checkout_created');

create table if not exists app_private.bkash_payment_events(
 seq bigint generated always as identity primary key,
 intent_id uuid references app_private.bkash_payments(id),
 company text not null,
 kind text not null check(kind ~ '^[a-z_.]{3,60}$'),
 detail jsonb not null default '{}'::jsonb,
 actor uuid,
 at timestamptz not null default clock_timestamp()
);
create index if not exists bkash_payment_events_intent on app_private.bkash_payment_events(intent_id,seq);

alter table app_private.bkash_payments enable row level security;
alter table app_private.bkash_payment_events enable row level security;
revoke all on app_private.bkash_payments,app_private.bkash_payment_events from public,anon,authenticated,service_role;
revoke all on sequence app_private.bkash_payment_events_seq_seq from public,anon,authenticated,service_role;

-- Staff standing on the company (Sprint 18 resolution: master_admin, or an active, unexpired agency grant carrying the
-- finance.receipt.create key for the role the client claims). The service role (callback worker) has standing on every
-- company for the settlement actions only; it can never create an intent.
create or replace function app_private.bkash_actor(p_role text,p_company text)
returns table(actor uuid,role text,service boolean) language plpgsql stable security definer set search_path='' as $$
declare uid uuid; keys text[];
begin
 if not exists(select from lead_routing.agency a where a.id=p_company) then raise exception 'INVALID_COMPANY' using errcode='22023'; end if;
 if coalesce(current_setting('request.jwt.claim.role',true),'')='service_role' or current_user='service_role' then
  return query select null::uuid,'service'::text,true; return;
 end if;
 uid:=app_private.s11_actor();
 if uid is null then raise exception 'SIGN_IN_REQUIRED' using errcode='42501'; end if;
 keys:=app_private.s18_effective(coalesce(p_role,'agency_admin'),p_company,uid);
 if keys is null or not ('finance.receipt.create'=any(keys)) then raise exception 'BKASH_ACCESS_DENIED' using errcode='42501'; end if;
 return query select uid,coalesce(p_role,'agency_admin'),false;
end $$;
revoke all on function app_private.bkash_actor(text,text) from public,anon,authenticated,service_role;

create or replace function app_private.bkash_row(p app_private.bkash_payments) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('id',p.id,'company',p.company,'purpose',p.purpose,'customer_name',p.customer_name,'passport_no',p.passport_no,'mobile',p.mobile,
  'amount_minor',p.amount_minor,'currency',p.currency,'status',p.status,'payment_id',p.payment_id,'trx_id',p.trx_id,'payer_reference',p.payer_reference,'receipt_ref',p.receipt_ref,
  'note',p.note,'created_by',p.created_by,'created_at',p.created_at,'updated_at',p.updated_at,'expires_at',p.expires_at,'paid_at',p.paid_at)
$$;

create or replace function public.bkash_payment_action(p_action text,p_role text,p_company text,p_payload jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare a record; p app_private.bkash_payments; v_id uuid; v_status text;
begin
 select * into a from app_private.bkash_actor(p_role,p_company);
 if p_action='create' then
  if a.service then raise exception 'BKASH_ACCESS_DENIED' using errcode='42501'; end if;
  insert into app_private.bkash_payments(company,purpose,customer_name,passport_no,mobile,amount_minor,note,token_hash,created_by,expires_at)
  values(p_company,p_payload->>'purpose',p_payload->>'customerName',nullif(p_payload->>'passportNo',''),nullif(p_payload->>'mobile',''),(p_payload->>'amountMinor')::bigint,
   nullif(p_payload->>'note',''),p_payload->>'tokenHash',a.actor,clock_timestamp()+interval '72 hours') returning * into p;
  insert into app_private.bkash_payment_events(intent_id,company,kind,detail,actor) values(p.id,p_company,'intent.created',jsonb_build_object('amountMinor',p.amount_minor,'purpose',p.purpose),a.actor);
  return app_private.bkash_row(p);
 elsif p_action='by_token' then
  select * into p from app_private.bkash_payments where company=p_company and token_hash=p_payload->>'tokenHash';
  return case when found then app_private.bkash_row(p) end;
 elsif p_action='by_id' then
  select * into p from app_private.bkash_payments where company=p_company and id=(p_payload->>'id')::uuid;
  return case when found then app_private.bkash_row(p) end;
 elsif p_action='by_payment_id' then
  select * into p from app_private.bkash_payments where company=p_company and payment_id=p_payload->>'paymentId';
  return case when found then app_private.bkash_row(p) end;
 elsif p_action='list' then
  return coalesce((select jsonb_agg(app_private.bkash_row(b) order by b.created_at desc) from (select * from app_private.bkash_payments where company=p_company order by created_at desc limit least(coalesce((p_payload->>'limit')::int,100),500)) b),'[]'::jsonb);
 elsif p_action='checkout_created' then
  v_id:=(p_payload->>'id')::uuid;
  select * into p from app_private.bkash_payments where company=p_company and id=v_id for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND' using errcode='P0002'; end if;
  -- failed and cancelled may be retried with a new bKash payment; paid and expired are final.
  if p.status in ('paid','expired') then raise exception 'PAYMENT_CLOSED'; end if;
  if p.expires_at<clock_timestamp() then update app_private.bkash_payments set status='expired',updated_at=clock_timestamp() where id=v_id; raise exception 'PAYMENT_LINK_EXPIRED'; end if;
  update app_private.bkash_payments set status='checkout_created',payment_id=p_payload->>'paymentId',updated_at=clock_timestamp() where id=v_id returning * into p;
  insert into app_private.bkash_payment_events(intent_id,company,kind,detail,actor) values(v_id,p_company,'checkout.created',jsonb_build_object('paymentId',p.payment_id),a.actor);
  return app_private.bkash_row(p);
 elsif p_action='settle' then
  v_id:=(p_payload->>'id')::uuid; v_status:=p_payload->>'status';
  select * into p from app_private.bkash_payments where company=p_company and id=v_id for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND' using errcode='P0002'; end if;
  if v_status='paid' then
   if p.status='paid' then
    if p.trx_id=p_payload->>'trxId' then return app_private.bkash_row(p); end if;
    raise exception 'PAYMENT_ALREADY_SETTLED';
   end if;
   if p.amount_minor<>(p_payload->>'amountMinor')::bigint then raise exception 'PAYMENT_AMOUNT_MISMATCH'; end if;
   update app_private.bkash_payments set status='paid',trx_id=p_payload->>'trxId',payer_reference=nullif(p_payload->>'payerReference',''),
    paid_at=coalesce((p_payload->>'paidAt')::timestamptz,clock_timestamp()),updated_at=clock_timestamp() where id=v_id returning * into p;
   insert into app_private.bkash_payment_events(intent_id,company,kind,detail,actor) values(v_id,p_company,'payment.paid',jsonb_build_object('trxId',p.trx_id,'amountMinor',p.amount_minor),a.actor);
  elsif v_status in ('failed','cancelled','expired') then
   if p.status='paid' then raise exception 'PAYMENT_ALREADY_SETTLED'; end if;
   update app_private.bkash_payments set status=v_status,updated_at=clock_timestamp() where id=v_id returning * into p;
   insert into app_private.bkash_payment_events(intent_id,company,kind,detail,actor) values(v_id,p_company,'payment.'||v_status,jsonb_build_object('reason',p_payload->>'reason'),a.actor);
  else raise exception 'INVALID_STATUS' using errcode='22023'; end if;
  return app_private.bkash_row(p);
 elsif p_action='receipt_linked' then
  update app_private.bkash_payments set receipt_ref=p_payload->>'receiptRef',updated_at=clock_timestamp() where company=p_company and id=(p_payload->>'id')::uuid;
  if not found then raise exception 'PAYMENT_NOT_FOUND' using errcode='P0002'; end if;
  insert into app_private.bkash_payment_events(intent_id,company,kind,detail,actor) values((p_payload->>'id')::uuid,p_company,'receipt.linked',jsonb_build_object('receiptRef',p_payload->>'receiptRef'),a.actor);
  return 'null'::jsonb;
 elsif p_action='event' then
  insert into app_private.bkash_payment_events(intent_id,company,kind,detail,actor) values((p_payload->>'id')::uuid,p_company,p_payload->>'kind',coalesce(p_payload->'detail','{}'::jsonb),a.actor);
  return 'null'::jsonb;
 end if;
 raise exception 'INVALID_ACTION' using errcode='22023';
end $$;
revoke all on function public.bkash_payment_action(text,text,text,jsonb) from public,anon;
grant execute on function public.bkash_payment_action(text,text,text,jsonb) to authenticated,service_role;
commit;
