-- Native finance calculations and the existing public tariff projection for mahmuda.
-- Only the tariff projection is callable by API users. No policy, balance, trigger or routing changes.
BEGIN;
SET LOCAL lock_timeout='3s';
SELECT pg_advisory_xact_lock(hashtextextended('mahmuda:native-finance-core',0));
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') THEN RAISE EXCEPTION 'FINANCE_PROJECT_MISMATCH'; END IF;
END
$guard$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_current_policy()') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_current_policy()
 RETURNS mahmuda_private.finance_policy_versions
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$select p from mahmuda_private.finance_policy_versions p where effective_at<=now()order by effective_at desc limit 1$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_current_policy() FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_enabled()') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_enabled()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$begin if not coalesce((select enabled from mahmuda_private.finance_settings where singleton),false)then raise exception 'MAHMUDA_FINANCE_SETUP_PENDING'using errcode='55000';end if;end$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_enabled() FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_terms(bigint)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_terms(p_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$select terms from mahmuda_private.finance_passports where passport_id=p_id$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_terms(bigint) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_base_paid(bigint)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_base_paid(p_id bigint)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select f.opening_base_paid+coalesce((select sum(r.amount)from mahmuda.money_receipts r where r.passport_id=p_id and r.status='Approved'and r.purpose='Visa Payment'),0)-coalesce((select sum(e.amount)from mahmuda_private.finance_events_effective e where e.passport_id=p_id and e.kind='base_refund'),0)from mahmuda_private.finance_passports f where f.passport_id=p_id
$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_base_paid(bigint) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_check_payment_reference(text, uuid, bigint)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_check_payment_reference(p_reference text, p_service uuid DEFAULT NULL::uuid, p_receipt bigint DEFAULT NULL::bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ref text:=lower(btrim(p_reference));begin
 if ref is null or ref=''then return;end if;perform pg_advisory_xact_lock(hashtextextended('mahmuda-payment-reference:'||ref,0));
 if exists(select 1 from mahmuda.money_receipts r where r.id is distinct from p_receipt and coalesce(r.status,'Pending')<>'Rejected'and lower(btrim(r.transaction_id))=ref)or exists(select 1 from mahmuda_private.finance_services s where s.id is distinct from p_service and s.payment_state in('manual_submitted','paid')and lower(btrim(s.manual_reference))=ref)or exists(select 1 from mahmuda_private.finance_payments p where p.service_id is distinct from p_service and lower(btrim(p.transaction_id))=ref)then raise exception 'PAYMENT_REFERENCE_ALREADY_USED'using errcode='PT409';end if;
end$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_check_payment_reference(text, uuid, bigint) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_event(text, bigint, uuid, text, text, numeric, uuid, text, timestamp with time zone)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_event(p_key text, p_passport bigint, p_service uuid, p_kind text, p_milestone text, p_amount numeric, p_actor uuid, p_proof text, p_due timestamp with time zone DEFAULT now())
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$insert into mahmuda_private.finance_events(event_key,passport_id,service_id,kind,milestone,amount,actor,proof,due_at)values(p_key,p_passport,p_service,p_kind,p_milestone,p_amount,p_actor,p_proof,p_due)on conflict(event_key)do nothing$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_event(text, bigint, uuid, text, text, numeric, uuid, text, timestamp with time zone) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_present_service(mahmuda_private.finance_services)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_present_service(s mahmuda_private.finance_services)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$select jsonb_build_object('id',s.id,'passportId',s.passport_id,'service',s.service,'amount',s.amount,'job',s.job,'paymentState',s.payment_state,'workState',s.work_state,'bookingsUsed',s.bookings_used,'maxBookings',s.max_bookings,'revision',s.revision,'paymentUrl',s.payment_url,'invoiceId',s.invoice_id,'manualReference',s.manual_reference,'manualDocument',s.manual_document,'createdAt',s.created_at,'policyVersion',(select version from mahmuda_private.finance_policy_versions where id=s.policy_id),'customerCollected',coalesce((select sum(amount)from mahmuda_private.finance_events_effective where service_id=s.id and kind='customer_collection'),0),'customerCollectionDue',s.amount-coalesce((select sum(amount)from mahmuda_private.finance_events_effective where service_id=s.id and kind='customer_collection'),0),'refundedAmount',coalesce((select sum(amount)from mahmuda_private.finance_service_refunds where service_id=s.id and state='confirmed'),0),'netRevenue',coalesce((select sum(amount)from mahmuda_private.finance_events_effective where service_id=s.id and kind='service_revenue'),0))$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_present_service(mahmuda_private.finance_services) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_private_summary_v1(bigint)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_private_summary_v1(p_id bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare earned numeric;lost numeric;unpaid numeric;revenue numeric;costs numeric;general numeric;missing bigint;unknown_count bigint;open_premium bigint;contribution numeric;begin
 select coalesce(sum(case when f.cancelled_at is null then coalesce((select sum(e.amount)from mahmuda_private.finance_events_effective e where e.passport_id=f.passport_id and e.kind='office_due'and e.milestone='commission'),0)else coalesce((select sum(e.amount)from mahmuda_private.finance_events_effective e where e.passport_id=f.passport_id and e.kind='office_paid'and e.milestone='commission'),0)end),0)into earned from mahmuda_private.finance_passports f where p_id is null or f.passport_id=p_id;
 select coalesce(sum(greatest(coalesce((select sum(e.amount)from mahmuda_private.finance_events_effective e where e.passport_id=f.passport_id and e.kind='staff_paid'),0)-coalesce((select sum(e.amount)from mahmuda_private.finance_events_effective e where e.passport_id=f.passport_id and e.kind='office_paid'and e.milestone='reimbursement'),0),0)),0),coalesce(sum(greatest(coalesce((select sum(e.amount)from mahmuda_private.finance_events_effective e where e.passport_id=f.passport_id and e.kind='staff_due'),0)-coalesce((select sum(e.amount)from mahmuda_private.finance_events_effective e where e.passport_id=f.passport_id and e.kind='staff_paid'),0),0)),0)into lost,unpaid from mahmuda_private.finance_passports f where f.cancelled_at is not null and(p_id is null or f.passport_id=p_id);
 select coalesce(sum(amount),0)into revenue from mahmuda_private.finance_events_effective where kind='service_revenue'and(p_id is null or passport_id=p_id);
 select coalesce(sum(amount)filter(where service_id is not null),0),coalesce(sum(amount)filter(where service_id is null),0)into costs,general from mahmuda_private.finance_costs_effective where p_id is null or passport_id=p_id;
 select count(*)into unknown_count from mahmuda_private.finance_services s where s.service='manpower'and s.payment_state='paid'and(p_id is null or s.passport_id=p_id)and not exists(select 1 from mahmuda_private.finance_costs_effective c where c.service_id=s.id and c.category in('manpower_actual','service_not_incurred'));
 select count(*)into missing from mahmuda_private.finance_services s where s.payment_state='paid'and s.service<>'manpower'and(p_id is null or s.passport_id=p_id)and not exists(select 1 from mahmuda_private.finance_costs_effective c where c.service_id=s.id and c.category in('service_not_incurred',case s.service when'medical'then'medical_base'when'training'then'training_base'when'mofa_finger'then'mofa_actual'else'takamul_booking'end));
 select count(*)into open_premium from mahmuda_private.finance_services s join mahmuda_private.finance_passports f on f.passport_id=s.passport_id where s.service='takamul_premium'and s.payment_state='paid'and s.bookings_used<3 and s.work_state<>'completed'and f.cancelled_at is null and(p_id is null or s.passport_id=p_id);
 contribution:=revenue+earned-costs-general-lost-unpaid;
 return jsonb_build_object('earnedCommission',earned,'cancelledStaffLoss',lost,'unpaidCancelledStaffLiability',unpaid,'generalExpenses',general,'unrecordedBaseCostCount',missing,'openPremiumRiskCount',open_premium,'recordedContribution',contribution,'grossProfit',case when unknown_count+missing+open_premium=0 then contribution end,'profitComplete',unknown_count+missing+open_premium=0);
end$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_private_summary_v1(bigint) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_private_summary(bigint)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_private_summary(p_id bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$declare r jsonb;open_medical bigint;begin r:=mahmuda_private.finance_private_summary_v1(p_id);select count(*)into open_medical from mahmuda_private.finance_services s join mahmuda_private.finance_passports f on f.passport_id=s.passport_id where s.service='medical'and s.payment_state='paid'and s.work_state<>'completed'and f.cancelled_at is null and(p_id is null or s.passport_id=p_id);return r||jsonb_build_object('openMedicalRiskCount',open_medical,'grossProfit',case when open_medical=0 and(r->>'profitComplete')::boolean then(r->>'recordedContribution')::numeric end,'profitComplete',open_medical=0 and(r->>'profitComplete')::boolean);end$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_private_summary(bigint) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_project_legacy(jsonb, boolean)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_project_legacy(p_value jsonb, p_master boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare answer jsonb;item record;
begin
 if jsonb_typeof(p_value)='object' then
  answer:='{}'::jsonb;
  for item in select key,value from jsonb_each(p_value) loop
   if item.key in ('password','password_hash','encrypted_password') then continue;end if;
   if not coalesce(p_master,false) and (item.key in ('medical_cost','takamol_cost','takamul_cost','manpower_cost','mofa_police_bmet_cost','training_cost','provider_cost','supplier_cost','actual_cost','service_profit','service_margin','gross_profit','net_profit','total_cost','medical_profit','takamol_profit','training_profit','manpower_profit','marketing_cost','advertising_cost','video_cost')
    or item.key ~ '^(medical|takamol|takamul|manpower|training|service|provider|supplier)_(actual_)?(cost|profit|margin)(_|$)') then continue;end if;
   answer:=answer||jsonb_build_object(item.key,mahmuda_private.finance_project_legacy(item.value,p_master));
  end loop;
  return answer;
 elsif jsonb_typeof(p_value)='array' then
  select coalesce(jsonb_agg(mahmuda_private.finance_project_legacy(value,p_master) order by ordinality),'[]'::jsonb)
   into answer from jsonb_array_elements(p_value)with ordinality;
  return answer;
 end if;
 return p_value;
end$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_project_legacy(jsonb, boolean) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_proof(text)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_proof(p_value text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$begin if p_value is null or length(btrim(p_value))not between 3 and 1000 or p_value~'[[:cntrl:]]'then raise exception 'EVIDENCE_REQUIRED'using errcode='22023';end if;return btrim(p_value);end$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_proof(text) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('mahmuda_private.finance_sync(bigint, uuid)') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION mahmuda_private.finance_sync(p_id bigint, p_actor uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare f mahmuda_private.finance_passports;p mahmuda.passport_list;begin
 select *into f from mahmuda_private.finance_passports where passport_id=p_id for update;if not found then return;end if;
 select *into p from mahmuda.passport_list where id=p_id;
 if upper(coalesce(p.status,''))in('CANCELLED','CANCELED','RETURNED')and f.cancelled_at is null then update mahmuda_private.finance_passports set cancelled_at=now(),cancellation_reason=coalesce(cancellation_reason,'Passport cancelled'),revision=revision+1 where passport_id=p_id;return;end if;
 if f.cancelled_at is not null then return;end if;
 if f.medical_booked_at is not null then perform mahmuda_private.finance_event('medical-due:'||p_id,p_id,null,'staff_due','medical',(f.terms->>'medicalStaffAmount')::numeric,p_actor,'Medical booking/slip recorded',f.medical_booked_at);end if;
 if mahmuda_private.finance_base_paid(p_id)>(f.terms->>'baseThreshold')::numeric then perform mahmuda_private.finance_event('base-payment-due:'||p_id,p_id,null,'staff_due','base_payment',(f.terms->>'baseStaffAmount')::numeric,p_actor,'Verified net base payments exceed '||(f.terms->>'baseThreshold'));end if;
 if p.visa_issued_date is not null then update mahmuda_private.finance_passports set stamped_at=coalesce(stamped_at,p.visa_issued_date)where passport_id=p_id;perform mahmuda_private.finance_event('commission-due:'||p_id,p_id,null,'office_due','commission',(f.terms->>'commissionAmount')::numeric,p_actor,'Visa stamping date recorded',coalesce(f.stamped_at,p.visa_issued_date)+make_interval(days=>(f.terms->>'commissionDays')::integer));end if;
 if p.is_delivered or upper(coalesce(p.status,''))='DELIVERED'then update mahmuda_private.finance_passports set delivered_at=coalesce(delivered_at,now())where passport_id=p_id;perform mahmuda_private.finance_event('delivery-staff-due:'||p_id,p_id,null,'staff_due','delivery',(f.terms->>'deliveryStaffAmount')::numeric,p_actor,'Passport delivered');perform mahmuda_private.finance_event('reimbursement-due:'||p_id,p_id,null,'office_due','reimbursement',(f.terms->>'medicalStaffAmount')::numeric+(f.terms->>'baseStaffAmount')::numeric+(f.terms->>'deliveryStaffAmount')::numeric,p_actor,'Passport delivered');end if;
end$function$
$definition$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_sync(bigint, uuid) FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END
$install$;

DO $install$
BEGIN
 IF to_regprocedure('public.app_mahmuda_public_pricing()') IS NULL THEN
  EXECUTE $definition$
CREATE FUNCTION public.app_mahmuda_public_pricing()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$select case when coalesce((select enabled from mahmuda_private.finance_settings where singleton),false)then jsonb_build_object('policyVersion',p.version,'baseFee',(p.terms->>'baseAmount')::numeric,'medicalFee',(p.terms->>'medicalFee')::numeric,'takamulNormalFee',(p.terms->>'takamulNormalFee')::numeric,'takamulPremiumFee',(p.terms->>'takamulPremiumFee')::numeric,'trainingFee',(p.terms->>'trainingFee')::numeric,'manpowerFee',(p.terms->>'manpowerFee')::numeric)else null end from mahmuda_private.finance_current_policy()p$function$
$definition$;
  REVOKE ALL ON FUNCTION public.app_mahmuda_public_pricing() FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.app_mahmuda_public_pricing() TO anon,authenticated;
 END IF;
END
$install$;

DO $verify$
BEGIN
 IF EXISTS (SELECT FROM (WITH expected(signature, fingerprint, grants) AS (
 VALUES ('mahmuda_private.finance_current_policy()','70876c6ff7ada3224dd8580d5349ef41','{postgres=X/postgres}'),
        ('mahmuda_private.finance_enabled()','e76385fd83891e2fdae7b7b5d8c2ae24','{postgres=X/postgres}'),
        ('mahmuda_private.finance_terms(bigint)','a2e19d246bf9ba56beaa18196f9de2ff','{postgres=X/postgres}'),
        ('mahmuda_private.finance_base_paid(bigint)','b77e916b02acd4edbb3c2bdfea540a46','{postgres=X/postgres}'),
        ('mahmuda_private.finance_check_payment_reference(text, uuid, bigint)','5547d2f28c01c0fab1f349d94f0d5bd5','{postgres=X/postgres}'),
        ('mahmuda_private.finance_event(text, bigint, uuid, text, text, numeric, uuid, text, timestamp with time zone)','24d8f8a3daccb20ba4a82db86f80d899','{postgres=X/postgres}'),
        ('mahmuda_private.finance_present_service(mahmuda_private.finance_services)','d6b097daf49a1870e7eb6ac5e5d7bd3f','{postgres=X/postgres}'),
        ('mahmuda_private.finance_private_summary_v1(bigint)','7db638648f053b89893f955ca98b03bc','{postgres=X/postgres}'),
        ('mahmuda_private.finance_private_summary(bigint)','9cad869824421466e19129502961fa16','{postgres=X/postgres}'),
        ('mahmuda_private.finance_project_legacy(jsonb, boolean)','8c4c64b266187cdd548c8537d4b8e4ce','{postgres=X/postgres}'),
        ('mahmuda_private.finance_proof(text)','0beec8145d8b3c66fb3a330d13af4c82','{postgres=X/postgres}'),
        ('mahmuda_private.finance_sync(bigint, uuid)','29924286dc1d3fa83185ca82e5f18042','{postgres=X/postgres}'),
        ('public.app_mahmuda_public_pricing()','e5cc2e85d11cc9ccaaddd4173c5d9df6','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}')
)
SELECT signature, EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs') AS project_matches,
 md5(pg_get_functiondef(p.oid)) IS NOT DISTINCT FROM e.fingerprint AS definition_matches,
 p.proowner IS NOT DISTINCT FROM 'postgres'::regrole::oid AS owner_matches,
 p.proacl::text IS NOT DISTINCT FROM grants AS grants_match
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature)
ORDER BY signature) status WHERE NOT (project_matches AND definition_matches AND owner_matches AND grants_match))
 THEN RAISE EXCEPTION 'NATIVE_FINANCE_CORE_DRIFT'; END IF;
END
$verify$;
COMMIT;
