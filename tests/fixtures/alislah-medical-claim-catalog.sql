-- Source definitions from the verified AL project. Test database only.
CREATE OR REPLACE FUNCTION public.app_medical_receipt_claim()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j medical_payments_private.receipt_deliveries;p medical_payments_private.payments;f public.passport_reader_files;
begin
 if not exists(select 1 from medical_payments_private.receipt_delivery_settings where company='alislah' and enabled) then return null;end if;
 update medical_payments_private.receipt_deliveries set state='uncertain',error_code='SEND_OUTCOME_UNKNOWN' where state='sending' and lease_until<now();
 update medical_payments_private.receipt_deliveries set state=case when attempts>=6 then 'failed' else 'queued' end,lease_token=null,lease_until=null where state='claimed' and lease_until<now();
 select * into j from medical_payments_private.receipt_deliveries where company='alislah' and state='queued' and attempts<6 and (lease_until is null or lease_until<=now()) order by created_at,payment_id for update skip locked limit 1;
 if not found then return null;end if;
 select * into p from medical_payments_private.payments where id=j.payment_id and company=j.company and state='completed' and completed_at is not null;
 select * into f from public.passport_reader_files where id=p.photo_file and company=j.company and passport_id=p.passport_id and kind='photo' and verified_at is not null;
 if p.id is null or f.id is null then update medical_payments_private.receipt_deliveries set state='failed',error_code='SLIP_SOURCE_MISSING' where payment_id=j.payment_id;return null;end if;
 update medical_payments_private.receipt_deliveries set state='claimed',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '5 minutes',error_code=null where payment_id=j.payment_id returning * into j;
 return jsonb_build_object('paymentId',j.payment_id,'company',j.company,'leaseToken',j.lease_token,'destination',j.destination,'language',j.language,
 'passenger',p.identity||jsonb_build_object('name',p.candidate_name,'passportNo',p.passport_no),
 'document',jsonb_strip_nulls(jsonb_build_object('displayReference',medical_payments_private.printed_reference(p.id,'receipt'),'reference',p.receipt_number,'issuedAt',p.completed_at)),
 'receipt',jsonb_build_object('status','completed','amountMinor',p.amount_minor,'currency',p.currency,'transactionReference',p.reference,'completedAt',p.completed_at),
 'photo',jsonb_build_object('bucket','passport-reader-private','path',f.path,'mimeType',f.mime_type,'byteSize',f.byte_size,'sha256',f.sha256));
end $function$
;
REVOKE ALL ON FUNCTION public.app_medical_receipt_claim() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_medical_receipt_claim() TO service_role;
CREATE OR REPLACE FUNCTION public.app_medical_slip_claim()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j medical_payments_private.slip_deliveries;p medical_payments_private.payments;f public.passport_reader_files;
begin
 if not exists(select 1 from medical_payments_private.slip_delivery_settings where company='alislah' and enabled) then return null;end if;
 update medical_payments_private.slip_deliveries set state='uncertain',error_code='SEND_OUTCOME_UNKNOWN' where state='sending' and lease_until<now();
 update medical_payments_private.slip_deliveries set state=case when attempts>=6 then 'failed' else 'queued' end,lease_token=null,lease_until=null where state='claimed' and lease_until<now();
 select * into j from medical_payments_private.slip_deliveries where company='alislah' and state='queued' and attempts<6 and (lease_until is null or lease_until<=now()) order by created_at,payment_id for update skip locked limit 1;
 if not found then return null;end if;
 select * into p from medical_payments_private.payments where id=j.payment_id and company=j.company and state in('pending','completed') and submitted_at is not null;
 select * into f from public.passport_reader_files where id=p.photo_file and company=j.company and passport_id=p.passport_id and kind='photo' and verified_at is not null;
 if p.id is null or f.id is null then update medical_payments_private.slip_deliveries set state='failed',error_code='SLIP_SOURCE_MISSING' where payment_id=j.payment_id;return null;end if;
 update medical_payments_private.slip_deliveries set state='claimed',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '5 minutes',error_code=null where payment_id=j.payment_id returning * into j;
 return jsonb_build_object('paymentId',j.payment_id,'company',j.company,'leaseToken',j.lease_token,'destination',j.destination,'language',j.language,
 'passenger',p.identity||jsonb_build_object('name',p.candidate_name,'passportNo',p.passport_no),
 'document',jsonb_strip_nulls(jsonb_build_object('displayReference',medical_payments_private.printed_reference(p.id,'slip'),'reference','MS-'||upper(replace(p.id::text,'-','')),'issuedAt',p.submitted_at)),
 'photo',jsonb_build_object('bucket','passport-reader-private','path',f.path,'mimeType',f.mime_type,'byteSize',f.byte_size,'sha256',f.sha256));
end $function$
;
REVOKE ALL ON FUNCTION public.app_medical_slip_claim() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_medical_slip_claim() TO service_role;
