-- PROBASHLINK: explicit additional Master authority. No user is granted by this migration.
-- Apply only with the separately reviewed grant transaction and verified backup.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
SELECT pg_advisory_xact_lock(615081180001);

CREATE TABLE app_private.master_grants (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 organization_id uuid NOT NULL REFERENCES public.app_organizations(id),
 staff_id bigint NOT NULL CHECK (staff_id > 0 AND staff_id <> 7),
 capability text NOT NULL DEFAULT 'full_master' CHECK (capability = 'full_master'),
 active boolean NOT NULL DEFAULT true,
 granted_by uuid NOT NULL REFERENCES auth.users(id),
 granted_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz,
 revoked_by uuid,
 revoked_at timestamptz,
 reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 8 AND 500),
 UNIQUE (organization_id, staff_id),
 CHECK (expires_at IS NULL OR expires_at > granted_at),
 CHECK (active OR revoked_at IS NOT NULL)
);
ALTER TABLE app_private.master_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.master_grants FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON TABLE app_private.master_grants IS 'Explicit full-Master grants for distinct verified staff identities. No browser or service-role direct access. Original owner staff 7 remains separately protected.';

CREATE TABLE app_private.master_grant_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 changed_at timestamptz NOT NULL DEFAULT now(),
 operation text NOT NULL,
 database_role text NOT NULL DEFAULT session_user,
 user_id uuid NOT NULL,
 organization_id uuid NOT NULL,
 staff_id bigint NOT NULL,
 previous_grant jsonb,
 next_grant jsonb
);
ALTER TABLE app_private.master_grant_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.master_grant_audit FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE app_private.master_grant_audit_id_seq FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION app_private.audit_master_grant() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $master_audit$
BEGIN
 INSERT INTO app_private.master_grant_audit(operation,user_id,organization_id,staff_id,previous_grant,next_grant)
 VALUES(TG_OP,coalesce(NEW.user_id,OLD.user_id),coalesce(NEW.organization_id,OLD.organization_id),coalesce(NEW.staff_id,OLD.staff_id),
  CASE WHEN TG_OP='INSERT' THEN NULL ELSE to_jsonb(OLD) END,
  CASE WHEN TG_OP='DELETE' THEN NULL ELSE to_jsonb(NEW) END);
 RETURN NULL;
END $master_audit$;
REVOKE ALL ON FUNCTION app_private.audit_master_grant() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER master_grant_audit AFTER INSERT OR UPDATE OR DELETE ON app_private.master_grants
FOR EACH ROW EXECUTE FUNCTION app_private.audit_master_grant();

-- Identity-only predicate for existing service-role callbacks with an explicit actor.
-- Interactive wrappers must also require session_is_active(); this function never replaces that gate.
CREATE FUNCTION app_private.master_identity(p_actor uuid,p_organization_id uuid DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $master_identity$
 SELECT p_actor IS NOT NULL AND EXISTS (
  SELECT 1 FROM public.app_memberships m
  JOIN public.app_organizations o ON o.id=m.organization_id AND o.active
  JOIN public.staff_list s ON m.legacy_table='staff_list' AND m.legacy_id::text=s.id::text AND s.role='Admin'
  JOIN auth.users u ON u.id=m.user_id AND (u.banned_until IS NULL OR u.banned_until<=now())
  WHERE m.user_id=p_actor AND m.active AND m.verified_at IS NOT NULL
   AND m.portal='management' AND 'portal.management'=ANY(m.permissions)
   AND (p_organization_id IS NULL OR m.organization_id=p_organization_id)
   AND NOT EXISTS(SELECT 1 FROM app_private.employee_deletions d WHERE d.company='alislah' AND d.staff_id=s.id)
   AND NOT EXISTS(SELECT 1 FROM app_private.employee_transfers t WHERE t.company='alislah' AND t.staff_id=s.id)
   AND (s.id=7 OR (
    m.verified_by IS NOT NULL
    AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE
    AND nullif(btrim(s.username),'') IS NOT NULL
    AND (SELECT count(*) FROM public.app_memberships reverse_mapping WHERE reverse_mapping.organization_id=m.organization_id AND reverse_mapping.legacy_table='staff_list' AND reverse_mapping.legacy_id=s.id::text AND reverse_mapping.active)=1
    AND (SELECT count(*) FROM public.app_memberships single_mapping WHERE single_mapping.user_id=p_actor AND single_mapping.active)=1
    AND EXISTS(SELECT 1 FROM app_private.master_grants g
     WHERE g.user_id=p_actor AND g.organization_id=m.organization_id AND g.staff_id=s.id
      AND g.active AND g.revoked_at IS NULL AND g.capability='full_master'
      AND (g.expires_at IS NULL OR g.expires_at>now()))
   ))
 )
$master_identity$;
REVOKE ALL ON FUNCTION app_private.master_identity(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Company-owner bypass is limited to explicit additional Masters. An original owner's
-- existing company-membership revocation must retain its previous effect.
CREATE FUNCTION app_private.master_delegated_identity(p_actor uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $master_delegated$
 SELECT app_private.master_identity(p_actor) AND EXISTS(
  SELECT 1 FROM app_private.master_grants g JOIN public.app_memberships m
   ON m.user_id=g.user_id AND m.organization_id=g.organization_id AND m.legacy_table='staff_list' AND m.legacy_id::text=g.staff_id::text
  WHERE g.user_id=p_actor AND g.active AND g.revoked_at IS NULL AND g.capability='full_master'
   AND (g.expires_at IS NULL OR g.expires_at>now()) AND m.active AND m.verified_at IS NOT NULL
   AND m.verified_by IS NOT NULL
   AND (SELECT count(*) FROM public.app_memberships single_mapping WHERE single_mapping.user_id=p_actor AND single_mapping.active)=1
   AND (SELECT count(*) FROM public.app_memberships reverse_mapping WHERE reverse_mapping.organization_id=m.organization_id AND reverse_mapping.legacy_table='staff_list' AND reverse_mapping.legacy_id::text=g.staff_id::text AND reverse_mapping.active)=1
 )
$master_delegated$;
REVOKE ALL ON FUNCTION app_private.master_delegated_identity(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- Only the signed-in caller's authority is exposed. No target user/role/email input exists.
CREATE FUNCTION public.app_master_access(p_organization_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $master_access$
DECLARE actor uuid:=auth.uid(); staff bigint;
BEGIN
 IF actor IS NULL OR p_organization_id IS NULL OR app_private.session_is_active() IS NOT TRUE
  OR NOT app_private.master_identity(actor,p_organization_id) THEN RETURN jsonb_build_object('master',false);END IF;
 SELECT m.legacy_id::bigint INTO STRICT staff FROM public.app_memberships m
 WHERE m.user_id=actor AND m.organization_id=p_organization_id AND m.active AND m.verified_at IS NOT NULL
  AND m.legacy_table='staff_list' AND m.portal='management' AND 'portal.management'=ANY(m.permissions);
 RETURN jsonb_build_object('master',true,'userId',actor,'organizationId',p_organization_id,'staffId',staff);
END $master_access$;
REVOKE ALL ON FUNCTION public.app_master_access(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.app_master_access(uuid) TO authenticated;

-- Caller-bound boolean wrapper is needed by existing SECURITY INVOKER RLS guards.
CREATE FUNCTION app_private.master_current_delegated() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $current_master$
 SELECT app_private.session_is_active() IS TRUE
  AND coalesce(auth.jwt()->>'aal','') IN ('aal1','aal2')
  AND app_private.master_delegated_identity(auth.uid())
$current_master$;
REVOKE ALL ON FUNCTION app_private.master_current_delegated() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION app_private.master_current_delegated() TO authenticated;

-- Only internal checked service callbacks can resolve a target actor's central identity.
CREATE FUNCTION app_private.master_actor_profile(p_actor uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $master_profile$
 SELECT jsonb_build_object('authUserId',m.user_id,'organizationId',m.organization_id,'staffId',s.id,
  'name',coalesce(nullif(btrim(s.name),''),s.username),'username',s.username,'identityScope','management')
 FROM public.app_memberships m JOIN public.staff_list s
  ON m.legacy_table='staff_list' AND m.legacy_id=s.id::text
 WHERE m.user_id=p_actor AND m.active AND m.verified_at IS NOT NULL AND m.portal='management'
  AND app_private.master_delegated_identity(p_actor)
$master_profile$;
REVOKE ALL ON FUNCTION app_private.master_actor_profile(uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Google/Edge callers get only their own current delegated authority. No company staff alias.
CREATE FUNCTION public.app_master_company_access(p_company text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $master_company$
DECLARE result jsonb;
BEGIN
 IF p_company IS NULL OR p_company NOT IN ('thawabet','srp','mahmuda','ayman')
  OR app_private.master_current_delegated() IS NOT TRUE THEN RETURN NULL;END IF;
 result:=app_private.master_actor_profile(auth.uid());
 IF result IS NULL THEN RETURN NULL;END IF;
 RETURN result||jsonb_build_object('company',p_company,'role','owner','master',true);
END $master_company$;
REVOKE ALL ON FUNCTION public.app_master_company_access(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_master_company_access(text) TO authenticated;

-- Reviewed, hash-guarded updates to existing authorization predicates follow here.
CREATE TABLE app_private.master_delegation_install (
 signature text PRIMARY KEY,
 original_definition text NOT NULL,
 original_acl aclitem[],
 patched_md5 text NOT NULL,
 installed_at timestamptz NOT NULL DEFAULT now(),
 rolled_back_at timestamptz
);
ALTER TABLE app_private.master_delegation_install ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.master_delegation_install FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON TABLE app_private.master_delegation_install IS 'Private exact function recovery definitions for 202611180001. Contains no grant. Retain for rollback.';

DO $master_install$
DECLARE item jsonb; change jsonb; target regprocedure; original text; updated text; acl aclitem[]; matches integer;
 plan jsonb := $master_patch_plan$
[
 {
  "signature": "app_private.master_staff_owner()",
  "beforeMd5": "4855e401b5d6d923ea91e4d1fe50a1c6",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if not app_private.session_is_active() or not exists(\n  select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id and o.active\n  join public.staff_list s on s.id=7 and s.role='Admin'\n  where m.user_id=auth.uid() and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id='7'\n  and m.portal='management' and 'portal.management'=any(m.permissions)\n ) then raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if app_private.session_is_active() IS NOT TRUE or NOT app_private.master_identity(auth.uid()) then raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   }
  ]
 },
 {
  "signature": "ai_private.is_owner()",
  "beforeMd5": "0d4c3623bdae723db2bb449fc613a14c",
  "beforeAcl": "{postgres=X/postgres,authenticated=X/postgres}",
  "changes": [
   {
    "before": "\nselect coalesce((select auth.jwt()->>'aal') in ('aal1','aal2'),false) and exists(\n  select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id\n  join public.staff_list s on s.id=7\n  where m.user_id=(select auth.uid()) and m.active and o.active and m.verified_at is not null\n    and m.legacy_table='staff_list' and m.legacy_id='7' and m.portal='management' and s.role='Admin'\n);\n",
    "after": "\nSELECT (coalesce((select auth.jwt()->>'aal') in ('aal1','aal2'),false) and exists(\n  select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id\n  join public.staff_list s on s.id=7\n  where m.user_id=(select auth.uid()) and m.active and o.active and m.verified_at is not null\n    and m.legacy_table='staff_list' and m.legacy_id='7' and m.portal='management' and s.role='Admin'\n)) OR app_private.master_current_delegated();\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "thawabet_private.staff_role(uuid)",
  "beforeMd5": "3e6c8e06b244262384f4f4e3e841ba0e",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select m.access_role from thawabet_private.memberships m join auth.users u on u.id=m.auth_user_id\n where m.auth_user_id=p_actor and m.active and m.verified_at is not null and m.verified_by is not null\n and (u.banned_until is null or u.banned_until<=now())\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN 'owner'::text ELSE (select m.access_role from thawabet_private.memberships m join auth.users u on u.id=m.auth_user_id\n where m.auth_user_id=p_actor and m.active and m.verified_at is not null and m.verified_by is not null\n and (u.banned_until is null or u.banned_until<=now())) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "thawabet_private.staff_name(uuid)",
  "beforeMd5": "b63281d2235481ec76b2c70373d21820",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select case when m.access_role='owner' then 'Miraj' else coalesce(nullif(s.name,''),s.username) end from thawabet_private.memberships m left join thawabet.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN app_private.master_actor_profile(p_actor)->>'name' ELSE (select case when m.access_role='owner' then 'Miraj' else coalesce(nullif(s.name,''),s.username) end from thawabet_private.memberships m left join thawabet.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "thawabet_private.staff_username(uuid)",
  "beforeMd5": "972ad809fad2fcd36e3a59f21558911b",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select s.username from thawabet_private.memberships m join thawabet.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN app_private.master_actor_profile(p_actor)->>'username' ELSE (select s.username from thawabet_private.memberships m join thawabet.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "thawabet_private.require_owner(uuid)",
  "beforeMd5": "23b2d8cb5a056097d529e88a0a266f34",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if not exists(",
    "after": "if NOT app_private.master_delegated_identity(p_actor) and not exists(",
    "count": 1
   }
  ]
 },
 {
  "signature": "thawabet_private.require_master_ai_owner()",
  "beforeMd5": "4f0cc6a65dd5ca2f28590ae88db212f4",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if actor is null or not exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7\n where m.user_id=actor and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id::text='7' and s.role='Admin') then\n raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if actor is null or app_private.session_is_active() IS NOT TRUE or NOT app_private.master_identity(actor) then\n raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.company_workspace_overview(uuid)",
  "beforeMd5": "fd580a38bc880f1a6fed31ab178d2a42",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "begin\n",
    "after": "begin\n if app_private.master_delegated_identity(p_auth_user_id) then\n  select jsonb_build_object('company','thawabet','role','owner','leads',count(*),'newLeads',count(*) filter(where lower(coalesce(status,''))='new')) into result from thawabet.leads;\n  return result;\n end if;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.company_followup_save(uuid, uuid, jsonb)",
  "beforeMd5": "a16f3688c279917a5c4b5e99cbf366f6",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "select s.username into staff from thawabet_private.memberships m left join thawabet.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id;",
    "after": "if app_private.master_delegated_identity(p_auth_user_id) then staff:=app_private.master_actor_profile(p_auth_user_id)->>'username'; else select s.username into staff from thawabet_private.memberships m left join thawabet.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id; end if;",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.company_staff_group_write(uuid, text, uuid, text, uuid)",
  "beforeMd5": "70d4c5ea0932483d8082062c60384212",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "select coalesce(nullif(btrim(s.name),''),'Miraj') into sender from thawabet_private.memberships m left join thawabet.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id;",
    "after": "if app_private.master_delegated_identity(p_auth_user_id) then sender:=app_private.master_actor_profile(p_auth_user_id)->>'name'; else select coalesce(nullif(btrim(s.name),''),'Miraj') into sender from thawabet_private.memberships m left join thawabet.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id; end if;",
    "count": 1
   }
  ]
 },
 {
  "signature": "thawabet_private.call_actor_for(uuid, uuid)",
  "beforeMd5": "3d09871933d19000fcecf823b4d25efc",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": " SELECT * INTO m FROM thawabet_private.memberships",
    "after": " IF app_private.master_delegated_identity(p_user) THEN\n  username:=app_private.master_actor_profile(p_user)->>'username';\n  IF nullif(btrim(username),'') IS NULL THEN RETURN NULL;END IF;\n  RETURN jsonb_build_object('username',username,'admin',true,'session_id',p_session);\n END IF;\n SELECT * INTO m FROM thawabet_private.memberships",
    "count": 1
   }
  ]
 },
 {
  "signature": "srp_private.staff_role(uuid)",
  "beforeMd5": "d3531274f1111e895f5d244506b35bcf",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select m.access_role from srp_private.memberships m join auth.users u on u.id=m.auth_user_id\n where m.auth_user_id=p_actor and m.active and m.verified_at is not null and m.verified_by is not null\n and (u.banned_until is null or u.banned_until<=now())\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN 'owner'::text ELSE (select m.access_role from srp_private.memberships m join auth.users u on u.id=m.auth_user_id\n where m.auth_user_id=p_actor and m.active and m.verified_at is not null and m.verified_by is not null\n and (u.banned_until is null or u.banned_until<=now())) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "srp_private.staff_name(uuid)",
  "beforeMd5": "6aad7b53c501b6320429dc7833c781f8",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select case when m.access_role='owner' then 'Miraj' else coalesce(nullif(s.name,''),s.username) end from srp_private.memberships m left join srp.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN app_private.master_actor_profile(p_actor)->>'name' ELSE (select case when m.access_role='owner' then 'Miraj' else coalesce(nullif(s.name,''),s.username) end from srp_private.memberships m left join srp.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "srp_private.staff_username(uuid)",
  "beforeMd5": "9ebbda61ea6e4015f7248302b0a19d27",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select s.username from srp_private.memberships m join srp.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN app_private.master_actor_profile(p_actor)->>'username' ELSE (select s.username from srp_private.memberships m join srp.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "srp_private.require_owner(uuid)",
  "beforeMd5": "d33f3bae75888c17588a10b5305a6f33",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if not exists(",
    "after": "if NOT app_private.master_delegated_identity(p_actor) and not exists(",
    "count": 1
   }
  ]
 },
 {
  "signature": "srp_private.require_master_ai_owner()",
  "beforeMd5": "210b0e6dadb56daf17d4a72b222acab5",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if actor is null or not exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7\n where m.user_id=actor and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id::text='7' and s.role='Admin') then\n raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if actor is null or app_private.session_is_active() IS NOT TRUE or NOT app_private.master_identity(actor) then\n raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   }
  ]
 },
 {
  "signature": "srp_private.finance_is_master(uuid)",
  "beforeMd5": "04de62e35beb328bd4fd33ca7d774b7d",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n SELECT coalesce(srp_private.staff_role(p_actor)='owner' AND EXISTS (\n  SELECT 1 FROM public.app_memberships m\n  JOIN public.app_organizations o ON o.id=m.organization_id AND o.active\n  JOIN public.staff_list s ON s.id=7 AND s.role='Admin'\n  WHERE m.user_id=p_actor AND m.active AND m.verified_at IS NOT NULL\n   AND m.legacy_table='staff_list' AND m.legacy_id::text='7'\n   AND m.portal='management' AND 'portal.management'=ANY(m.permissions)\n ),false)\n",
    "after": "\nSELECT (coalesce(srp_private.staff_role(p_actor)='owner' AND EXISTS (\n  SELECT 1 FROM public.app_memberships m\n  JOIN public.app_organizations o ON o.id=m.organization_id AND o.active\n  JOIN public.staff_list s ON s.id=7 AND s.role='Admin'\n  WHERE m.user_id=p_actor AND m.active AND m.verified_at IS NOT NULL\n   AND m.legacy_table='staff_list' AND m.legacy_id::text='7'\n   AND m.portal='management' AND 'portal.management'=ANY(m.permissions)\n ),false)) OR app_private.master_delegated_identity(p_actor);\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.srp_company_workspace_overview(uuid)",
  "beforeMd5": "b61252735f66978abbd4b0613566fdd6",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "begin\n",
    "after": "begin\n if app_private.master_delegated_identity(p_auth_user_id) then\n  select jsonb_build_object('company','srp','role','owner','leads',count(*),'newLeads',count(*) filter(where lower(coalesce(status,''))='new')) into result from srp.leads;\n  return result;\n end if;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.srp_company_followup_save(uuid, uuid, jsonb)",
  "beforeMd5": "994760cdd8105ae7634db7dd01e8b2ae",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "select s.username into staff from srp_private.memberships m left join srp.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id;",
    "after": "if app_private.master_delegated_identity(p_auth_user_id) then staff:=app_private.master_actor_profile(p_auth_user_id)->>'username'; else select s.username into staff from srp_private.memberships m left join srp.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id; end if;",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.srp_company_staff_group_write(uuid, text, uuid, text, uuid)",
  "beforeMd5": "961e41bb914afa4621de3a572c49b7f1",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "select coalesce(nullif(btrim(s.name),''),'Miraj') into sender from srp_private.memberships m left join srp.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id;",
    "after": "if app_private.master_delegated_identity(p_auth_user_id) then sender:=app_private.master_actor_profile(p_auth_user_id)->>'name'; else select coalesce(nullif(btrim(s.name),''),'Miraj') into sender from srp_private.memberships m left join srp.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id; end if;",
    "count": 1
   }
  ]
 },
 {
  "signature": "mahmuda_private.staff_role(uuid)",
  "beforeMd5": "04b718447d0ff28060bf7eb4fb7fde5d",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select m.access_role from mahmuda_private.memberships m join auth.users u on u.id=m.auth_user_id\n where m.auth_user_id=p_actor and m.active and m.verified_at is not null and m.verified_by is not null\n and (u.banned_until is null or u.banned_until<=now())\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN 'owner'::text ELSE (select m.access_role from mahmuda_private.memberships m join auth.users u on u.id=m.auth_user_id\n where m.auth_user_id=p_actor and m.active and m.verified_at is not null and m.verified_by is not null\n and (u.banned_until is null or u.banned_until<=now())) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "mahmuda_private.staff_name(uuid)",
  "beforeMd5": "92b4aab1ae6c33cfd4b9391bbddebe11",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select case when m.access_role='owner' then 'Miraj' else coalesce(nullif(s.name,''),s.username) end from mahmuda_private.memberships m left join mahmuda.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN app_private.master_actor_profile(p_actor)->>'name' ELSE (select case when m.access_role='owner' then 'Miraj' else coalesce(nullif(s.name,''),s.username) end from mahmuda_private.memberships m left join mahmuda.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "mahmuda_private.staff_username(uuid)",
  "beforeMd5": "1a1745e7a28b84f749bb9ece8e9ccb10",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select s.username from mahmuda_private.memberships m join mahmuda.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN app_private.master_actor_profile(p_actor)->>'username' ELSE (select s.username from mahmuda_private.memberships m join mahmuda.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "mahmuda_private.require_owner(uuid)",
  "beforeMd5": "8bd568bf4518f0dfe5969fdd54e8b1fb",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if not exists(",
    "after": "if NOT app_private.master_delegated_identity(p_actor) and not exists(",
    "count": 1
   }
  ]
 },
 {
  "signature": "mahmuda_private.require_master_ai_owner()",
  "beforeMd5": "529379444dcda596cf04473d6548542f",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if actor is null or not app_private.session_is_active() or not exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7\n where m.user_id=actor and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id::text='7' and s.role='Admin') then\n raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if actor is null or app_private.session_is_active() IS NOT TRUE or NOT app_private.master_identity(actor) then\n raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   }
  ]
 },
 {
  "signature": "mahmuda_private.finance_is_master(uuid)",
  "beforeMd5": "e29862d541cb65576666f210fc58f1be",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select coalesce(mahmuda_private.staff_role(p_actor)='owner'and exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7 where m.user_id=p_actor and m.active and m.verified_at is not null and m.legacy_table='staff_list'and m.legacy_id::text='7'and s.role='Admin'),false)\n",
    "after": "\nSELECT (coalesce(mahmuda_private.staff_role(p_actor)='owner'and exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7 where m.user_id=p_actor and m.active and m.verified_at is not null and m.legacy_table='staff_list'and m.legacy_id::text='7'and s.role='Admin'),false)) OR app_private.master_delegated_identity(p_actor);\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.mahmuda_company_workspace_overview(uuid)",
  "beforeMd5": "8666ad6d1389901952d5f625a31f7c1d",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "begin\n",
    "after": "begin\n if app_private.master_delegated_identity(p_auth_user_id) then\n  select jsonb_build_object('company','mahmuda','role','owner','leads',count(*),'newLeads',count(*) filter(where lower(coalesce(status,''))='new')) into result from mahmuda.leads;\n  return result;\n end if;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.mahmuda_company_followup_save(uuid, uuid, jsonb)",
  "beforeMd5": "3ff968ede682a15028cf21512314ddb7",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "select s.username into staff from mahmuda_private.memberships m left join mahmuda.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id;",
    "after": "if app_private.master_delegated_identity(p_auth_user_id) then staff:=app_private.master_actor_profile(p_auth_user_id)->>'username'; else select s.username into staff from mahmuda_private.memberships m left join mahmuda.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id; end if;",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.mahmuda_company_staff_group_write(uuid, text, uuid, text, uuid)",
  "beforeMd5": "eea2181e0c80d1e0b4167f8910dc0e7d",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "select coalesce(nullif(btrim(s.name),''),'Miraj') into sender from mahmuda_private.memberships m left join mahmuda.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id;",
    "after": "if app_private.master_delegated_identity(p_auth_user_id) then sender:=app_private.master_actor_profile(p_auth_user_id)->>'name'; else select coalesce(nullif(btrim(s.name),''),'Miraj') into sender from mahmuda_private.memberships m left join mahmuda.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id; end if;",
    "count": 1
   }
  ]
 },
 {
  "signature": "mahmuda_private.call_actor_for(uuid, uuid)",
  "beforeMd5": "3ef0db4ae178f8f1b82f67f2fa7a41b7",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": " SELECT * INTO m FROM mahmuda_private.memberships",
    "after": " IF app_private.master_delegated_identity(p_user) THEN\n  username:=app_private.master_actor_profile(p_user)->>'username';\n  IF nullif(btrim(username),'') IS NULL THEN RETURN NULL;END IF;\n  RETURN jsonb_build_object('username',username,'admin',true,'session_id',p_session);\n END IF;\n SELECT * INTO m FROM mahmuda_private.memberships",
    "count": 1
   }
  ]
 },
 {
  "signature": "ayman_private.staff_role(uuid)",
  "beforeMd5": "7d2455c4f0fa5150c3de2be1212ef19e",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select m.access_role from ayman_private.memberships m join auth.users u on u.id=m.auth_user_id\n where m.auth_user_id=p_actor and m.active and m.verified_at is not null and m.verified_by is not null\n and (u.banned_until is null or u.banned_until<=now())\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN 'owner'::text ELSE (select m.access_role from ayman_private.memberships m join auth.users u on u.id=m.auth_user_id\n where m.auth_user_id=p_actor and m.active and m.verified_at is not null and m.verified_by is not null\n and (u.banned_until is null or u.banned_until<=now())) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "ayman_private.staff_name(uuid)",
  "beforeMd5": "660834c3a92ace9ee23301540583a503",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select case when m.access_role='owner' then 'Miraj' else coalesce(nullif(s.name,''),s.username) end from ayman_private.memberships m left join ayman.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN app_private.master_actor_profile(p_actor)->>'name' ELSE (select case when m.access_role='owner' then 'Miraj' else coalesce(nullif(s.name,''),s.username) end from ayman_private.memberships m left join ayman.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "ayman_private.staff_username(uuid)",
  "beforeMd5": "8759f065e6394de63cbba76d15aee583",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select s.username from ayman_private.memberships m join ayman.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null\n",
    "after": "\nSELECT CASE WHEN app_private.master_delegated_identity(p_actor) THEN app_private.master_actor_profile(p_actor)->>'username' ELSE (select s.username from ayman_private.memberships m join ayman.staff_list s on s.id=m.staff_id where m.auth_user_id=p_actor and m.active and m.verified_at is not null) END;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "ayman_private.require_owner(uuid)",
  "beforeMd5": "e78ae7ba9ccf4e033dc2c1bce14bcca1",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if not exists(",
    "after": "if NOT app_private.master_delegated_identity(p_actor) and not exists(",
    "count": 1
   }
  ]
 },
 {
  "signature": "ayman_private.require_master_ai_owner()",
  "beforeMd5": "066c24e21be49d5aa0f995529757c402",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if actor is null or not app_private.session_is_active() or not exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7\n where m.user_id=actor and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id::text='7' and s.role='Admin') then\n raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if actor is null or app_private.session_is_active() IS NOT TRUE or NOT app_private.master_identity(actor) then\n raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   }
  ]
 },
 {
  "signature": "ayman_private.finance_is_master(uuid)",
  "beforeMd5": "c99d35fb370970577e93f05182305569",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "\n select coalesce(ayman_private.staff_role(p_actor)='owner'and exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7 where m.user_id=p_actor and m.active and m.verified_at is not null and m.legacy_table='staff_list'and m.legacy_id::text='7'and s.role='Admin'),false)\n",
    "after": "\nSELECT (coalesce(ayman_private.staff_role(p_actor)='owner'and exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7 where m.user_id=p_actor and m.active and m.verified_at is not null and m.legacy_table='staff_list'and m.legacy_id::text='7'and s.role='Admin'),false)) OR app_private.master_delegated_identity(p_actor);\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.ayman_company_workspace_overview(uuid)",
  "beforeMd5": "0ba1a9e9a683467575ea947e29cd072d",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "begin\n",
    "after": "begin\n if app_private.master_delegated_identity(p_auth_user_id) then\n  select jsonb_build_object('company','ayman','role','owner','leads',count(*),'newLeads',count(*) filter(where lower(coalesce(status,''))='new')) into result from ayman.leads;\n  return result;\n end if;\n",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.ayman_company_followup_save(uuid, uuid, jsonb)",
  "beforeMd5": "9aa0a76d1acdaacc5921e943713122e7",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "select s.username into staff from ayman_private.memberships m left join ayman.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id;",
    "after": "if app_private.master_delegated_identity(p_auth_user_id) then staff:=app_private.master_actor_profile(p_auth_user_id)->>'username'; else select s.username into staff from ayman_private.memberships m left join ayman.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id; end if;",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.ayman_company_staff_group_write(uuid, text, uuid, text, uuid)",
  "beforeMd5": "be9dc91500cfd1baff999a4b5abb07f0",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "select coalesce(nullif(btrim(s.name),''),'Miraj') into sender from ayman_private.memberships m left join ayman.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id;",
    "after": "if app_private.master_delegated_identity(p_auth_user_id) then sender:=app_private.master_actor_profile(p_auth_user_id)->>'name'; else select coalesce(nullif(btrim(s.name),''),'Miraj') into sender from ayman_private.memberships m left join ayman.staff_list s on s.id=m.staff_id where m.auth_user_id=p_auth_user_id; end if;",
    "count": 1
   }
  ]
 },
 {
  "signature": "ayman_private.call_actor_for(uuid, uuid)",
  "beforeMd5": "ec8121075d89b404bbb48037e15dcf80",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": " SELECT * INTO m FROM ayman_private.memberships",
    "after": " IF app_private.master_delegated_identity(p_user) THEN\n  username:=app_private.master_actor_profile(p_user)->>'username';\n  IF nullif(btrim(username),'') IS NULL THEN RETURN NULL;END IF;\n  RETURN jsonb_build_object('username',username,'admin',true,'session_id',p_session);\n END IF;\n SELECT * INTO m FROM ayman_private.memberships",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.app_master_staff_finish(uuid, uuid, uuid, boolean)",
  "beforeMd5": "7f18872851e6ad711e2606b984a57a84",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "if not exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7 and s.role='Admin' join public.app_organizations o on o.id=m.organization_id and o.active where m.user_id=p_actor and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id='7') then raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if NOT app_private.master_identity(p_actor) then raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   },
   {
    "before": "where user_id=p_actor and active and legacy_table='staff_list' and legacy_id='7';",
    "after": "where user_id=p_actor and active and legacy_table='staff_list' and verified_at is not null and portal='management' and 'portal.management'=any(permissions);",
    "count": 1
   }
  ]
 },
 {
  "signature": "srp_private.srp_app_master_staff_finish(uuid, uuid, uuid, boolean)",
  "beforeMd5": "f0599fa93c7f9574ae5a7f5f5a55faf2",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if not exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7 and s.role='Admin' join public.app_organizations o on o.id=m.organization_id and o.active where m.user_id=p_actor and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id='7') then raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if NOT app_private.master_identity(p_actor) then raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   },
   {
    "before": "where user_id=p_actor and active and legacy_table='staff_list' and legacy_id='7';",
    "after": "where user_id=p_actor and active and legacy_table='staff_list' and verified_at is not null and portal='management' and 'portal.management'=any(permissions);",
    "count": 1
   }
  ]
 },
 {
  "signature": "mahmuda_private.mahmuda_app_master_staff_finish(uuid, uuid, uuid, boolean)",
  "beforeMd5": "4b254227706cbd49bfe1cab4d2ae88e4",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if not exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7 and s.role='Admin' join public.app_organizations o on o.id=m.organization_id and o.active where m.user_id=p_actor and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id='7') then raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if NOT app_private.master_identity(p_actor) then raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   },
   {
    "before": "where user_id=p_actor and active and legacy_table='staff_list' and legacy_id='7';",
    "after": "where user_id=p_actor and active and legacy_table='staff_list' and verified_at is not null and portal='management' and 'portal.management'=any(permissions);",
    "count": 1
   }
  ]
 },
 {
  "signature": "ayman_private.ayman_app_master_staff_finish(uuid, uuid, uuid, boolean)",
  "beforeMd5": "2b5302e883b8a96b8c8534cdddf56495",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if not exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7 and s.role='Admin' join public.app_organizations o on o.id=m.organization_id and o.active where m.user_id=p_actor and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id='7') then raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if NOT app_private.master_identity(p_actor) then raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   },
   {
    "before": "where user_id=p_actor and active and legacy_table='staff_list' and legacy_id='7';",
    "after": "where user_id=p_actor and active and legacy_table='staff_list' and verified_at is not null and portal='management' and 'portal.management'=any(permissions);",
    "count": 1
   }
  ]
 },
 {
  "signature": "alislah_ksa_private.actor()",
  "beforeMd5": "461c6bb051266c54bd4f7c49ed869d27",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "or not exists(select 1 from public.app_memberships m join public.staff_list s on s.id=7 and s.role='Admin' where m.user_id=a and m.active is true and m.legacy_table='staff_list' and m.legacy_id::text='7' and m.verified_at is not null) then raise exception 'MASTER_ACCESS_DENIED'",
    "after": "or NOT app_private.master_identity(a) then raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   }
  ]
 },
 {
  "signature": "alislah_visa_supplier_private.owner(uuid, text)",
  "beforeMd5": "3f1ecbda41cbab5fe940a6164bf06b6f",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if p_actor is null or not exists(\n  select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id\n  join public.staff_list s on s.id=7 and s.role='Admin' join auth.users u on u.id=m.user_id\n  where m.user_id=p_actor and m.active and o.active and m.verified_at is not null\n   and m.legacy_table='staff_list' and m.legacy_id='7' and m.portal='management'\n ) then raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if p_actor is null or NOT app_private.master_identity(p_actor) then raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   }
  ]
 },
 {
  "signature": "medical_check_private.grant_valid(text, uuid)",
  "beforeMd5": "aeed23132dd3e0207364c570a8c783aa",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "IF NOT EXISTS (\n  SELECT 1 FROM auth.users u JOIN public.app_memberships m ON m.user_id=u.id\n  JOIN public.app_organizations o ON o.id=m.organization_id AND o.active\n  JOIN public.staff_list s ON s.id=7 AND s.role='Admin'\n  WHERE u.id=p_owner AND (u.banned_until IS NULL OR u.banned_until<=now())\n   AND m.active AND m.verified_at IS NOT NULL AND m.legacy_table='staff_list' AND m.legacy_id::text='7'\n   AND m.portal='management' AND 'portal.management'=ANY(m.permissions)\n ) THEN RETURN false; END IF;",
    "after": "IF NOT app_private.master_identity(p_owner) THEN RETURN false; END IF;",
    "count": 1
   },
   {
    "before": "IF p_company='alislah' THEN RETURN true; END IF;",
    "after": "IF p_company='alislah' OR app_private.master_delegated_identity(p_owner) THEN RETURN true; END IF;",
    "count": 1
   }
  ]
 },
 {
  "signature": "medical_check_private.poster_api(uuid, text, jsonb)",
  "beforeMd5": "6830d798c4f91d34ee97bb682b34650c",
  "beforeAcl": "{postgres=X/postgres,authenticated=X/postgres}",
  "changes": [
   {
    "before": "and m.legacy_id::text='7' and m.portal='management'",
    "after": "and app_private.master_identity(actor,m.organization_id) and m.portal='management'",
    "count": 1
   }
  ]
 },
 {
  "signature": "police_clearance_private.case_access(uuid, uuid)",
  "beforeMd5": "26449d3ecb0695f4f4da0438af2d755e",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "bool_or(s.id=7 and s.role='Admin')",
    "after": "bool_or((s.id=7 and s.role='Admin') OR app_private.master_delegated_identity(p_actor))",
    "count": 1
   },
   {
    "before": "and(s.id=7 and s.role='Admin'or lower",
    "after": "and((s.id=7 and s.role='Admin') OR app_private.master_delegated_identity(p_actor) or lower",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.app_ai_learning_evaluation_claim(text, uuid, uuid)",
  "beforeMd5": "5371f4e2e07658535d799088ea2a76e0",
  "beforeAcl": "{postgres=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "if not exists(select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id join public.staff_list st on st.id=7 where m.user_id=p_actor and m.active and m.verified_at is not null and o.active and m.legacy_table='staff_list' and m.legacy_id='7' and m.portal='management' and st.role='Admin') then raise exception 'MASTER_ACCESS_DENIED'",
    "after": "if NOT app_private.master_identity(p_actor) then raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   }
  ]
 },
 {
  "signature": "reporting_private.master_daily_assignments(date, text)",
  "beforeMd5": "c61e4f033e018a064874988faee53691",
  "beforeAcl": "{postgres=X/postgres,authenticated=X/postgres}",
  "changes": [
   {
    "before": "or not exists(\n  select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id and o.active\n  where m.user_id=auth.uid() and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id='7'\n  and m.portal='management' and 'portal.management'=any(m.permissions)\n ) then raise exception 'MASTER_ACCESS_DENIED'",
    "after": "or NOT app_private.master_identity(auth.uid()) then raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   }
  ]
 },
 {
  "signature": "reporting_private.master_hourly_assignments(date, text)",
  "beforeMd5": "bf55efbb1ef2bb7db01a8ff31c65827e",
  "beforeAcl": "{postgres=X/postgres,authenticated=X/postgres}",
  "changes": [
   {
    "before": "or not exists(\n  select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id and o.active\n  where m.user_id=auth.uid() and m.active and m.verified_at is not null and m.legacy_table='staff_list' and m.legacy_id='7'\n  and m.portal='management' and 'portal.management'=any(m.permissions)\n ) then raise exception 'MASTER_ACCESS_DENIED'",
    "after": "or NOT app_private.master_identity(auth.uid()) then raise exception 'MASTER_ACCESS_DENIED'",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.app_owner_assign_live_lead(uuid, jsonb)",
  "beforeMd5": "df745b73adab1c7c9f2dd587283ece70",
  "beforeAcl": "{postgres=X/postgres,authenticated=X/postgres}",
  "changes": [
   {
    "before": "or not exists(\n select 1 from public.app_memberships m join public.app_organizations o on o.id=m.organization_id and o.active\n join public.staff_list owner_staff on owner_staff.id=7 and owner_staff.role='Admin'\n where m.user_id=auth.uid() and m.organization_id=p_organization_id and m.active and m.verified_at is not null\n and m.portal='management' and m.legacy_table='staff_list' and m.legacy_id::text='7') then raise insufficient_privilege;",
    "after": "or app_private.session_is_active() IS NOT TRUE or NOT app_private.master_identity(auth.uid(),p_organization_id) then raise insufficient_privilege;",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.app_owner_followup(uuid, jsonb)",
  "beforeMd5": "8e9a18b6732b3a409800a9c0407ae582",
  "beforeAcl": "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}",
  "changes": [
   {
    "before": "if v_actor->>'role'='Admin' and v_actor->>'id'<>'7' then",
    "after": "if v_actor->>'role'='Admin' and v_actor->>'id'<>'7' and NOT app_private.master_current_delegated() then",
    "count": 1
   }
  ]
 },
 {
  "signature": "public.app_receipt_accounts_snapshot(text)",
  "beforeMd5": "2fd13d8e15cd11e3509f84bd1fe73931",
  "beforeAcl": "{postgres=X/postgres,authenticated=X/postgres}",
  "changes": [
   {
    "before": "is_master:=(a->>'id'='7' and a->>'role'='Admin');",
    "after": "is_master:=((a->>'id'='7' and a->>'role'='Admin') OR app_private.master_current_delegated());",
    "count": 1
   }
  ]
 },
 {
  "signature": "ai_private.guard_staff_login_directory()",
  "beforeMd5": "860e73c0dcd10c65d7980ccb7f440153",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "if app_private.session_is_active() and exists(",
    "after": "if app_private.master_current_delegated() then\n  if new.id=7 or (tg_op='UPDATE' and (old.id=7 or new.id is distinct from old.id)) then raise exception 'OWNER_PROTECTED' using errcode='42501';end if;\n  if tg_op='UPDATE' and old.id=(app_private.master_actor_profile(auth.uid())->>'staffId')::bigint and (to_jsonb(new)-array['name','image','signature_url','seal_url','last_active_at']) is distinct from (to_jsonb(old)-array['name','image','signature_url','seal_url','last_active_at']) then raise exception 'MASTER_SELF_PERMISSION_PROTECTED' using errcode='42501';end if;\n  return new;\n end if;\n if app_private.session_is_active() and exists(",
    "count": 1
   }
  ]
 },
 {
  "signature": "ai_private.notify_live_calling_assignment()",
  "beforeMd5": "ffd4cc74e1a19eb228d588240d83fc2a",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "coalesce(auth.jwt()->>'aal','') in ('aal1','aal2') and exists(select 1 from public.app_memberships m\n   join public.app_organizations o on o.id=m.organization_id and o.active\n   join public.staff_list owner_staff on owner_staff.id=7 and owner_staff.role='Admin'\n   where m.user_id=auth.uid() and m.active and m.verified_at is not null and m.portal='management'\n   and m.legacy_table='staff_list' and m.legacy_id::text='7')",
    "after": "coalesce(auth.jwt()->>'aal','') in ('aal1','aal2') and app_private.session_is_active() IS TRUE and app_private.master_identity(auth.uid())",
    "count": 1
   }
  ]
 },
 {
  "signature": "ai_private.ops_track_assignment()",
  "beforeMd5": "908e935038b69949a23c2bc98a354724",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "coalesce(auth.jwt()->>'aal','') in ('aal1','aal2') and exists(select 1 from public.app_memberships where user_id=auth.uid() and active and verified_at is not null and legacy_table='staff_list' and legacy_id::text='7')",
    "after": "coalesce(auth.jwt()->>'aal','') in ('aal1','aal2') and app_private.session_is_active() IS TRUE and app_private.master_identity(auth.uid())",
    "count": 1
   }
  ]
 },
 {
  "signature": "customer_private.manages(text)",
  "beforeMd5": "2d3bd8e2d4e21851a26995f49a68d3c4",
  "beforeAcl": "{postgres=X/postgres}",
  "changes": [
   {
    "before": "select case p_company",
    "after": "select case when p_company in ('alislah','thawabet','srp','mahmuda','ayman') and app_private.master_current_delegated() then true else case p_company",
    "count": 1
   },
   {
    "before": "else false end;",
    "after": "else false end end;",
    "count": 1
   }
  ]
 }
]
$master_patch_plan$::jsonb;
BEGIN
 -- Preflight every captured definition before replacing any existing routine.
 FOR item IN SELECT value FROM jsonb_array_elements(plan) LOOP
  target:=to_regprocedure(item->>'signature');
  IF target IS NULL OR md5(pg_get_functiondef(target)) IS DISTINCT FROM item->>'beforeMd5' THEN
   RAISE EXCEPTION 'MASTER_INSTALL_DEFINITION_CHANGED: %',item->>'signature';
  END IF;
  IF (SELECT proacl::text FROM pg_proc WHERE oid=target) IS DISTINCT FROM item->>'beforeAcl' THEN
   RAISE EXCEPTION 'MASTER_INSTALL_ACL_CHANGED: %',item->>'signature';
  END IF;
  IF (SELECT pg_get_userbyid(proowner) FROM pg_proc WHERE oid=target) IS DISTINCT FROM 'postgres' THEN
   RAISE EXCEPTION 'MASTER_INSTALL_OWNER_CHANGED: %',item->>'signature';
  END IF;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(plan) LOOP
  target:=to_regprocedure(item->>'signature');original:=pg_get_functiondef(target);updated:=original;
  SELECT proacl INTO acl FROM pg_proc WHERE oid=target;
  FOR change IN SELECT value FROM jsonb_array_elements(item->'changes') LOOP
   matches:=(length(updated)-length(replace(updated,change->>'before','')))/length(change->>'before');
   IF matches<>(change->>'count')::integer THEN RAISE EXCEPTION 'MASTER_INSTALL_PATCH_MISMATCH: %',item->>'signature';END IF;
   updated:=replace(updated,change->>'before',change->>'after');
  END LOOP;
  EXECUTE updated;
  IF (SELECT proacl FROM pg_proc WHERE oid=target) IS DISTINCT FROM acl THEN
   RAISE EXCEPTION 'MASTER_INSTALL_ACL_CHANGED: %',item->>'signature';
  END IF;
  INSERT INTO app_private.master_delegation_install(signature,original_definition,original_acl,patched_md5)
   VALUES(item->>'signature',original,acl,md5(pg_get_functiondef(target)));
 END LOOP;
END $master_install$;

-- Installation does not invite, create or grant any user. Privileged grant is a separate transaction.
COMMIT;
