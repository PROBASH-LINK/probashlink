-- Verified mahmuda project pkvklrqjievifymscozs, private schema preparation only.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
DO $bind$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM lead_inbox.installation WHERE singleton AND agency='mahmuda' AND project_ref='pkvklrqjievifymscozs')
 THEN RAISE EXCEPTION 'DESTINATION_BINDING_MISMATCH'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('probashlink-module-preparation-mahmuda',0));
END $bind$;
DO $schema$ BEGIN
 IF to_regnamespace('ai_private') IS NULL THEN
  CREATE SCHEMA ai_private;
  REVOKE ALL ON SCHEMA ai_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('mahmuda_private') IS NULL THEN
  CREATE SCHEMA mahmuda_private;
  REVOKE ALL ON SCHEMA mahmuda_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('receipt_accounts_private') IS NULL THEN
  CREATE SCHEMA receipt_accounts_private;
  REVOKE ALL ON SCHEMA receipt_accounts_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $schema$ BEGIN
 IF to_regnamespace('takamol_private') IS NULL THEN
  CREATE SCHEMA takamol_private;
  REVOKE ALL ON SCHEMA takamol_private FROM PUBLIC,anon,authenticated,service_role;
 END IF;
END $schema$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('ai_private.customer_chat_phone(text)'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION ai_private.customer_chat_phone(p_value text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare v text:=regexp_replace(translate(coalesce(p_value,''),'০১২৩৪৫৬৭৮৯','0123456789'),'[^0-9]','','g');
begin
 if v ~ '^01[3-9][0-9]{8}$' then v:='88'||v;elsif v ~ '^1[3-9][0-9]{8}$' then v:='880'||v;end if;
 return case when v ~ '^[1-9][0-9]{7,14}$' then v else null end;
end $function$
$install$;
  REVOKE ALL ON FUNCTION ai_private.customer_chat_phone(text) FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('ai_private.customer_chat_phone(text)');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM '398ee915f7d84dc6faa861eafbc14a32' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: ai_private.customer_chat_phone(text)'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: ai_private.customer_chat_phone(text)'; END IF;
END $package$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('mahmuda_private.finance_amount(text,boolean)'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION mahmuda_private.finance_amount(p_value text, p_zero boolean DEFAULT false)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$declare n numeric;begin if p_value is null or p_value!~'^[0-9]{1,10}(\.[0-9]{1,2})?$'then raise exception 'INVALID_AMOUNT'using errcode='22023';end if;n:=p_value::numeric;if n<0 or(not p_zero and n=0)then raise exception 'INVALID_AMOUNT'using errcode='22023';end if;return n;end$function$
$install$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_amount(text,boolean) FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('mahmuda_private.finance_amount(text,boolean)');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM 'f9dcc8f142b62c33fb2b446e58304c82' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: mahmuda_private.finance_amount(text,boolean)'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: mahmuda_private.finance_amount(text,boolean)'; END IF;
END $package$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('mahmuda_private.finance_validate_terms(jsonb)'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION mahmuda_private.finance_validate_terms(t jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$declare k text;n numeric;expected text[]:=array['baseAmount','officeBudget','commissionAmount','officeAllowance','medicalStaffAmount','baseStaffAmount','deliveryStaffAmount','baseThreshold','commissionDays','medicalFee','medicalCost','takamulNormalFee','takamulPremiumFee','takamulCost','trainingFee','trainingCost','manpowerFee'];begin
 if jsonb_typeof(t)is distinct from'object'or(select count(*)from jsonb_object_keys(t))<>cardinality(expected)then return false;end if;
 foreach k in array expected loop if jsonb_typeof(t->k)is distinct from'number'then return false;end if;n:=(t->>k)::numeric;if n<0 or n>100000000 or round(n,2)<>n or(n=0 and k not in('officeAllowance','baseThreshold'))then return false;end if;end loop;
 return (t->>'takamulCost')::numeric=11475 and(t->>'commissionDays')::numeric between 1 and 90 and trunc((t->>'commissionDays')::numeric)=(t->>'commissionDays')::numeric and(t->>'baseThreshold')::numeric<(t->>'baseAmount')::numeric and(t->>'officeBudget')::numeric=(t->>'commissionAmount')::numeric+(t->>'officeAllowance')::numeric+(t->>'medicalStaffAmount')::numeric+(t->>'baseStaffAmount')::numeric+(t->>'deliveryStaffAmount')::numeric;
 exception when others then return false;end$function$
$install$;
  REVOKE ALL ON FUNCTION mahmuda_private.finance_validate_terms(jsonb) FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('mahmuda_private.finance_validate_terms(jsonb)');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM '2e2d038db21fd0ea42e87a075cfb289a' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: mahmuda_private.finance_validate_terms(jsonb)'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: mahmuda_private.finance_validate_terms(jsonb)'; END IF;
END $package$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('receipt_accounts_private.integer_minor(jsonb)'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION receipt_accounts_private.integer_minor(p_value jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare n numeric;
begin
 if jsonb_typeof(p_value) is distinct from 'number' then raise exception 'INVALID_ACCOUNT_AMOUNT' using errcode='22023';end if;
 n:=(p_value#>>'{}')::numeric;
 if n<0 or n>1000000000000 or n<>trunc(n) then raise exception 'INVALID_ACCOUNT_AMOUNT' using errcode='22023';end if;return n::bigint;
end$function$
$install$;
  REVOKE ALL ON FUNCTION receipt_accounts_private.integer_minor(jsonb) FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('receipt_accounts_private.integer_minor(jsonb)');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM '5251be252e6d0fdcd79c2242794a279d' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: receipt_accounts_private.integer_minor(jsonb)'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: receipt_accounts_private.integer_minor(jsonb)'; END IF;
END $package$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('receipt_accounts_private.minor(numeric)'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION receipt_accounts_private.minor(p_value numeric)
 RETURNS bigint
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$begin
 if p_value is null or p_value::text in('NaN','Infinity','-Infinity') or p_value<0 or p_value>10000000000 or p_value<>round(p_value,2) then raise exception 'INVALID_ACCOUNT_AMOUNT' using errcode='22023';end if;
 return (p_value*100)::bigint;
end$function$
$install$;
  REVOKE ALL ON FUNCTION receipt_accounts_private.minor(numeric) FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('receipt_accounts_private.minor(numeric)');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM 'f2902d610c801a61a0b642f76e56dd0e' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: receipt_accounts_private.minor(numeric)'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: receipt_accounts_private.minor(numeric)'; END IF;
END $package$;
DO $package$ DECLARE routine regprocedure := to_regprocedure('takamol_private.phone(text)'); BEGIN
 IF routine IS NULL THEN
  EXECUTE $install$CREATE FUNCTION takamol_private.phone(p_value text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare n text;
begin
 if p_value is null or p_value !~ '^\+?[0-9 ()-]+$' then return null;end if;
 n:=regexp_replace(p_value,'[^0-9]','','g');
 if n ~ '^01[3-9][0-9]{8}$' then n:='88'||n;end if;
 if n !~ '^[1-9][0-9]{7,14}$' or (n like '880%' and n !~ '^8801[3-9][0-9]{8}$') then return null;end if;
 return n;
end $function$
$install$;
  REVOKE ALL ON FUNCTION takamol_private.phone(text) FROM PUBLIC,anon,authenticated,service_role;
  routine:=to_regprocedure('takamol_private.phone(text)');
 END IF;
 IF md5(pg_get_functiondef(routine)) IS DISTINCT FROM 'b36eb733fd593f7bf731154e8029cb81' THEN
  RAISE EXCEPTION 'FUNCTION_DEFINITION_CONFLICT: takamol_private.phone(text)'; END IF;
 IF has_function_privilege('anon',routine,'EXECUTE')
  OR has_function_privilege('authenticated',routine,'EXECUTE') OR has_function_privilege('service_role',routine,'EXECUTE') THEN
   RAISE EXCEPTION 'UNEXPECTED_FUNCTION_GRANT: takamol_private.phone(text)'; END IF;
END $package$;
COMMIT;
