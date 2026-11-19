-- Three captured source functions. No patient data.
CREATE OR REPLACE FUNCTION medical_payments_private.is_master()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not coalesce(app_private.session_is_active(),false) or not coalesce(app_private.employee_account_ready(auth.uid()),false) then return false;end if;
 perform app_private.master_staff_owner();return true;
exception when insufficient_privilege then return false;
end $function$
;
CREATE OR REPLACE FUNCTION medical_payments_private.render(p medical_payments_private.payments)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('registeredByName',medical_payments_private.actor_name(p.company,coalesce((select e.created_by from medical_payments_private.enrollments e where e.company=p.company and e.passport_id=p.passport_id),p.created_by)),'submittedByName',(select medical_payments_private.actor_name(p.company,f.actor_id) from medical_payments_private.proofs f where f.id=p.proof_id and f.payment_id=p.id and f.company=p.company),'slipLanguage',p.slip_language,'id',p.id,'company',p.company,'passportId',p.passport_id,'amountMinor',p.amount_minor,'currency',p.currency,'state',p.state,'revision',p.revision,'reference',p.reference,'receiptNumber',p.receipt_number,'createdAt',p.created_at,'submittedAt',p.submitted_at,'completedAt',p.completed_at,'candidateName',p.candidate_name,'passportNo',p.passport_no,'phone',p.phone,'proofUrl',case when p.proof_id is not null then '/api/medical-payments/'||p.id||'/proof?company='||p.company else null end,'photoUrl',case when p.photo_file is not null then '/api/medical-payments/'||p.id||'/photo?company='||p.company else null end)
$function$
;
CREATE OR REPLACE FUNCTION public.app_medical_payment_list(p_state text DEFAULT NULL::text, p_cursor jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if not medical_payments_private.is_master() then raise exception 'MASTER_ACCESS_DENIED' using errcode='42501';end if;
 if p_state is not null and p_state not in('awaiting_proof','pending','completed') then raise exception 'INVALID_PAYMENT_STATE' using errcode='22023';end if;
 if p_cursor is not null and (jsonb_typeof(p_cursor)<>'object' or not(p_cursor?'createdAt' and p_cursor?'id') or (select count(*) from jsonb_object_keys(p_cursor))<>2) then raise exception 'INVALID_PAYMENT_INPUT' using errcode='22023';end if;
 select coalesce(jsonb_agg(medical_payments_private.render(p) order by p.created_at desc,p.id desc),'[]'::jsonb) into result from (select * from medical_payments_private.payments where (p_state is null or state=p_state) and (p_cursor is null or (created_at,id)<((p_cursor->>'createdAt')::timestamptz,(p_cursor->>'id')::uuid)) order by created_at desc,id desc limit 200) p;
 return jsonb_build_object('payments',result,'nextCursor',case when jsonb_array_length(result)=200 then jsonb_build_object('createdAt',result->199->>'createdAt','id',result->199->>'id') else null end);
end $function$
;
