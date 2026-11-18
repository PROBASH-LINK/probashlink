-- Captured candidate selector. No queue data.
CREATE OR REPLACE FUNCTION public.app_central_service_delivery_candidates(p_limit integer DEFAULT 25)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role'then raise exception 'SERVER_ONLY'using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 25 then raise exception 'INVALID_LIMIT'using errcode='22023';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('jobId',j.id,'company',j.company,'requestId',j.order_id,'revision',o.revision)order by j.created_at,j.id)from(
  select x.*from central_services_private.delivery_jobs x join central_services_private.company_config c on c.company=x.company join central_services_private.orders p on p.id=x.order_id
  where ((c.feature_enabled and c.dispatch_enabled and x.state='queued'and x.destination is not null and x.destination=c.notification_destination and x.destination_version=c.destination_version and central_services_private.gate(p,'medical_referral')='OK')or(x.state='sending'and x.lease_until<clock_timestamp()))order by x.created_at,x.id limit p_limit
 )j join central_services_private.orders o on o.id=j.order_id),'[]'::jsonb);
end$function$
;
REVOKE ALL ON FUNCTION public.app_central_service_delivery_candidates(integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_central_service_delivery_candidates(integer) TO service_role;
