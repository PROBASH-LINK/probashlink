-- Closed business implementation for mahmuda. No customer role, worker or provider grant.
-- Enabling the application requires tested Central session revocation, target role/record checks,
-- scoped server credentials, native trigger/constraint parity, private bytes and local business settings.
BEGIN;
SET LOCAL lock_timeout='3s';
SELECT pg_advisory_xact_lock(hashtextextended('mahmuda:native-finance-actions',0));
DO $guard$
DECLARE missing text;
BEGIN
 IF NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') THEN RAISE EXCEPTION 'FINANCE_PROJECT_MISMATCH'; END IF;
 SELECT string_agg(s,', ' ORDER BY s) INTO missing FROM unnest(ARRAY['app_private.staff_edit_aliases(text,bigint)', 'auth.jwt()', 'auth.uid()', 'mahmuda_private.finance_actor()', 'mahmuda_private.finance_amount(text, boolean)', 'mahmuda_private.finance_base_paid(bigint)', 'mahmuda_private.finance_can_operate(uuid, bigint)', 'mahmuda_private.finance_can_view(uuid, bigint)', 'mahmuda_private.finance_check_payment_reference(text, uuid, bigint)', 'mahmuda_private.finance_current_policy()', 'mahmuda_private.finance_enabled()', 'mahmuda_private.finance_event(text, bigint, uuid, text, text, numeric, uuid, text, timestamp with time zone)', 'mahmuda_private.finance_is_master(uuid)', 'mahmuda_private.finance_present_service(mahmuda_private.finance_services)', 'mahmuda_private.finance_private_summary(bigint)', 'mahmuda_private.finance_proof(text)', 'mahmuda_private.finance_sync(bigint, uuid)', 'mahmuda_private.finance_validate_terms(jsonb)', 'mahmuda_private.staff_role(uuid)', 'public.company_payment_merchant(text,text)']) AS signatures(s)
 WHERE to_regprocedure(s) IS NULL;
 IF missing IS NOT NULL THEN RAISE EXCEPTION 'FINANCE_ACTION_DEPENDENCIES_MISSING: %',missing; END IF;
 SELECT string_agg(s,', ' ORDER BY s) INTO missing FROM unnest(ARRAY['company_binding_private.payment_merchant', 'mahmuda.money_receipts', 'mahmuda.passport_costs', 'mahmuda.passport_list', 'mahmuda.staff_list', 'mahmuda_private.finance_adjustments', 'mahmuda_private.finance_bookings', 'mahmuda_private.finance_costs', 'mahmuda_private.finance_costs_effective', 'mahmuda_private.finance_documents', 'mahmuda_private.finance_events', 'mahmuda_private.finance_events_effective', 'mahmuda_private.finance_office_closures', 'mahmuda_private.finance_office_costs', 'mahmuda_private.finance_office_costs_effective', 'mahmuda_private.finance_office_remittances', 'mahmuda_private.finance_passports', 'mahmuda_private.finance_payments', 'mahmuda_private.finance_policy_versions', 'mahmuda_private.finance_requests', 'mahmuda_private.finance_service_refunds', 'mahmuda_private.finance_services', 'mahmuda_private.finance_settings', 'mahmuda_private.memberships', 'mahmuda_private.operations_details', 'paid_services_private.payments', 'paid_services_private.requests']) AS names(s)
 LEFT JOIN pg_class r ON r.oid=to_regclass(s)
 WHERE r.oid IS NULL OR NOT ((r.relkind='v' AND coalesce('security_invoker=true'=ANY(r.reloptions),false))
   OR (r.relkind IN ('r','p') AND r.relrowsecurity));
 IF missing IS NOT NULL THEN RAISE EXCEPTION 'FINANCE_ACTION_RELATION_NOT_READY: %',missing; END IF;
END
$guard$;
DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_server_service(uuid, uuid)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_server_service(p_actor uuid, p_service uuid)
 RETURNS mahmuda_private.finance_services
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare s mahmuda_private.finance_services;begin
 if coalesce(auth.jwt()->>'role','')<>'service_role'or p_actor is null or mahmuda_private.staff_role(p_actor)is null then raise exception 'SERVER_ACTOR_REQUIRED'using errcode='42501';end if;
 select *into s from mahmuda_private.finance_services where id=p_service;if not found or not mahmuda_private.finance_can_view(p_actor,s.passport_id)then raise exception 'SERVICE_ACCESS_DENIED'using errcode='42501';end if;return s;
end$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_server_service(uuid, uuid) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_office_summary(uuid, bigint)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_office_summary(p_actor uuid, p_id bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with eligible as(select f.*,mahmuda_private.finance_base_paid(f.passport_id)base_paid from mahmuda_private.finance_passports f where mahmuda_private.finance_can_view(p_actor,f.passport_id)and(p_id is null or f.passport_id=p_id)),
 calculated as(select f.*,
 coalesce((select sum(e.amount)from mahmuda_private.finance_events_effective e where e.passport_id=f.passport_id and e.kind=case when f.cancelled_at is null then'office_due'else'office_paid'end and e.milestone='commission'),0)commission_accrued,
 coalesce((select sum(e.amount)from mahmuda_private.finance_events_effective e where e.passport_id=f.passport_id and e.kind=case when f.cancelled_at is null then'office_due'else'office_paid'end and e.milestone='reimbursement'),0)reimbursement_accrued,
 coalesce((select sum(e.amount)from mahmuda_private.finance_events_effective e where e.passport_id=f.passport_id and e.kind='office_paid'),0)office_paid,
 coalesce((select sum(coalesce(c.work_visa_cost,0)+coalesce(c.visa_processing_cost,0)+coalesce(c.ticket_cost,0)+coalesce(c.job_arrangement_cost,0)+coalesce(c.kafeel_refund,0))from mahmuda.passport_costs c where c.passport_id=f.passport_id),0)+coalesce((select(value->>'other_costs')::numeric from mahmuda_private.operations_details d where d.passport_id=f.passport_id),0)legacy_cost,
 exists(select 1 from mahmuda_private.finance_office_closures c where c.passport_id=f.passport_id and c.cost_revision=f.office_cost_revision)and(f.cancelled_at is not null or(f.delivered_at is not null and f.base_paid=f.base_amount))complete
 from eligible f),
 totals as(select coalesce(sum(base_amount),0)contract,coalesce(sum(base_paid),0)collected,coalesce(sum(base_amount-base_paid),0)outstanding,coalesce(sum((terms->>'officeBudget')::numeric),0)budget,coalesce(sum((terms->>'commissionAmount')::numeric),0)commission_budget,coalesce(sum((terms->>'medicalStaffAmount')::numeric+(terms->>'baseStaffAmount')::numeric+(terms->>'deliveryStaffAmount')::numeric),0)staff_budget,coalesce(sum((terms->>'officeAllowance')::numeric),0)allowance,coalesce(sum(commission_accrued),0)commission_accrued,coalesce(sum(reimbursement_accrued),0)reimbursement_accrued,coalesce(sum(office_paid),0)office_paid,coalesce(sum(legacy_cost),0)legacy_cost,count(*)filter(where not complete)incomplete from calculated),
 costs as(select coalesce(sum(c.amount),0)amount from mahmuda_private.finance_office_costs_effective c where(c.passport_id in(select passport_id from eligible)or(c.passport_id is null and p_id is null)))
 select jsonb_build_object('baseContractValue',t.contract,'baseCollected',t.collected,'baseOutstanding',t.outstanding,'budgetAllocated',t.budget,'commissionBudget',t.commission_budget,'staffBudget',t.staff_budget,'officeAllowanceBudget',t.allowance,'actualOfficeCosts',t.legacy_cost+c.amount,'commissionAccrued',t.commission_accrued,'reimbursementAccrued',t.reimbursement_accrued,'officePaid',t.office_paid,'outstandingToMiraj',greatest(t.commission_accrued+t.reimbursement_accrued-t.office_paid,0),'cashResult',t.collected-t.office_paid-t.legacy_cost-c.amount,'recordedResult',t.collected-t.commission_accrued-t.reimbursement_accrued-t.legacy_cost-c.amount,'profitComplete',t.incomplete=0,'profit',case when t.incomplete=0 then t.collected-t.commission_accrued-t.reimbursement_accrued-t.legacy_cost-c.amount end,'incompletePassports',t.incomplete)from totals t cross join costs c
$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_office_summary(uuid, bigint) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_read_v1(bigint)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_read_v1(p_passport_id bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a uuid:=mahmuda_private.finance_actor();master boolean:=mahmuda_private.finance_is_master(a);r jsonb;begin
 if p_passport_id is not null and not mahmuda_private.finance_can_view(a,p_passport_id)then raise exception 'PASSPORT_ACCESS_DENIED'using errcode='42501';end if;
 with eligible as(select f.*,p.name,p.passport_no from mahmuda_private.finance_passports f join mahmuda.passport_list p on p.id=f.passport_id where mahmuda_private.finance_can_view(a,p.id)and(p_passport_id is null or p.id=p_passport_id))
 select jsonb_build_object('context',jsonb_build_object('company','mahmuda','role',mahmuda_private.staff_role(a),'isMaster',master,'userId',a,'enabled',(select enabled from mahmuda_private.finance_settings where singleton)),
 'passports',coalesce((select jsonb_agg(jsonb_build_object('id',f.passport_id,'name',f.name,'passportNo',f.passport_no,'staffName',f.staff_label,'staffId',f.staff_id,'baseAmount',f.base_amount,'basePaid',mahmuda_private.finance_base_paid(f.passport_id),'baseDue',f.base_amount-mahmuda_private.finance_base_paid(f.passport_id),'revision',f.revision,'cancelledAt',f.cancelled_at,'stampedAt',f.stamped_at,'deliveredAt',f.delivered_at,'enteredBy',f.entered_by,'canOperate',mahmuda_private.finance_can_operate(a,f.passport_id))order by f.passport_id desc)from eligible f),'[]'),
 'legacyPassports',case when master then coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'passportNo',p.passport_no,'staffName',p.staff,'staffId',(select case when count(*)=1 then min(st.id)end from mahmuda.staff_list st where lower(btrim(p.staff))=any(app_private.staff_edit_aliases('mahmuda',st.id))),'baseAmount',p.amount,'basePaid',p.paid)order by p.id desc)from mahmuda.passport_list p where not exists(select 1 from mahmuda_private.finance_passports f where f.passport_id=p.id)and p.age is distinct from 9999),'[]')else'[]'::jsonb end,
 'services',coalesce((select jsonb_agg(mahmuda_private.finance_present_service(s)order by s.created_at desc)from mahmuda_private.finance_services s where s.passport_id in(select passport_id from eligible)),'[]'),
 'customerCollections',coalesce((select jsonb_agg(jsonb_build_object('passportId',e.passport_id,'serviceId',e.service_id,'amount',e.amount,'actor',e.actor,'proof',e.proof,'collectedAt',e.due_at,'method',e.metadata->>'method')order by e.created_at desc)from mahmuda_private.finance_events_effective e where e.kind='customer_collection'and e.passport_id in(select passport_id from eligible)),'[]'),
 'milestones',coalesce((select jsonb_agg(jsonb_build_object('passportId',e.passport_id,'key',e.milestone,'amount',e.amount,'earnedAt',e.due_at,'paid',coalesce(x.paid,0),'outstanding',greatest(e.amount-coalesce(x.paid,0),0)))from mahmuda_private.finance_events_effective e left join lateral(select sum(p.amount)paid from mahmuda_private.finance_events_effective p where p.passport_id=e.passport_id and p.kind='staff_paid'and p.milestone=e.milestone)x on true where e.kind='staff_due'and e.passport_id in(select passport_id from eligible)),'[]'),
 'settlements',coalesce((select jsonb_agg(jsonb_build_object('passportId',e.passport_id,'key',e.milestone,'amount',e.amount,'dueAt',e.due_at,'paid',coalesce(x.paid,0),'outstanding',case when f.cancelled_at is not null then 0 else greatest(e.amount-coalesce(x.paid,0),0)end,'voided',f.cancelled_at is not null))from mahmuda_private.finance_events_effective e join eligible f on f.passport_id=e.passport_id left join lateral(select sum(p.amount)paid from mahmuda_private.finance_events_effective p where p.passport_id=e.passport_id and p.kind='office_paid'and p.milestone=e.milestone)x on true where e.kind='office_due'),'[]'))into r;
 if master then r:=r||jsonb_build_object('privateCosts',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'passportId',c.passport_id,'serviceId',c.service_id,'amount',c.amount,'category',c.category,'note',c.note,'proof',c.proof,'coveredElsewhere',c.covered_elsewhere,'createdAt',c.created_at,'expenseDate',c.expense_date,'campaign',c.campaign)order by c.created_at desc)from mahmuda_private.finance_costs_effective c where p_passport_id is null or c.passport_id=p_passport_id),'[]'),
 'privateSummary',jsonb_build_object('serviceRevenue',(select coalesce(sum(amount),0)from mahmuda_private.finance_events_effective where kind='service_revenue'and(p_passport_id is null or passport_id=p_passport_id)),'serviceCosts',(select coalesce(sum(amount),0)from mahmuda_private.finance_costs_effective where service_id is not null and(p_passport_id is null or passport_id=p_passport_id)),'unresolvedManpowerCount',(select count(*)from mahmuda_private.finance_services s where s.service='manpower'and s.payment_state='paid'and(p_passport_id is null or s.passport_id=p_passport_id)and not exists(select 1 from mahmuda_private.finance_costs_effective c where c.service_id=s.id and c.category in('manpower_actual','service_not_incurred'))),'commissionReceivable',(select coalesce(sum((v->>'outstanding')::numeric),0)from jsonb_array_elements(r->'settlements')v where v->>'key'='commission'),'commissionReceived',(select coalesce(sum(amount),0)from mahmuda_private.finance_events_effective where kind='office_paid'and milestone='commission'and(p_passport_id is null or passport_id=p_passport_id)),'staffAdvanced',(select coalesce(sum(amount),0)from mahmuda_private.finance_events_effective where kind='staff_paid'and(p_passport_id is null or passport_id=p_passport_id)),'reimbursementReceived',(select coalesce(sum(amount),0)from mahmuda_private.finance_events_effective where kind='office_paid'and milestone='reimbursement'and(p_passport_id is null or passport_id=p_passport_id)),'marketingCosts',(select coalesce(sum(amount),0)from mahmuda_private.finance_costs_effective where category in('advertising','video')and(p_passport_id is null or passport_id=p_passport_id))));r:=jsonb_set(r,'{privateSummary}',r->'privateSummary'||mahmuda_private.finance_private_summary(p_passport_id));end if;return r;
end$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_read_v1(bigint) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_command_v1(uuid, text, jsonb, bigint)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_command_v1(p_request_id uuid, p_action text, p_payload jsonb, p_expected_revision bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare a uuid:=mahmuda_private.finance_actor();master boolean:=mahmuda_private.finance_is_master(a);role_name text:=mahmuda_private.staff_role(a);f mahmuda_private.finance_passports;s mahmuda_private.finance_services;previous mahmuda_private.finance_requests;p mahmuda.passport_list;d mahmuda_private.finance_documents;pid bigint;sid uuid;action text:=p_action;n numeric;paid numeric;owed numeric;price numeric;cyc integer;slots integer;k text;proof text;booked timestamptz;result jsonb;owner_id bigint;count_owner integer;doc_id uuid;stamp text;
begin
 if mahmuda_private.staff_role(auth.uid())='operations' and (p_action is null or p_action not in('create_service','submit_manual_payment','submit_payment','record_medical_booking','record_takamul_booking','record_training_completion','record_service_completion')) then raise exception 'OPERATIONS_SERVICE_ONLY' using errcode='42501';end if;
 perform mahmuda_private.finance_enabled();
 if p_request_id is null or p_payload is null or jsonb_typeof(p_payload)<>'object'or length(p_payload::text)>12000 then raise exception 'INVALID_INPUT'using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('mahmuda-finance-request:'||p_request_id::text,0));
 select *into previous from mahmuda_private.finance_requests where request_id=p_request_id;
 if found then if previous.actor<>a or previous.action<>p_action or previous.payload<>p_payload then raise exception 'REQUEST_CONFLICT'using errcode='PT409';end if;return previous.result;end if;
 if action='submit_payment'then action:='submit_manual_payment';elsif action='record_general_expense'then action:='record_marketing_cost';end if;
 if action not in('enroll_existing','create_service','submit_manual_payment','approve_manual_payment','reject_manual_payment','record_medical_booking','record_takamul_booking','record_training_completion','record_service_cost','record_marketing_cost','record_staff_payment','record_office_payment','cancel_passport','record_base_refund','record_refund_exception','record_customer_collection','record_service_completion')then raise exception 'INVALID_ACTION'using errcode='22023';end if;
 pid:=nullif(p_payload->>'passportId','')::bigint;sid:=nullif(p_payload->>'serviceId','')::uuid;
 if sid is not null then select *into s from mahmuda_private.finance_services where id=sid for update;if not found then raise exception 'SERVICE_NOT_FOUND'using errcode='P0002';end if;if pid is not null and pid<>s.passport_id then raise exception 'PASSPORT_SERVICE_MISMATCH'using errcode='42501';end if;pid:=s.passport_id;if p_expected_revision is distinct from s.revision then raise exception 'RECORD_CHANGED'using errcode='PT409';end if;end if;
 if pid is not null and action<>'enroll_existing'then select *into f from mahmuda_private.finance_passports where passport_id=pid for update;if not found then raise exception 'LEGACY_PASSPORT_RECONCILIATION_REQUIRED'using errcode='PT409';end if;if not mahmuda_private.finance_can_view(a,pid)then raise exception 'PASSPORT_ACCESS_DENIED'using errcode='42501';end if;if sid is null and p_expected_revision is distinct from f.revision then raise exception 'RECORD_CHANGED'using errcode='PT409';end if;end if;
 if action in('approve_manual_payment','reject_manual_payment','record_service_cost','record_marketing_cost','record_staff_payment','record_office_payment','enroll_existing','record_refund_exception')and not master then raise exception 'MASTER_ONLY'using errcode='42501';end if;
 if action in('cancel_passport','record_base_refund')and role_name not in('owner','admin')then raise exception 'COMPANY_ADMIN_REQUIRED'using errcode='42501';end if;
 if action in('record_medical_booking','record_takamul_booking','record_training_completion','record_service_completion')and not mahmuda_private.finance_can_operate(a,pid)then raise exception 'OPERATION_ACCESS_DENIED'using errcode='42501';end if;
 if f.cancelled_at is not null and action not in('record_staff_payment','record_service_cost','record_marketing_cost','record_refund_exception','record_base_refund')then raise exception 'CANCELLED_CONTRACT_LOCKED'using errcode='PT409';end if;
 if action='enroll_existing'then
  if pid is null or p_payload->>'acknowledgeLegacy'is distinct from'true'then raise exception 'RECONCILIATION_REQUIRED'using errcode='22023';end if;
  proof:=mahmuda_private.finance_proof(p_payload->>'reason');select *into p from mahmuda.passport_list where id=pid for update;if not found or p.amount<>350000 or p.paid<0 or p.paid>350000 or p.due is distinct from p.amount-p.paid then raise exception 'LEGACY_BALANCE_REQUIRES_REVIEW'using errcode='PT409';end if;
  if exists(select 1 from paid_services_private.requests q where q.company='mahmuda'and(q.passport_id=pid or upper(btrim(q.passport_no))=upper(btrim(p.passport_no)))and q.payment_state in('checkout_creating','checkout_ready','payment_pending','payment_review'))then raise exception 'LEGACY_CHECKOUT_RECONCILIATION_REQUIRED'using errcode='PT409';end if;
  if exists(select 1 from mahmuda_private.finance_passports where passport_id=pid)then raise exception 'ALREADY_ENROLLED'using errcode='PT409';end if;
  owner_id:=(p_payload->>'staffId')::bigint;select count(*)into count_owner from mahmuda.staff_list st where st.id=owner_id and lower(btrim(p.staff))=any(app_private.staff_edit_aliases('mahmuda',st.id));if count_owner<>1 then raise exception 'BENEFICIARY_MISMATCH'using errcode='22023';end if;
  n:=mahmuda_private.finance_amount(p_payload->>'openingBasePaid',true);select coalesce(sum(amount),0)into paid from mahmuda.money_receipts where passport_id=pid and status='Approved'and purpose='Visa Payment';if n<>p.paid or paid>n then raise exception 'OPENING_BALANCE_MISMATCH'using errcode='PT409';end if;
  insert into mahmuda_private.finance_passports(passport_id,policy_version,staff_id,staff_label,entered_by,opening_base_paid,adopted,adoption_proof,medical_booked_at)values(pid,(select policy_version from mahmuda_private.finance_settings where singleton),owner_id,p.staff,a,n-paid,true,proof,nullif(p_payload->>'medicalBookedAt','')::timestamptz);
  if nullif(p_payload->>'medicalBookedAt','')is not null then perform mahmuda_private.finance_proof(p_payload->>'medicalProof');end if;perform mahmuda_private.finance_sync(pid,a);
  foreach k in array array['medical','base_payment','delivery']loop n:=mahmuda_private.finance_amount(coalesce(p_payload->'openingStaffPaid'->>k,'0'),true);if n>0 then select coalesce(sum(amount),0)into owed from mahmuda_private.finance_events_effective where passport_id=pid and kind='staff_due'and milestone=k;if n>owed then raise exception 'OPENING_STAFF_PAYMENT_EXCEEDS_EARNED'using errcode='PT409';end if;perform mahmuda_private.finance_event('opening-staff:'||pid||':'||k,pid,null,'staff_paid',k,n,a,proof);end if;end loop;
  foreach k in array array['commission','reimbursement']loop n:=mahmuda_private.finance_amount(coalesce(p_payload->>case k when'commission'then'openingOfficeCommissionPaid'else'openingOfficeReimbursementPaid'end,'0'),true);if n>(case k when'commission'then 20000 else 8000 end)then raise exception 'INVALID_OPENING_OFFICE_PAYMENT'using errcode='22023';end if;if n>0 then perform mahmuda_private.finance_event('opening-office:'||pid||':'||k,pid,null,'office_paid',k,n,a,proof);end if;end loop;
 elsif action='create_service'then
  if pid is null then raise exception 'PASSPORT_REQUIRED'using errcode='22023';end if;k:=p_payload->>'service';price:=case when k='mofa_finger'then 5000 else (f.terms->>case k when'medical'then'medicalFee'when'takamul_normal'then'takamulNormalFee'when'takamul_premium'then'takamulPremiumFee'when'training'then'trainingFee'when'manpower'then'manpowerFee'end)::numeric end;if price is null then raise exception 'INVALID_SERVICE'using errcode='22023';end if;
  if exists(select 1 from paid_services_private.requests q join mahmuda.passport_list legacy_passport on legacy_passport.id=pid where q.company='mahmuda'and(q.passport_id=pid or upper(btrim(q.passport_no))=upper(btrim(legacy_passport.passport_no)))and q.payment_state='paid'and q.service=case when k in('takamul_normal','takamul_premium')then'takamul'else k end)then raise exception 'LEGACY_PAID_SERVICE_RECONCILIATION_REQUIRED'using errcode='PT409';end if;
  if k='training'and coalesce(p_payload->>'job','')not in('coffee_shop','restaurant','barista')then raise exception 'TRAINING_JOB_REQUIRED'using errcode='22023';end if;
  if k<>'takamul_normal'and exists(select 1 from mahmuda_private.finance_services where passport_id=pid and service=k)then raise exception 'SERVICE_ALREADY_EXISTS'using errcode='PT409';end if;
  if k in('takamul_normal','takamul_premium')and exists(select 1 from mahmuda_private.finance_services where passport_id=pid and service in('takamul_normal','takamul_premium')and(service<>k or payment_state<>'paid'or bookings_used<max_bookings))then raise exception 'TAKAMUL_CURRENT_ORDER_UNFINISHED'using errcode='PT409';end if;
  select coalesce(max(cycle),0)+1 into cyc from mahmuda_private.finance_services where passport_id=pid and service=k;slots:=case k when'takamul_premium'then 3 when'takamul_normal'then 1 when'medical'then 1 else 0 end;
  insert into mahmuda_private.finance_services(id,passport_id,service,cycle,amount,job,created_by,max_bookings)values(p_request_id,pid,k,cyc,price,case when k='training'then p_payload->>'job'end,a,slots)returning *into s;sid:=s.id;
 elsif action='record_customer_collection'then
  if sid is null then raise exception 'SERVICE_REQUIRED'using errcode='22023';end if;n:=mahmuda_private.finance_amount(p_payload->>'amount');proof:=mahmuda_private.finance_proof(p_payload->>'proof');booked:=coalesce(nullif(p_payload->>'collectedAt','')::timestamptz,now());if booked>now()+interval'5 minutes'then raise exception 'INVALID_COLLECTION_DATE'using errcode='22023';end if;
  select coalesce(sum(amount),0)into paid from mahmuda_private.finance_events_effective where service_id=s.id and kind='customer_collection';if n>s.amount-paid then raise exception 'COLLECTION_EXCEEDS_SERVICE_PRICE'using errcode='PT409';end if;
  insert into mahmuda_private.finance_events(event_key,passport_id,service_id,kind,amount,actor,proof,due_at,metadata)values('customer-collection:'||p_request_id,pid,s.id,'customer_collection',n,a,proof,booked,jsonb_build_object('method',left(coalesce(p_payload->>'method','recorded'),80)));
 elsif action='submit_manual_payment'then
  if sid is null or s.payment_state not in('awaiting_payment','manual_rejected')then raise exception 'PAYMENT_ALREADY_STARTED'using errcode='PT409';end if;
  proof:=mahmuda_private.finance_proof(p_payload->>'reference');perform mahmuda_private.finance_check_payment_reference(proof,s.id);doc_id:=coalesce(nullif(p_payload->>'documentRef',''),nullif(p_payload->>'documentId',''))::uuid;
  select *into d from mahmuda_private.finance_documents where id=doc_id and service_id=s.id and actor=a and ready;if not found then raise exception 'BOUND_PAYMENT_DOCUMENT_REQUIRED'using errcode='42501';end if;
  booked:=coalesce(nullif(p_payload->>'paidAt','')::timestamptz,now());if booked>now()+interval'5 minutes'then raise exception 'INVALID_PAYMENT_DATE'using errcode='22023';end if;
  update mahmuda_private.finance_services set payment_state='manual_submitted',manual_reference=proof,manual_document=d.id::text,manual_actor=a where id=s.id;
  if s.service='medical'then update mahmuda_private.finance_passports set medical_booked_at=coalesce(medical_booked_at,booked)where passport_id=pid;perform mahmuda_private.finance_sync(pid,a);end if;
 elsif action in('approve_manual_payment','reject_manual_payment')then
  if sid is null or s.payment_state<>'manual_submitted'then raise exception 'MANUAL_PAYMENT_NOT_PENDING'using errcode='PT409';end if;proof:=mahmuda_private.finance_proof(p_payload->>'proof');
  if action='approve_manual_payment'then perform mahmuda_private.finance_check_payment_reference(s.manual_reference,s.id);end if;
  update mahmuda_private.finance_services set payment_state=case action when'approve_manual_payment'then'paid'else'manual_rejected'end,paid_at=case when action='approve_manual_payment'then now()end,manual_review_proof=proof where id=s.id;
  if action='approve_manual_payment'then perform mahmuda_private.finance_event('service-revenue:'||s.id,pid,s.id,'service_revenue',s.service,s.amount,a,proof);end if;
 elsif action in('record_medical_booking','record_takamul_booking')then
  if sid is null or(action='record_medical_booking'and s.service<>'medical')or(action='record_takamul_booking'and s.service not in('takamul_normal','takamul_premium'))then raise exception 'WRONG_SERVICE'using errcode='22023';end if;
  if(s.service='medical'and s.payment_state not in('manual_submitted','paid'))or(s.service<>'medical'and s.payment_state<>'paid')then raise exception 'PREPAYMENT_REQUIRED'using errcode='PT409';end if;
  if s.work_state='completed'or s.bookings_used>=s.max_bookings then raise exception 'BOOKING_LIMIT_REACHED'using errcode='PT409';end if;
  proof:=mahmuda_private.finance_proof(p_payload->>'proof');if exists(select 1 from mahmuda_private.finance_bookings b where b.service_id=s.id and lower(btrim(b.proof))=lower(btrim(proof)))then raise exception 'BOOKING_ALREADY_RECORDED'using errcode='PT409';end if;booked:=coalesce(nullif(p_payload->>'bookedAt','')::timestamptz,now());if booked>now()+interval'5 minutes'then raise exception 'BOOKING_PROOF_DATE_IN_FUTURE'using errcode='22023';end if;
  insert into mahmuda_private.finance_bookings(id,service_id,slot,proof,booked_at,actor)values(p_request_id,s.id,s.bookings_used+1,proof,booked,a);
  update mahmuda_private.finance_services set bookings_used=bookings_used+1,work_state='booked'where id=s.id;
  insert into mahmuda_private.finance_costs(event_key,passport_id,service_id,amount,category,note,proof,actor)values('booking-cost:'||p_request_id,pid,s.id,case when s.service='medical'then(f.terms->>'medicalCost')::numeric else 11475 end,case when s.service='medical'then'medical_base'else'takamul_booking'end,'Policy fixed booking cost',proof,a);
  if s.service='medical'then update mahmuda_private.finance_passports set medical_booked_at=coalesce(medical_booked_at,booked)where passport_id=pid;perform mahmuda_private.finance_sync(pid,a);end if;
 elsif action='record_service_completion'then
  if sid is null or s.payment_state<>'paid'or s.work_state='completed'or(s.service in('medical','takamul_normal','takamul_premium')and s.bookings_used=0)or s.service='training'then raise exception 'SERVICE_COMPLETION_NOT_ALLOWED'using errcode='PT409';end if;proof:=mahmuda_private.finance_proof(p_payload->>'proof');update mahmuda_private.finance_services set work_state='completed'where id=s.id;
 elsif action='record_training_completion'then
  if sid is null or s.service<>'training'or s.payment_state<>'paid'or s.work_state='completed'then raise exception 'PAID_TRAINING_REQUIRED'using errcode='PT409';end if;proof:=mahmuda_private.finance_proof(p_payload->>'proof');
  update mahmuda_private.finance_services set work_state='completed'where id=s.id;insert into mahmuda_private.finance_costs(event_key,passport_id,service_id,amount,category,note,proof,actor)values('training-cost:'||s.id,pid,s.id,(f.terms->>'trainingCost')::numeric,'training_base','Training completed',proof,a);
 elsif action in('record_service_cost','record_marketing_cost')then
  if action='record_service_cost'and sid is null then raise exception 'SERVICE_REQUIRED'using errcode='22023';end if;
  n:=mahmuda_private.finance_amount(p_payload->>'amount',coalesce((p_payload->>'coveredElsewhere')::boolean,false)or p_payload->>'category'='service_not_incurred');proof:=mahmuda_private.finance_proof(p_payload->>'proof');k:=p_payload->>'category';if k='ads'then k:='advertising';end if;
  if action='record_marketing_cost'and k not in('advertising','video','other')or action='record_service_cost'and k not in('medical_extra','takamul_extra','training_extra','manpower_actual','mofa_actual','service_other','service_not_incurred')then raise exception 'INVALID_COST_CATEGORY'using errcode='22023';end if;
  if k='service_not_incurred'and(n<>0 or f.cancelled_at is null or s.payment_state<>'paid'or s.bookings_used<>0 or s.work_state<>'waiting'or exists(select 1 from mahmuda_private.finance_costs_effective c where c.service_id=s.id and c.category='service_not_incurred'))then raise exception 'CANCELLED_UNBOOKED_SERVICE_REQUIRED'using errcode='PT409';end if;
  if k='mofa_actual'and s.service<>'mofa_finger'then raise exception 'WRONG_SERVICE'using errcode='22023';end if;
  if k='manpower_actual'and s.service<>'manpower'then raise exception 'WRONG_SERVICE'using errcode='22023';end if;
  if coalesce((p_payload->>'coveredElsewhere')::boolean,false)and(n<>0 or k not in('manpower_actual','mofa_actual'))then raise exception 'INVALID_COVERED_COST'using errcode='22023';end if;
  insert into mahmuda_private.finance_costs(event_key,passport_id,service_id,amount,category,note,proof,covered_elsewhere,actor,expense_date,campaign)values('cost:'||p_request_id,pid,sid,n,k,mahmuda_private.finance_proof(p_payload->>'note'),proof,coalesce((p_payload->>'coveredElsewhere')::boolean,false),a,coalesce(nullif(coalesce(p_payload->>'expenseDate',p_payload->>'date'),'')::date,(now()at time zone'Asia/Dhaka')::date),left(p_payload->>'campaign',200));
 elsif action in('record_staff_payment','record_office_payment')then
  if pid is null then raise exception 'PASSPORT_REQUIRED'using errcode='22023';end if;k:=p_payload->>'milestone';n:=mahmuda_private.finance_amount(p_payload->>'amount');proof:=mahmuda_private.finance_proof(p_payload->>'proof');
  if action='record_staff_payment'and k not in('medical','base_payment','delivery')or action='record_office_payment'and k not in('commission','reimbursement')then raise exception 'INVALID_MILESTONE'using errcode='22023';end if;
  select coalesce(sum(amount),0)into owed from mahmuda_private.finance_events_effective where passport_id=pid and kind=case action when'record_staff_payment'then'staff_due'else'office_due'end and milestone=k;
  select coalesce(sum(amount),0)into paid from mahmuda_private.finance_events_effective where passport_id=pid and kind=case action when'record_staff_payment'then'staff_paid'else'office_paid'end and milestone=k;
  if n>owed-paid then raise exception 'PAYMENT_EXCEEDS_OUTSTANDING'using errcode='PT409';end if;perform mahmuda_private.finance_event('payment:'||p_request_id,pid,null,case action when'record_staff_payment'then'staff_paid'else'office_paid'end,k,n,a,proof);
 elsif action='cancel_passport'then
  if pid is null then raise exception 'PASSPORT_REQUIRED'using errcode='22023';end if;proof:=mahmuda_private.finance_proof(p_payload->>'reason');update mahmuda_private.finance_passports set cancellation_reason=proof where passport_id=pid;update mahmuda.passport_list set status='Cancelled'where id=pid;
 elsif action='record_base_refund'then
  if pid is null then raise exception 'PASSPORT_REQUIRED'using errcode='22023';end if;n:=mahmuda_private.finance_amount(p_payload->>'amount');proof:=mahmuda_private.finance_proof(p_payload->>'proof');if n>mahmuda_private.finance_base_paid(pid)then raise exception 'REFUND_EXCEEDS_BASE_RECEIVED'using errcode='PT409';end if;
  perform mahmuda_private.finance_event('base-refund:'||p_request_id,pid,null,'base_refund',null,n,a,proof);update mahmuda.passport_list set paid=paid-n,due=due+n where id=pid;
 elsif action='record_refund_exception'then
  -- Explicit exception is an auditable review record. It never initiates a bank transfer or changes past receipts.
  if pid is null then raise exception 'PASSPORT_REQUIRED'using errcode='22023';end if;proof:=mahmuda_private.finance_proof(p_payload->>'reason');result:=jsonb_build_object('reviewRecorded',true,'requiresExternalRefundVerification',true,'reason',proof);
 end if;
 if sid is not null and action<>'create_service'then update mahmuda_private.finance_services set revision=revision+1 where id=sid returning *into s;end if;
 if pid is not null then update mahmuda_private.finance_passports set revision=revision+1 where passport_id=pid returning *into f;end if;
 result:=coalesce(result,'{}')||jsonb_build_object('saved',true,'action',p_action,'id',coalesce(sid::text,pid::text,p_request_id::text),'revision',case when sid is not null then s.revision else f.revision end);
 if sid is not null then result:=result||jsonb_build_object('service',mahmuda_private.finance_present_service(s));end if;
 insert into mahmuda_private.finance_requests(request_id,actor,action,payload,result)values(p_request_id,a,p_action,p_payload,result);return result;
end$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_command_v1(uuid, text, jsonb, bigint) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_checkout_binding(uuid, uuid)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_checkout_binding(p_actor uuid, p_service_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);begin return jsonb_build_object('id',s.id,'company','mahmuda','nonce',s.checkout_nonce,'amount',s.amount,'invoiceId',s.invoice_id,'state',s.payment_state);end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_checkout_binding(uuid, uuid) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_checkout_claim(uuid, uuid, uuid)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_checkout_claim(p_actor uuid, p_service_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);begin
 perform mahmuda_private.finance_enabled();select *into s from mahmuda_private.finance_services where id=p_service_id for update;
 if p_request_id is null or exists(select 1 from mahmuda_private.finance_passports where passport_id=s.passport_id and cancelled_at is not null)then raise exception 'CHECKOUT_NOT_ALLOWED'using errcode='PT409';end if;
 if s.payment_state='paid'then raise exception 'ALREADY_PAID'using errcode='PT409';end if;
 if s.payment_url is not null then return jsonb_build_object('state','ready','payment_url',s.payment_url,'amount',s.amount,'nonce',s.checkout_nonce);end if;
 if s.payment_state not in('awaiting_payment','manual_rejected')then return jsonb_build_object('state','unknown');end if;
 update mahmuda_private.finance_services set payment_state='checkout_creating',manual_reference=null,manual_document=null,manual_actor=null,checkout_nonce=gen_random_uuid(),checkout_request_id=p_request_id,revision=revision+1 where id=s.id returning *into s;
 return jsonb_build_object('state','claimed','nonce',s.checkout_nonce,'amount',s.amount);
end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_checkout_claim(uuid, uuid, uuid) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_checkout_pending(uuid, uuid, text)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_checkout_pending(p_actor uuid, p_service_id uuid, p_invoice_id text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);begin
 if p_invoice_id is null or p_invoice_id!~'^[A-Za-z0-9_-]{5,200}$'then raise exception 'INVALID_INVOICE'using errcode='22023';end if;
 update mahmuda_private.finance_services set payment_state='payment_pending',invoice_id=p_invoice_id,revision=revision+1 where id=s.id and checkout_nonce is not null and payment_state in('checkout_creating','checkout_ready','payment_pending');return found;
end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_checkout_pending(uuid, uuid, text) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_checkout_ready_bound(uuid, uuid, uuid, text)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_checkout_ready_bound(p_actor uuid, p_service_id uuid, p_nonce uuid, p_url text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);begin
 if p_url is null or NOT EXISTS (SELECT 1 FROM company_binding_private.payment_merchant m WHERE m.module='finance' AND left(p_url,length(m.origin)+1)=m.origin||'/' AND substr(p_url,length(m.origin)+1) ~ '^/(payment/[A-Za-z0-9_-]{10,200}|checkout/[A-Za-z0-9]{40})$') then raise exception 'INVALID_CHECKOUT_URL'using errcode='22023';end if;
 update mahmuda_private.finance_services set payment_state='checkout_ready',payment_url=p_url,revision=revision+1 where id=s.id and checkout_nonce=p_nonce and payment_state='checkout_creating';if not found then select *into s from mahmuda_private.finance_services where id=s.id;if s.checkout_nonce is distinct from p_nonce or s.payment_url is distinct from p_url then raise exception 'CHECKOUT_CHANGED'using errcode='PT409';end if;end if;return true;
end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_checkout_ready_bound(uuid, uuid, uuid, text) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_checkout_rejected(uuid, uuid, uuid, text)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_checkout_rejected(p_actor uuid, p_service_id uuid, p_nonce uuid, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);begin
 if p_reason is distinct from'confirmed_provider_rejection'then raise exception 'RECONCILIATION_REQUIRED'using errcode='22023';end if;
 update mahmuda_private.finance_services set payment_state='awaiting_payment',checkout_nonce=null,checkout_request_id=null,revision=revision+1 where id=s.id and checkout_nonce=p_nonce and payment_state='checkout_creating'and payment_url is null;return found;
end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_checkout_rejected(uuid, uuid, uuid, text) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_checkout_settle(uuid, uuid, uuid, jsonb)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_checkout_settle(p_actor uuid, p_service_id uuid, p_nonce uuid, p_payment jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);prior mahmuda_private.finance_payments;method text:=lower(p_payment->>'payment_method');invoice text:=p_payment->>'invoice_id';tx text:=p_payment->>'transaction_id';begin
 select *into s from mahmuda_private.finance_services where id=p_service_id for update;
 if s.checkout_nonce is null or s.checkout_nonce is distinct from p_nonce or s.payment_state not in('checkout_creating','checkout_ready','payment_pending','paid')then raise exception 'CHECKOUT_MISMATCH'using errcode='PT409';end if;
 if not(p_payment?&array['amount','status','invoice_id','transaction_id','payment_method','fee_minor','charged_minor'])or p_payment->>'status'is distinct from'COMPLETED'or(p_payment->>'amount')::numeric is distinct from s.amount or invoice is null or invoice!~'^[A-Za-z0-9_-]{5,200}$'or tx is null or tx!~'^[A-Za-z0-9_.:-]{1,160}$'or method is null or method!~'^[a-z0-9 _-]{1,80}$'or(p_payment->>'fee_minor')is null or(p_payment->>'fee_minor')::bigint<0 or(p_payment->>'charged_minor')is null or(p_payment->>'charged_minor')::bigint<s.amount*100+(p_payment->>'fee_minor')::bigint then raise exception 'INVALID_COMPLETED_PAYMENT'using errcode='22023';end if;
 select *into prior from mahmuda_private.finance_payments where service_id=s.id;if found then if prior.invoice_id<>invoice or prior.transaction_id<>tx or prior.payment_method<>method then raise exception 'PAYMENT_CONFLICT'using errcode='PT409';end if;return mahmuda_private.finance_present_service(s);end if;
 perform mahmuda_private.finance_check_payment_reference(tx,s.id);
 perform pg_advisory_xact_lock(hashtextextended('provider-invoice:'||invoice,0));perform pg_advisory_xact_lock(hashtextextended('provider-transaction:'||method||':'||tx,0));
 if exists(select 1 from paid_services_private.payments p where p.invoice_id=invoice or(p.payment_method=method and p.transaction_id=tx))then raise exception 'PAYMENT_ALREADY_USED'using errcode='PT409';end if;
 insert into mahmuda_private.finance_payments(service_id,invoice_id,transaction_id,payment_method,amount,fee_minor,charged_minor,verified_by)values(s.id,invoice,tx,method,s.amount,(p_payment->>'fee_minor')::bigint,(p_payment->>'charged_minor')::bigint,p_actor);
 update mahmuda_private.finance_services set payment_state='paid',paid_at=now(),invoice_id=invoice,revision=revision+1 where id=s.id returning *into s;
 perform mahmuda_private.finance_event('service-revenue:'||s.id,s.passport_id,s.id,'service_revenue',s.service,s.amount,p_actor,'Verified gateway invoice '||invoice);
 if s.service='medical'then update mahmuda_private.finance_passports set medical_booked_at=coalesce(medical_booked_at,now()),revision=revision+1 where passport_id=s.passport_id;perform mahmuda_private.finance_sync(s.passport_id,p_actor);end if;
 return mahmuda_private.finance_present_service(s);
exception when unique_violation then raise exception 'PAYMENT_ALREADY_USED'using errcode='PT409';end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_checkout_settle(uuid, uuid, uuid, jsonb) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_command(uuid, text, jsonb, bigint)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_command(p_request_id uuid, p_action text, p_payload jsonb, p_expected_revision bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare actor uuid:=mahmuda_private.finance_actor();is_master boolean:=mahmuda_private.finance_is_master(actor);role_name text:=mahmuda_private.staff_role(actor);previous mahmuda_private.finance_requests;f mahmuda_private.finance_passports;s mahmuda_private.finance_services;refund mahmuda_private.finance_service_refunds;remit mahmuda_private.finance_office_remittances;cost mahmuda_private.finance_costs;event mahmuda_private.finance_events;office_cost mahmuda_private.finance_office_costs;pid bigint;sid uuid;target text;target_type text;category text;milestone text;amount numeric;prior_amount numeric;paid numeric;owed numeric;reserved numeric;proof text;reason text;stamp timestamptz;terms jsonb;result jsonb;policy_id uuid;rev bigint;
begin
 if mahmuda_private.staff_role(auth.uid())='operations' and (p_action is null or p_action not in('create_service','submit_manual_payment','submit_payment','record_medical_booking','record_takamul_booking','record_training_completion','record_service_completion')) then raise exception 'OPERATIONS_SERVICE_ONLY' using errcode='42501';end if;
 perform mahmuda_private.finance_enabled();if p_request_id is null or p_payload is null or jsonb_typeof(p_payload)<>'object'or length(p_payload::text)>12000 then raise exception 'INVALID_INPUT'using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('mahmuda-finance-request:'||p_request_id::text,0));select *into previous from mahmuda_private.finance_requests where request_id=p_request_id;if found then if previous.actor<>actor or previous.action<>p_action or previous.payload<>p_payload then raise exception 'REQUEST_CONFLICT'using errcode='PT409';end if;return previous.result;end if;
 if p_action not in('publish_policy','record_finance_correction','approve_service_refund','confirm_service_refund','cancel_service_refund','record_office_expense','confirm_office_costs_complete','submit_office_remittance','confirm_office_remittance','reject_office_remittance')then
  if p_action='create_service'then select policy_version into target from mahmuda_private.finance_passports where passport_id=(p_payload->>'passportId')::bigint;if p_payload->>'expectedPolicyVersion'is distinct from target then raise exception 'POLICY_QUOTE_CHANGED'using errcode='PT409';end if;end if;
  return mahmuda_private.finance_command_v1(p_request_id,p_action,p_payload,p_expected_revision);
 end if;
 if p_action in('publish_policy','record_finance_correction','approve_service_refund','confirm_service_refund','cancel_service_refund','confirm_office_remittance','reject_office_remittance')and not is_master then raise exception 'MASTER_ONLY'using errcode='42501';end if;
 if((p_action in('record_office_expense','submit_office_remittance')and role_name not in('owner','admin','hr'))or(p_action='confirm_office_costs_complete'and role_name not in('owner','admin')))then raise exception 'COMPANY_ADMIN_REQUIRED'using errcode='42501';end if;
 pid:=nullif(p_payload->>'passportId','')::bigint;sid:=nullif(p_payload->>'serviceId','')::uuid;
 if p_action='record_finance_correction'then
  target:=p_payload->>'targetId';target_type:=p_payload->>'targetType';perform pg_advisory_xact_lock(hashtextextended('mahmuda-finance-correction:'||coalesce(target_type,'')||':'||coalesce(target,''),0));
  if target_type='cost'then select *into cost from mahmuda_private.finance_costs where id=target::uuid;if not found then raise exception 'CORRECTION_TARGET_NOT_FOUND'using errcode='P0002';end if;if cost.category in('medical_base','takamul_booking','training_base','service_not_incurred')then raise exception 'FIXED_BOOKING_COST_NOT_EDITABLE'using errcode='PT409';end if;pid:=cost.passport_id;sid:=cost.service_id;prior_amount:=cost.amount;
  elsif target_type='ledger'then select *into event from mahmuda_private.finance_events where event_key=target;if not found or event.kind not in('staff_paid','office_paid','customer_collection')then raise exception 'CORRECTION_TARGET_NOT_ALLOWED'using errcode='22023';end if;pid:=event.passport_id;sid:=event.service_id;prior_amount:=event.amount;
  elsif target_type='office_cost'then select *into office_cost from mahmuda_private.finance_office_costs where id=target::uuid;if not found then raise exception 'CORRECTION_TARGET_NOT_FOUND'using errcode='P0002';end if;pid:=office_cost.passport_id;sid:=null;prior_amount:=office_cost.amount;
  else raise exception 'CORRECTION_TARGET_NOT_ALLOWED'using errcode='22023';end if;
  select prior_amount+coalesce(sum(a.delta),0)into prior_amount from mahmuda_private.finance_adjustments a where a.target_type=target_type and a.target_id=target;
 end if;
 if sid is not null then select *into s from mahmuda_private.finance_services where id=sid for update;if not found then raise exception 'SERVICE_NOT_FOUND'using errcode='P0002';end if;if pid is not null and pid<>s.passport_id then raise exception 'PASSPORT_SERVICE_MISMATCH'using errcode='42501';end if;pid:=s.passport_id;if p_expected_revision is distinct from s.revision then raise exception 'RECORD_CHANGED'using errcode='PT409';end if;end if;
 if pid is not null then select *into f from mahmuda_private.finance_passports where passport_id=pid for update;if not found or not mahmuda_private.finance_can_view(actor,pid)then raise exception 'PASSPORT_ACCESS_DENIED'using errcode='42501';end if;if sid is null and p_expected_revision is distinct from f.revision then raise exception 'RECORD_CHANGED'using errcode='PT409';end if;end if;
 if p_action='publish_policy'then
  terms:=p_payload->'terms';if not mahmuda_private.finance_validate_terms(terms)then raise exception 'INVALID_POLICY_TERMS'using errcode='22023';end if;reason:=mahmuda_private.finance_proof(p_payload->>'reason');stamp:=coalesce(nullif(p_payload->>'effectiveAt','')::timestamptz,now());if stamp<now()-interval'5 minutes'then raise exception 'POLICY_CANNOT_BACKDATE'using errcode='22023';end if;stamp:=greatest(stamp,now());insert into mahmuda_private.finance_policy_versions(id,version,terms,effective_at,reason,created_by)values(p_request_id,p_payload->>'version',terms,stamp,reason,actor);result:=jsonb_build_object('policyVersion',p_payload->>'version','effectiveAt',stamp);
 elsif p_action='record_finance_correction'then
  amount:=mahmuda_private.finance_amount(p_payload->>'correctedAmount',true);if prior_amount is distinct from mahmuda_private.finance_amount(p_payload->>'expectedAmount',true)then raise exception 'RECORD_CHANGED'using errcode='PT409';end if;if amount=prior_amount then raise exception 'CORRECTION_HAS_NO_CHANGE'using errcode='22023';end if;reason:=mahmuda_private.finance_proof(p_payload->>'reason');proof:=mahmuda_private.finance_proof(p_payload->>'proof');
  if target_type='ledger'then
   if event.kind='customer_collection'then owed:=s.amount;select coalesce(sum(e.amount),0)into paid from mahmuda_private.finance_events_effective e where e.service_id=sid and e.kind='customer_collection';
   else select coalesce(sum(e.amount),0)into owed from mahmuda_private.finance_events_effective e where e.passport_id=pid and e.kind=case event.kind when'staff_paid'then'staff_due'else'office_due'end and e.milestone=event.milestone;select coalesce(sum(e.amount),0)into paid from mahmuda_private.finance_events_effective e where e.passport_id=pid and e.kind=event.kind and e.milestone=event.milestone;end if;
   if amount>owed-paid+prior_amount then raise exception 'CORRECTION_EXCEEDS_ENTITLEMENT'using errcode='PT409';end if;
  end if;
  insert into mahmuda_private.finance_adjustments(id,target_type,target_id,passport_id,service_id,prior_amount,corrected_amount,delta,reason,proof,actor)values(p_request_id,target_type,target,pid,sid,prior_amount,amount,amount-prior_amount,reason,proof,actor);
  if target_type='office_cost'and pid is not null then update mahmuda_private.finance_passports set office_cost_revision=office_cost_revision+1 where passport_id=pid;end if;
 elsif p_action='approve_service_refund'then
  if sid is null or s.payment_state<>'paid'then raise exception 'PAID_SERVICE_REQUIRED'using errcode='PT409';end if;amount:=mahmuda_private.finance_amount(p_payload->>'amount');reason:=mahmuda_private.finance_proof(p_payload->>'reason');select coalesce(sum(r.amount),0)into reserved from mahmuda_private.finance_service_refunds r where r.service_id=sid and r.state in('approved','confirmed');if amount>s.amount-reserved then raise exception 'REFUND_EXCEEDS_NET_PAID'using errcode='PT409';end if;insert into mahmuda_private.finance_service_refunds(id,passport_id,service_id,amount,reason,approved_by)values(p_request_id,pid,sid,amount,reason,actor);result:=jsonb_build_object('refundId',p_request_id,'state','approved');
 elsif p_action in('confirm_service_refund','cancel_service_refund')then
  select *into refund from mahmuda_private.finance_service_refunds where id=(p_payload->>'refundId')::uuid and service_id=sid for update;if not found or refund.state<>'approved'then raise exception 'REFUND_NOT_AWAITING_CONFIRMATION'using errcode='PT409';end if;
  if p_action='confirm_service_refund'then proof:=mahmuda_private.finance_proof(p_payload->>'proof');stamp:=coalesce(nullif(p_payload->>'paidAt','')::timestamptz,now());if stamp>now()+interval'5 minutes'then raise exception 'INVALID_PAYMENT_DATE'using errcode='22023';end if;update mahmuda_private.finance_service_refunds set state='confirmed',confirmed_by=actor,confirmed_at=now(),proof=proof,paid_at=stamp,recipient=mahmuda_private.finance_proof(p_payload->>'recipient'),purpose=mahmuda_private.finance_proof(p_payload->>'purpose')where id=refund.id;
  else reason:=mahmuda_private.finance_proof(p_payload->>'reason');update mahmuda_private.finance_service_refunds set state='cancelled',review_reason=reason where id=refund.id;end if;
 elsif p_action='record_office_expense'then
  amount:=mahmuda_private.finance_amount(p_payload->>'amount');proof:=mahmuda_private.finance_proof(p_payload->>'proof');reason:=mahmuda_private.finance_proof(p_payload->>'note');insert into mahmuda_private.finance_office_costs(id,passport_id,amount,category,note,proof,expense_date,actor)values(p_request_id,pid,amount,p_payload->>'category',reason,proof,coalesce(nullif(p_payload->>'expenseDate','')::date,(now()at time zone'Asia/Dhaka')::date),actor);if pid is not null then update mahmuda_private.finance_passports set office_cost_revision=office_cost_revision+1 where passport_id=pid;end if;
 elsif p_action='confirm_office_costs_complete'then
  if pid is null or(f.delivered_at is null and f.cancelled_at is null)or(f.cancelled_at is null and mahmuda_private.finance_base_paid(pid)<>f.base_amount)then raise exception 'OFFICE_CONTRACT_NOT_FINAL'using errcode='PT409';end if;proof:=mahmuda_private.finance_proof(p_payload->>'proof');insert into mahmuda_private.finance_office_closures(id,passport_id,cost_revision,proof,actor)values(p_request_id,pid,f.office_cost_revision,proof,actor);
 elsif p_action='submit_office_remittance'then
  if pid is null or f.cancelled_at is not null then raise exception 'ACTIVE_PASSPORT_REQUIRED'using errcode='PT409';end if;milestone:=p_payload->>'milestone';amount:=mahmuda_private.finance_amount(p_payload->>'amount');proof:=mahmuda_private.finance_proof(p_payload->>'proof');stamp:=coalesce(nullif(p_payload->>'paidAt','')::timestamptz,now());if stamp>now()+interval'5 minutes'then raise exception 'INVALID_PAYMENT_DATE'using errcode='22023';end if;
  select coalesce(sum(e.amount)filter(where e.kind='office_due'),0),coalesce(sum(e.amount)filter(where e.kind='office_paid'),0)into owed,paid from mahmuda_private.finance_events_effective e where e.passport_id=pid and e.milestone=milestone;select coalesce(sum(r.amount),0)into reserved from mahmuda_private.finance_office_remittances r where r.passport_id=pid and r.milestone=milestone and state='submitted';if amount>owed-paid-reserved then raise exception 'PAYMENT_EXCEEDS_OUTSTANDING'using errcode='PT409';end if;insert into mahmuda_private.finance_office_remittances(id,passport_id,milestone,amount,proof,paid_at,submitted_by)values(p_request_id,pid,milestone,amount,proof,stamp,actor);result:=jsonb_build_object('remittanceId',p_request_id,'state','submitted');
 elsif p_action in('confirm_office_remittance','reject_office_remittance')then
  select *into remit from mahmuda_private.finance_office_remittances where id=(p_payload->>'remittanceId')::uuid and passport_id=pid for update;if not found or remit.state<>'submitted'then raise exception 'REMITTANCE_NOT_PENDING'using errcode='PT409';end if;
  if p_action='confirm_office_remittance'then
   if f.cancelled_at is not null and remit.paid_at>f.cancelled_at then raise exception 'CANCELLED_CONTRACT_LOCKED'using errcode='PT409';end if;proof:=mahmuda_private.finance_proof(p_payload->>'proof');select coalesce(sum(e.amount)filter(where e.kind='office_due'),0),coalesce(sum(e.amount)filter(where e.kind='office_paid'),0)into owed,paid from mahmuda_private.finance_events_effective e where e.passport_id=pid and e.milestone=remit.milestone;if remit.amount>owed-paid then raise exception 'PAYMENT_EXCEEDS_OUTSTANDING'using errcode='PT409';end if;
   perform mahmuda_private.finance_event('remittance:'||remit.id,pid,null,'office_paid',remit.milestone,remit.amount,actor,proof,remit.paid_at);update mahmuda_private.finance_office_remittances set state='confirmed',reviewed_by=actor,confirmed_at=now(),review_proof=proof where id=remit.id;
  else reason:=mahmuda_private.finance_proof(p_payload->>'reason');update mahmuda_private.finance_office_remittances set state='rejected',reviewed_by=actor,review_proof=reason where id=remit.id;end if;
 end if;
 if sid is not null then update mahmuda_private.finance_services set revision=revision+1 where id=sid returning revision into rev;end if;
 if pid is not null then update mahmuda_private.finance_passports set revision=revision+1 where passport_id=pid returning revision into f.revision;if sid is null then rev:=f.revision;end if;end if;
 result:=coalesce(result,'{}')||jsonb_build_object('saved',true,'action',p_action,'id',p_request_id,'revision',rev);if sid is not null then select *into s from mahmuda_private.finance_services where id=sid;result:=result||jsonb_build_object('service',mahmuda_private.finance_present_service(s));end if;
 insert into mahmuda_private.finance_requests(request_id,actor,action,payload,result)values(p_request_id,actor,p_action,p_payload,result);return result;
end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_command(uuid, text, jsonb, bigint) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_document_commit(uuid, uuid, uuid, text)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_document_commit(p_actor uuid, p_service_id uuid, p_document_id uuid, p_sha256 text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);d mahmuda_private.finance_documents;begin
 select *into d from mahmuda_private.finance_documents where id=p_document_id and service_id=s.id and actor=p_actor for update;if not found or d.sha256 is distinct from p_sha256 then raise exception 'DOCUMENT_BINDING_MISMATCH'using errcode='42501';end if;
 update mahmuda_private.finance_documents set ready=true where id=d.id;return jsonb_build_object('saved',true,'documentId',d.id,'documentRef',d.id);
end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_document_commit(uuid, uuid, uuid, text) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_document_read(uuid, uuid, uuid)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_document_read(p_actor uuid, p_service_id uuid, p_document_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);d mahmuda_private.finance_documents;begin
 select *into d from mahmuda_private.finance_documents where id=p_document_id and service_id=s.id and ready;if not found then raise exception 'DOCUMENT_ACCESS_DENIED'using errcode='42501';end if;return jsonb_build_object('id',d.id,'bucket','mahmuda-finance-documents','path',d.path,'mime',d.mime,'size',d.size,'sha256',d.sha256);
end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_document_read(uuid, uuid, uuid) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_document_reserve(uuid, uuid, uuid, text, bigint, text, text)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_document_reserve(p_actor uuid, p_service_id uuid, p_request_id uuid, p_mime text, p_size bigint, p_sha256 text, p_kind text DEFAULT 'payment_slip'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);d mahmuda_private.finance_documents;ext text;begin
 perform mahmuda_private.finance_enabled();if p_request_id is null or p_kind is distinct from'payment_slip'or p_mime not in('application/pdf','image/jpeg','image/png','image/webp')or p_size not between 1 and 5242880 or p_sha256!~'^[a-f0-9]{64}$'or p_sha256 is null then raise exception 'INVALID_DOCUMENT'using errcode='22023';end if;
 if s.payment_state not in('awaiting_payment','manual_rejected')then raise exception 'DOCUMENT_UPLOAD_NOT_ALLOWED'using errcode='PT409';end if;
 ext:=case p_mime when'application/pdf'then'pdf'when'image/jpeg'then'jpg'when'image/png'then'png'else'webp'end;
 insert into mahmuda_private.finance_documents(id,service_id,actor,kind,path,mime,size,sha256)values(p_request_id,s.id,p_actor,p_kind,'mahmuda/'||s.id||'/'||p_request_id||'.'||ext,p_mime,p_size,p_sha256)on conflict(id)do nothing;
 select *into d from mahmuda_private.finance_documents where id=p_request_id;if d.actor<>p_actor or d.service_id<>s.id or d.mime<>p_mime or d.size<>p_size or d.sha256<>p_sha256 then raise exception 'DOCUMENT_REQUEST_CONFLICT'using errcode='PT409';end if;
 return jsonb_build_object('id',d.id,'bucket','mahmuda-finance-documents','path',d.path,'mime',d.mime,'size',d.size,'sha256',d.sha256);
end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_document_reserve(uuid, uuid, uuid, text, bigint, text, text) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_finance_read(bigint)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_finance_read(p_passport_id bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=mahmuda_private.finance_actor();is_master boolean:=mahmuda_private.finance_is_master(actor);office_reader boolean:=mahmuda_private.staff_role(actor)in('owner','admin','hr');r jsonb;active_policy mahmuda_private.finance_policy_versions;begin
 r:=mahmuda_private.finance_read_v1(p_passport_id);active_policy:=mahmuda_private.finance_current_policy();
 r:=jsonb_set(r,'{passports}',coalesce((select jsonb_agg(j||jsonb_build_object('policyVersion',f.policy_version,'officeCostsComplete',exists(select 1 from mahmuda_private.finance_office_closures c where c.passport_id=f.passport_id and c.cost_revision=f.office_cost_revision)))from jsonb_array_elements(r->'passports')j join mahmuda_private.finance_passports f on f.passport_id=(j->>'id')::bigint),'[]'));
 r:=r||jsonb_build_object('policyCatalogue',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'version',p.version,'effectiveAt',p.effective_at,'active',p.id=active_policy.id,'terms',p.terms-array['medicalCost','trainingCost','takamulCost'])order by p.effective_at desc)from mahmuda_private.finance_policy_versions p),'[]'),
 'officeSummary',case when office_reader then mahmuda_private.finance_office_summary(actor,p_passport_id)else null end,
 'officeCosts',case when office_reader then coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'passportId',c.passport_id,'amount',c.amount,'category',c.category,'note',c.note,'proof',c.proof,'expenseDate',c.expense_date,'createdAt',c.created_at,'actor',c.actor)order by c.created_at desc)from mahmuda_private.finance_office_costs_effective c where(p_passport_id is null or c.passport_id=p_passport_id)),'[]')else'[]'::jsonb end,
 'officeRemittances',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'passportId',m.passport_id,'milestone',m.milestone,'amount',m.amount,'proof',m.proof,'paidAt',m.paid_at,'state',m.state,'submittedBy',m.submitted_by,'confirmedAt',m.confirmed_at,'reviewProof',m.review_proof)order by m.submitted_at desc)from mahmuda_private.finance_office_remittances m where mahmuda_private.finance_can_view(actor,m.passport_id)and(p_passport_id is null or m.passport_id=p_passport_id)),'[]'),
 'serviceRefunds',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'serviceId',x.service_id,'passportId',x.passport_id,'amount',x.amount,'state',x.state,'reason',x.reason,'approvedAt',x.approved_at,'confirmedAt',x.confirmed_at,'proof',x.proof,'recipient',x.recipient,'purpose',x.purpose)order by x.approved_at desc)from mahmuda_private.finance_service_refunds x where mahmuda_private.finance_can_view(actor,x.passport_id)and(p_passport_id is null or x.passport_id=p_passport_id)),'[]'));
 if is_master then r:=r||jsonb_build_object('policyHistory',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'version',p.version,'effectiveAt',p.effective_at,'active',p.id=active_policy.id,'terms',p.terms,'reason',p.reason,'createdAt',p.created_at,'createdBy',p.created_by)order by p.effective_at desc)from mahmuda_private.finance_policy_versions p),'[]'),
 'corrections',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'targetType',a.target_type,'targetId',a.target_id,'passportId',a.passport_id,'serviceId',a.service_id,'priorAmount',a.prior_amount,'correctedAmount',a.corrected_amount,'delta',a.delta,'reason',a.reason,'proof',a.proof,'createdAt',a.created_at,'actor',a.actor)order by a.created_at desc)from mahmuda_private.finance_adjustments a where p_passport_id is null or a.passport_id=p_passport_id),'[]'),
 'correctionTargets',coalesce((select jsonb_agg(jsonb_build_object('targetType',t.target_type,'targetId',t.target_id,'label',t.label,'passportId',t.passport_id,'serviceId',t.service_id,'amount',t.amount,'revision',coalesce(s.revision,f.revision)))from(
 select 'cost'target_type,c.id::text target_id,c.category||' · '||c.note label,c.passport_id,c.service_id,c.amount from mahmuda_private.finance_costs_effective c where c.category not in('medical_base','takamul_booking','training_base','service_not_incurred')
 union all select 'ledger',e.event_key,e.kind||' · '||coalesce(e.milestone,e.proof,''),e.passport_id,e.service_id,e.amount from mahmuda_private.finance_events_effective e where e.kind in('staff_paid','office_paid','customer_collection')
 union all select 'office_cost',c.id::text,c.category||' · '||c.note,c.passport_id,null::uuid,c.amount from mahmuda_private.finance_office_costs_effective c)t left join mahmuda_private.finance_services s on s.id=t.service_id left join mahmuda_private.finance_passports f on f.passport_id=t.passport_id where p_passport_id is null or t.passport_id=p_passport_id),'[]'));end if;
 if mahmuda_private.staff_role(actor)='operations' then
   r:=jsonb_build_object('context',r->'context','passports',r->'passports','services',r->'services','policyCatalogue',r->'policyCatalogue','legacyPassports','[]'::jsonb,'milestones',coalesce((select jsonb_agg(j) from jsonb_array_elements(r->'milestones') j join mahmuda_private.finance_passports own_p on own_p.passport_id=(j->>'passportId')::bigint join mahmuda_private.memberships own_m on own_m.staff_id=own_p.staff_id and own_m.auth_user_id=actor and own_m.active),'[]'::jsonb),'settlements',coalesce((select jsonb_agg(j) from jsonb_array_elements(r->'settlements') j join mahmuda_private.finance_passports own_p on own_p.passport_id=(j->>'passportId')::bigint join mahmuda_private.memberships own_m on own_m.staff_id=own_p.staff_id and own_m.auth_user_id=actor and own_m.active),'[]'::jsonb),'customerCollections','[]'::jsonb);
  end if;
  return r;end$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_finance_read(bigint) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;
DO $verify$
BEGIN
 IF EXISTS (SELECT FROM (WITH expected(signature, fingerprint) AS (VALUES
 ('mahmuda_private.finance_server_service(uuid, uuid)','4c9ca21b1cf1eb5081b7cf992558cdf6'),
 ('mahmuda_private.finance_office_summary(uuid, bigint)','bde81f92dcbec8deb419e984ff894c57'),
 ('mahmuda_private.finance_read_v1(bigint)','01559a0d990c36e876154ba01d00640c'),
 ('mahmuda_private.finance_command_v1(uuid, text, jsonb, bigint)','07b58e4b4d664b6465d0f5d7691eb9f9'),
 ('public.app_mahmuda_finance_checkout_binding(uuid, uuid)','a4a42bb735e1e09e0058e2cce23dc959'),
 ('public.app_mahmuda_finance_checkout_claim(uuid, uuid, uuid)','ef92c0c6007fb4a34109d37a26ee5389'),
 ('public.app_mahmuda_finance_checkout_pending(uuid, uuid, text)','e035853f124b884239964a981c9da9b8'),
 ('public.app_mahmuda_finance_checkout_ready_bound(uuid, uuid, uuid, text)','9860928235731992ad199c3040dab00e'),
 ('public.app_mahmuda_finance_checkout_rejected(uuid, uuid, uuid, text)','9a01d9bde24a3ab8cc12ef917940c187'),
 ('public.app_mahmuda_finance_checkout_settle(uuid, uuid, uuid, jsonb)','e39c1d378cf5e1108d9b5497c03b535b'),
 ('public.app_mahmuda_finance_command(uuid, text, jsonb, bigint)','cacd6a9871f89388429da5c2f9ce19d8'),
 ('public.app_mahmuda_finance_document_commit(uuid, uuid, uuid, text)','ec9b175b9e346aa6586d00733970547c'),
 ('public.app_mahmuda_finance_document_read(uuid, uuid, uuid)','67d0d1e975c1be3a36bbeeb8440b71a3'),
 ('public.app_mahmuda_finance_document_reserve(uuid, uuid, uuid, text, bigint, text, text)','014f50be22870bb8642699719079cb13'),
 ('public.app_mahmuda_finance_read(bigint)','9d6fe55af14fac60af4835d36aab27f9'))
SELECT signature, EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') AS project_matches,
 md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM e.fingerprint AS definition_matches,
 p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AS owner_matches,
 p.proacl::text IS NOT DISTINCT FROM '{postgres=X/postgres}' AS closed_grants
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
ORDER BY signature) c WHERE NOT (project_matches AND definition_matches AND owner_matches AND closed_grants))
 THEN RAISE EXCEPTION 'NATIVE_FINANCE_ACTION_DRIFT'; END IF;
END
$verify$;
COMMIT;
