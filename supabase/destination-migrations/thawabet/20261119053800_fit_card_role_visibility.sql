BEGIN;
SET LOCAL lock_timeout = '3s';
DO $guard$
BEGIN
  IF NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')
     OR to_regclass('thawabet.passport_list') IS NULL
     OR to_regprocedure('app_private.operations_staff_aliases(text,bigint)') IS NULL THEN
    RAISE EXCEPTION 'FIT_CARD_DESTINATION_NOT_READY';
  END IF;
END
$guard$;
DO $install$
DECLARE
  routine regprocedure := to_regprocedure('public.company_fit_card_lookup(uuid,text,text,text,text,uuid,text)');
  definition text := $lookup$
DECLARE
  local_staff text;
  aliases text[] := '{}';
  matches jsonb;
BEGIN
  IF p_company IS DISTINCT FROM 'thawabet' OR p_number IS NULL OR p_number !~ '^[A-Z0-9]{5,20}$'
     OR NOT EXISTS (SELECT FROM lead_inbox.installation WHERE singleton AND agency=p_company AND project_ref='yuiwevtkskpnadgxshoz') THEN
    RAISE insufficient_privilege;
  END IF;
  SELECT b.target_staff INTO local_staff FROM company_binding_private.member b
   WHERE b.enabled AND b.subject=p_subject AND b.company=p_company AND b.project_ref='yuiwevtkskpnadgxshoz'
     AND b.identity_scope=p_scope AND b.company_role=p_role AND b.central_staff=p_staff
     AND b.central_org IS NOT DISTINCT FROM p_org;
  IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
  IF p_scope='company' THEN
    IF NOT EXISTS (SELECT FROM thawabet_private.memberships m JOIN thawabet.staff_list s ON s.id=m.staff_id
       WHERE m.auth_user_id=p_subject AND m.active AND m.verified_at IS NOT NULL AND m.verified_by IS NOT NULL
         AND m.access_role=p_role AND s.id::text=local_staff
         AND lower(s.role) = CASE WHEN p_role='owner' THEN 'admin' ELSE p_role END) THEN
      RAISE insufficient_privilege;
    END IF;
  ELSIF p_scope IS DISTINCT FROM 'management' OR p_role IS DISTINCT FROM 'owner' OR p_org IS NULL THEN
    RAISE insufficient_privilege;
  END IF;
  IF p_role IN ('staff','hr','operations') THEN
    -- A native staff ID comes from the verified crosswalk. Name-only historical assignments
    -- require the reviewed alias history. A current unique login can be matched independently.
    IF to_regclass('app_private.employee_name_aliases') IS NOT NULL
       AND to_regprocedure('app_private.staff_edit_aliases(text,bigint)') IS NOT NULL
       AND to_regprocedure('app_private.operations_staff_aliases(text,bigint)') IS NOT NULL THEN
      aliases := CASE WHEN p_role='operations' THEN app_private.operations_staff_aliases(p_company,local_staff::bigint)
                      ELSE app_private.staff_edit_aliases(p_company,local_staff::bigint) END;
    ELSE
      SELECT ARRAY[lower(btrim(s.username))] INTO aliases FROM thawabet.staff_list s
      WHERE s.id::text=local_staff AND nullif(btrim(s.username),'') IS NOT NULL AND NOT EXISTS (
        SELECT FROM thawabet.staff_list other WHERE other.id<>s.id
          AND lower(btrim(s.username)) IN (lower(btrim(other.name)),lower(btrim(other.username)))
      );
    END IF;
    IF coalesce(cardinality(aliases),0)=0 THEN RAISE insufficient_privilege; END IF;
  END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id),'[]'::jsonb) INTO matches FROM (
    SELECT p.id,p.name,p.passport_no,p.age::text AS age,p.category,p.target_country,
           p.medical_status,p.medical_date::date::text AS medical_date,p.fit_card_status
    FROM thawabet.passport_list p WHERE upper(btrim(p.passport_no))=p_number
      AND (p_role IN ('admin','owner') OR lower(btrim(p.staff))=ANY(aliases))
    ORDER BY p.id LIMIT 2
  ) r;
  RETURN jsonb_build_object('company',p_company,'project','yuiwevtkskpnadgxshoz','rows',matches);
END
$lookup$;
BEGIN
  IF routine IS NULL THEN RAISE EXCEPTION 'PREDECESSOR_NOT_INSTALLED'; END IF;
  IF EXISTS(SELECT FROM pg_proc WHERE oid=routine AND md5(prosrc)='c487cbe7dfa1aba614371b10967f6a5d' AND proowner='postgres'::regrole) THEN
    EXECUTE $header$CREATE OR REPLACE FUNCTION public.company_fit_card_lookup(
  p_subject uuid, p_company text, p_scope text, p_role text, p_staff text, p_org uuid, p_number text
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = '' SET timezone = 'Asia/Dhaka' AS $header$ || quote_literal(definition);
    REVOKE ALL ON FUNCTION public.company_fit_card_lookup(uuid,text,text,text,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
    GRANT EXECUTE ON FUNCTION public.company_fit_card_lookup(uuid,text,text,text,text,uuid,text) TO service_role;
    routine := to_regprocedure('public.company_fit_card_lookup(uuid,text,text,text,text,uuid,text)');
  END IF;
  IF NOT EXISTS (SELECT FROM pg_proc p WHERE p.oid=routine AND p.prosrc=definition
      AND p.prosecdef AND p.provolatile='s' AND p.proowner='postgres'::regrole
      AND p.prorettype='jsonb'::regtype AND p.proconfig=ARRAY['search_path=""','TimeZone=Asia/Dhaka']
      AND has_function_privilege('service_role',routine,'EXECUTE')
      AND NOT EXISTS (SELECT FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
        WHERE a.grantee NOT IN (p.proowner,'service_role'::regrole) OR a.grantee='service_role'::regrole AND a.is_grantable)) THEN
    RAISE EXCEPTION 'FIT_CARD_CONTRACT_DRIFT';
  END IF;
END
$install$;
NOTIFY pgrst,'reload schema';
COMMIT;
