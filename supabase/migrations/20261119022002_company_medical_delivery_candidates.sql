-- Read-only candidate selection. The existing worker permits one company-scoped claim only after verification.
BEGIN;
DO $install$
DECLARE candidate regprocedure:=to_regprocedure('public.company_medical_delivery_candidates(text,integer)'); source regprocedure:=to_regprocedure('public.app_central_service_delivery_candidates(integer)');
BEGIN
 IF to_regclass('lead_inbox.installation') IS NOT NULL THEN IF EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency<>'alislah') THEN RAISE EXCEPTION 'WRONG_DELIVERY_PROJECT'; END IF; END IF;
 IF source IS NULL OR md5(pg_get_functiondef(source))<>'1d23c3e21ae6d3057ac7206d8ea90649' OR (SELECT proacl::text FROM pg_proc WHERE oid=source) IS DISTINCT FROM '{postgres=X/postgres,service_role=X/postgres}'
 THEN RAISE EXCEPTION 'DELIVERY_CANDIDATE_DEPENDENCIES_NOT_READY'; END IF;
 IF candidate IS NULL THEN
  EXECUTE $ddl$CREATE OR REPLACE FUNCTION public.company_medical_delivery_candidates(p_company text, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if p_company is distinct from 'alislah' then raise exception 'WRONG_DELIVERY_COMPANY' using errcode='42501';end if;
 if coalesce(auth.jwt()->>'role','')<>'service_role'then raise exception 'SERVER_ONLY'using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 25 then raise exception 'INVALID_LIMIT'using errcode='22023';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('jobId',j.id,'queuedAt',j.created_at,'company',j.company,'requestId',j.order_id,'revision',o.revision)order by j.created_at,j.id)from(
  select x.*from central_services_private.delivery_jobs x join central_services_private.company_config c on c.company=x.company join central_services_private.orders p on p.id=x.order_id
  where x.company=p_company and p.company=x.company and ((c.feature_enabled and c.dispatch_enabled and x.state='queued'and x.destination is not null and x.destination=c.notification_destination and x.destination_version=c.destination_version and central_services_private.gate(p,'medical_referral')='OK')or(x.state='sending'and x.lease_until<clock_timestamp()))order by x.created_at,x.id limit p_limit
 )j join central_services_private.orders o on o.id=j.order_id and o.company=j.company),'[]'::jsonb);
end$function$$ddl$;
  REVOKE ALL ON FUNCTION public.company_medical_delivery_candidates(text,integer) FROM PUBLIC,anon,authenticated,service_role;
  GRANT EXECUTE ON FUNCTION public.company_medical_delivery_candidates(text,integer) TO service_role;
  candidate:=to_regprocedure('public.company_medical_delivery_candidates(text,integer)');
 END IF;
 IF md5(pg_get_functiondef(candidate))<>'f14e65810d5bfa6709f0a5913e1e1a0a' OR (SELECT proowner FROM pg_proc WHERE oid=candidate)<>'postgres'::regrole
 OR (SELECT proacl::text FROM pg_proc WHERE oid=candidate) IS DISTINCT FROM '{postgres=X/postgres,service_role=X/postgres}' THEN RAISE EXCEPTION 'DELIVERY_CANDIDATE_CHANGED'; END IF;
END $install$;
COMMIT;
