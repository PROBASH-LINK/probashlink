-- Source function definitions captured 19 November; no data.
CREATE OR REPLACE FUNCTION public.app_ayman_finance_checkout_ready(p_actor uuid, p_service_id uuid, p_nonce uuid, p_url text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s ayman_private.finance_services:=ayman_private.finance_server_service(p_actor,p_service_id);begin
 if p_url is null or p_url!~'^https://probashlink\.paymently\.io/(payment/[A-Za-z0-9_-]{10,200}|checkout/[A-Za-z0-9]{40})$'then raise exception 'INVALID_CHECKOUT_URL'using errcode='22023';end if;
 update ayman_private.finance_services set payment_state='checkout_ready',payment_url=p_url,revision=revision+1 where id=s.id and checkout_nonce=p_nonce and payment_state='checkout_creating';if not found then select *into s from ayman_private.finance_services where id=s.id;if s.checkout_nonce is distinct from p_nonce or s.payment_url is distinct from p_url then raise exception 'CHECKOUT_CHANGED'using errcode='PT409';end if;end if;return true;
end$function$
;

CREATE OR REPLACE FUNCTION public.app_mahmuda_finance_checkout_ready(p_actor uuid, p_service_id uuid, p_nonce uuid, p_url text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s mahmuda_private.finance_services:=mahmuda_private.finance_server_service(p_actor,p_service_id);begin
 if p_url is null or p_url!~'^https://probashlink\.paymently\.io/(payment/[A-Za-z0-9_-]{10,200}|checkout/[A-Za-z0-9]{40})$'then raise exception 'INVALID_CHECKOUT_URL'using errcode='22023';end if;
 update mahmuda_private.finance_services set payment_state='checkout_ready',payment_url=p_url,revision=revision+1 where id=s.id and checkout_nonce=p_nonce and payment_state='checkout_creating';if not found then select *into s from mahmuda_private.finance_services where id=s.id;if s.checkout_nonce is distinct from p_nonce or s.payment_url is distinct from p_url then raise exception 'CHECKOUT_CHANGED'using errcode='PT409';end if;end if;return true;
end$function$
;

CREATE OR REPLACE FUNCTION public.app_paid_service_checkout_ready(p_company text, p_request_id uuid, p_nonce uuid, p_url text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform paid_services_private.visible_request(p_company,p_request_id);
 if p_url is null or p_url !~ '^https://probashlink\.paymently\.io/(payment/[A-Za-z0-9_-]{10,200}|checkout/[A-Za-z0-9]{40})$' then raise exception 'INVALID_PAYMENT_URL' using errcode='22023';end if;
 update paid_services_private.requests set payment_state='checkout_ready',payment_url=p_url,updated_at=now() where id=p_request_id and company=p_company and checkout_nonce=p_nonce and payment_state='checkout_creating';
 if not found then raise exception 'CHECKOUT_CHANGED' using errcode='PT409';end if;return true;
end $function$
;
