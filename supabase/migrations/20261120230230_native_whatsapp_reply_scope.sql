-- Central only. The public predicate discloses one decision for the current session.
-- The existing service-only claim continues to write human WhatsApp replies.
BEGIN;

DO $preflight$
DECLARE company text; tenant text; claim regprocedure; relation text; required text[];
BEGIN
  IF to_regprocedure('auth.uid()') IS NULL OR to_regprocedure('auth.jwt()') IS NULL
    OR to_regprocedure('app_private.session_is_active()') IS NULL OR to_regprocedure('app_private.employee_account_ready(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Review native WhatsApp identity dependencies';
  END IF;
  FOREACH company IN ARRAY ARRAY['ayman','mahmuda','srp','thawabet'] LOOP
    tenant := company||'_private';
    claim := to_regprocedure(format('public.%I(uuid,uuid,uuid,text)',
      CASE WHEN company='thawabet' THEN 'company_whatsapp_claim' ELSE company||'_company_whatsapp_claim' END));
    IF claim IS NULL OR NOT EXISTS (SELECT FROM pg_catalog.pg_proc WHERE oid=claim AND prosecdef)
      OR NOT has_function_privilege('service_role',claim,'EXECUTE')
      OR has_function_privilege('authenticated',claim,'EXECUTE') OR has_function_privilege('anon',claim,'EXECUTE')
      OR to_regprocedure(format('%I.can_staff_record(uuid,text,text)',tenant)) IS NULL
      OR to_regprocedure(format('%I.staff_role(uuid)',tenant)) IS NULL THEN
      RAISE EXCEPTION 'Review native WhatsApp claim and permissions for %',company;
    END IF;
    FOR relation, required IN SELECT * FROM (VALUES
      ('auth.users',ARRAY['id','confirmed_at','deleted_at','is_anonymous','banned_until']),
      (tenant||'.memberships',ARRAY['auth_user_id','staff_id','access_role','active','verified_at','verified_by']),
      (tenant||'.channel_accounts',ARRAY['channel','account_id','enabled','verified_at']),
      (tenant||'.conversations',ARRAY['id','channel','account_id','assigned_staff','lead_id','last_customer_account_id','last_customer_message_at']),
      (tenant||'.messages',ARRAY['id','conversation_id','sender_type','message_type']),
      (tenant||'.delivery_ledger',ARRAY['operation','actor_id','message_id','conversation_id']),
      (company||'.staff_list',ARRAY['id','username']), (company||'.leads',ARRAY['id','assigned_to'])
    ) dependencies(name,cols) LOOP
      IF EXISTS (SELECT FROM unnest(required) col WHERE NOT EXISTS
        (SELECT FROM pg_catalog.pg_attribute WHERE attrelid=to_regclass(relation) AND attname=col AND NOT attisdropped)) THEN
        RAISE EXCEPTION 'Review native WhatsApp dependencies: %',relation;
      END IF;
    END LOOP;
  END LOOP;
END $preflight$;

CREATE FUNCTION app_private.native_whatsapp_reply_allowed(p_company text,p_actor uuid,p_conversation uuid,p_bridge boolean)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path='' AS $$
DECLARE
  tenant text;
  allowed boolean;
  claim regprocedure;
BEGIN
  IF p_company IS NULL OR p_company NOT IN ('ayman','mahmuda','srp','thawabet')
    OR p_actor IS NULL OR p_conversation IS NULL THEN RETURN false; END IF;
  tenant := p_company || '_private';
  claim := to_regprocedure(format('public.%I(uuid,uuid,uuid,text)',
    CASE WHEN p_company='thawabet' THEN 'company_whatsapp_claim' ELSE p_company||'_company_whatsapp_claim' END));
  IF claim IS NULL OR NOT EXISTS (SELECT FROM pg_catalog.pg_proc WHERE oid=claim AND prosecdef)
      OR NOT has_function_privilege('service_role',claim,'EXECUTE')
    OR has_function_privilege('anon',claim,'EXECUTE') OR has_function_privilege('authenticated',claim,'EXECUTE') THEN
    RETURN false;
  END IF;

  -- A Master delegation can make staff_role() return 'owner' without a native
  -- membership. Require a real personal membership and the native thread ACL.
  EXECUTE format($query$
    SELECT EXISTS (
      SELECT FROM %1$I.conversations c
      JOIN %1$I.channel_accounts a ON a.channel='whatsapp' AND a.account_id=c.account_id
      JOIN %1$I.memberships m ON m.auth_user_id=$1
      LEFT JOIN %2$I.staff_list s ON s.id=m.staff_id
      JOIN auth.users u ON u.id=m.auth_user_id
      WHERE c.id=$2 AND c.channel='whatsapp'
        AND m.active AND m.verified_at IS NOT NULL AND m.verified_by IS NOT NULL
        AND (($4 AND m.access_role IN ('owner','admin','staff')) OR
          (NOT $4 AND m.access_role IN ('owner','admin','staff','hr','operations')))
        AND (m.access_role='owner' OR s.id IS NOT NULL)
        AND (%1$I.staff_role($1)=m.access_role OR
          (%1$I.staff_role($1)='owner' AND (m.access_role='admin' OR
            (m.access_role='staff' AND nullif(s.username,'')=c.assigned_staff AND
              (c.lead_id IS NULL OR EXISTS (SELECT FROM %2$I.leads l WHERE l.id=c.lead_id AND l.assigned_to=s.username))))))
        AND u.deleted_at IS NULL AND u.is_anonymous IS FALSE
        AND (u.banned_until IS NULL OR u.banned_until<=$3)
        AND ((NOT $4 AND m.access_role NOT IN ('admin','staff')) OR (u.confirmed_at IS NOT NULL AND app_private.employee_account_ready($1)))
        AND %1$I.can_staff_record($1,'conversation',c.id::text)
        AND a.enabled AND a.verified_at IS NOT NULL
        AND c.account_id ~ '^[0-9]+$' AND c.account_id<>'1316430438228100'
        AND c.last_customer_account_id=c.account_id
        AND c.last_customer_message_at>$3-interval '24 hours' AND c.last_customer_message_at<=$3
        AND 1=(SELECT count(*) FROM (
          SELECT account_id FROM ayman_private.channel_accounts WHERE channel='whatsapp' AND enabled
          UNION ALL SELECT account_id FROM mahmuda_private.channel_accounts WHERE channel='whatsapp' AND enabled
          UNION ALL SELECT account_id FROM srp_private.channel_accounts WHERE channel='whatsapp' AND enabled
          UNION ALL SELECT account_id FROM thawabet_private.channel_accounts WHERE channel='whatsapp' AND enabled
        ) bound WHERE bound.account_id=c.account_id)
    )
  $query$,tenant,p_company) INTO allowed USING p_actor,p_conversation,clock_timestamp(),p_bridge;
  RETURN allowed IS TRUE;
EXCEPTION WHEN invalid_schema_name OR undefined_table OR undefined_function OR undefined_column THEN
  RETURN false;
END $$;
REVOKE ALL ON FUNCTION app_private.native_whatsapp_reply_allowed(text,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION app_private.guard_native_whatsapp_text_claim()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  company text := TG_ARGV[0];
  chat record;
  sender text;
BEGIN
  IF TG_TABLE_SCHEMA IS DISTINCT FROM company||'_private' OR TG_TABLE_NAME<>'delivery_ledger'
    OR company NOT IN ('ayman','mahmuda','srp','thawabet') THEN RAISE insufficient_privilege; END IF;

  EXECUTE format('SELECT channel,lead_id FROM %I.conversations WHERE id=$1 FOR UPDATE',TG_TABLE_SCHEMA)
    INTO STRICT chat USING NEW.conversation_id;
  IF chat.channel IS NULL THEN RAISE insufficient_privilege; END IF;
  IF chat.channel<>'whatsapp' THEN RETURN NEW; END IF;
  EXECUTE format('SELECT sender_type FROM %I.messages WHERE id=$1 AND conversation_id=$2 AND message_type=''text'' FOR SHARE',TG_TABLE_SCHEMA)
    INTO sender USING NEW.message_id,NEW.conversation_id;
  IF sender IN ('ai','system') THEN RETURN NEW; END IF;
  IF sender IS DISTINCT FROM 'staff' THEN RAISE insufficient_privilege; END IF;

  -- Account setup can insert a new conflicting row in a different tenant. Lock
  -- these four tiny registries in one order, including an as-yet absent row.
  LOCK TABLE ayman_private.channel_accounts,mahmuda_private.channel_accounts,
    srp_private.channel_accounts,thawabet_private.channel_accounts IN SHARE MODE;
  EXECUTE format('SELECT 1 FROM %I.memberships m JOIN auth.users u ON u.id=m.auth_user_id
    WHERE m.auth_user_id=$1 FOR SHARE OF m,u',TG_TABLE_SCHEMA) USING NEW.actor_id;
  EXECUTE format('SELECT 1 FROM %I.staff_list s JOIN %I.memberships m ON m.staff_id=s.id
    WHERE m.auth_user_id=$1 FOR SHARE OF s',company,TG_TABLE_SCHEMA) USING NEW.actor_id;
  IF chat.lead_id IS NOT NULL THEN
    EXECUTE format('SELECT 1 FROM %I.leads WHERE id=$1 FOR SHARE',company) USING chat.lead_id;
  END IF;
  IF app_private.native_whatsapp_reply_allowed(company,NEW.actor_id,NEW.conversation_id,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'NATIVE_WHATSAPP_REPLY_DENIED' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.guard_native_whatsapp_text_claim() FROM PUBLIC,anon,authenticated,service_role;

-- Rehearse the invoker trigger's database access as the effective owner of each
-- existing SECURITY DEFINER claim. No rows are scanned, sent or updated.
DO $owners$
DECLARE company text; tenant text; claim regprocedure; owner_name name; installer name := current_user;
BEGIN
  FOREACH company IN ARRAY ARRAY['ayman','mahmuda','srp','thawabet'] LOOP
    tenant := company||'_private';
    claim := to_regprocedure(format('public.%I(uuid,uuid,uuid,text)',
      CASE WHEN company='thawabet' THEN 'company_whatsapp_claim' ELSE company||'_company_whatsapp_claim' END));
    SELECT pg_catalog.pg_get_userbyid(proowner) INTO STRICT owner_name FROM pg_catalog.pg_proc WHERE oid=claim AND prosecdef;
    BEGIN
      IF owner_name<>installer THEN EXECUTE format('SET LOCAL ROLE %I',owner_name); END IF;
      IF NOT has_schema_privilege('app_private','USAGE')
        OR NOT has_function_privilege('app_private.native_whatsapp_reply_allowed(text,uuid,uuid,boolean)','EXECUTE')
        OR NOT has_function_privilege('app_private.guard_native_whatsapp_text_claim()','EXECUTE')
        OR NOT has_function_privilege('app_private.employee_account_ready(uuid)','EXECUTE')
        OR NOT has_function_privilege(format('%I.staff_role(uuid)',tenant),'EXECUTE')
        OR NOT has_function_privilege(format('%I.can_staff_record(uuid,text,text)',tenant),'EXECUTE') THEN
        RAISE EXCEPTION 'private schema usage or helper execution denied' USING ERRCODE='42501';
      END IF;
      PERFORM id,confirmed_at,deleted_at,is_anonymous,banned_until FROM auth.users WHERE false FOR SHARE;
      EXECUTE format('SELECT auth_user_id,staff_id,active,access_role,verified_at,verified_by FROM %I.memberships WHERE false FOR SHARE',tenant);
      EXECUTE format('SELECT id,username FROM %I.staff_list WHERE false FOR SHARE',company);
      EXECUTE format('SELECT id,assigned_to FROM %I.leads WHERE false FOR SHARE',company);
      EXECUTE format('SELECT id,channel,account_id,lead_id,assigned_staff,last_customer_account_id,last_customer_message_at
        FROM %I.conversations WHERE false FOR UPDATE',tenant);
      EXECUTE format('SELECT id,conversation_id,sender_type,message_type FROM %I.messages WHERE false FOR SHARE',tenant);
      LOCK TABLE ayman_private.channel_accounts,mahmuda_private.channel_accounts,
        srp_private.channel_accounts,thawabet_private.channel_accounts IN SHARE MODE;
      PERFORM channel,account_id,enabled,verified_at FROM ayman_private.channel_accounts WHERE false
        UNION ALL SELECT channel,account_id,enabled,verified_at FROM mahmuda_private.channel_accounts WHERE false
        UNION ALL SELECT channel,account_id,enabled,verified_at FROM srp_private.channel_accounts WHERE false
        UNION ALL SELECT channel,account_id,enabled,verified_at FROM thawabet_private.channel_accounts WHERE false;
      IF owner_name<>installer THEN EXECUTE format('SET LOCAL ROLE %I',installer); END IF;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE EXCEPTION 'Native WhatsApp claim owner lacks required existing privileges for %: %',company,SQLERRM USING ERRCODE='42501';
    END;
  END LOOP;
END $owners$;

DO $install$
DECLARE company text; tenant text;
BEGIN
  FOREACH company IN ARRAY ARRAY['ayman','mahmuda','srp','thawabet'] LOOP
    tenant:=company||'_private';
    EXECUTE format('CREATE TRIGGER guard_native_whatsapp_text_claim BEFORE INSERT ON %I.delivery_ledger
      FOR EACH ROW WHEN (NEW.operation=''text'') EXECUTE FUNCTION app_private.guard_native_whatsapp_text_claim(%L)',tenant,company);
  END LOOP;
END $install$;

CREATE FUNCTION public.app_my_native_whatsapp_reply(p_company text,p_conversation uuid)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := auth.uid(); ledger regclass;
BEGIN
  IF actor IS NULL OR p_company IS NULL OR p_company NOT IN ('thawabet','srp','mahmuda','ayman')
    OR p_conversation IS NULL OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'
    OR coalesce(auth.jwt()->>'aal','') NOT IN ('aal1','aal2')
    OR app_private.session_is_active() IS NOT TRUE THEN RETURN false; END IF;
  ledger := to_regclass(format('%I.delivery_ledger',p_company||'_private'));
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_trigger WHERE tgrelid=ledger AND tgname='guard_native_whatsapp_text_claim'
    AND tgfoid='app_private.guard_native_whatsapp_text_claim()'::regprocedure AND tgenabled IN ('O','A')) THEN
    RETURN false;
  END IF;
  RETURN app_private.native_whatsapp_reply_allowed(p_company,actor,p_conversation,true);
EXCEPTION WHEN invalid_schema_name OR undefined_table OR undefined_function OR undefined_column THEN
  RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.app_my_native_whatsapp_reply(text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_my_native_whatsapp_reply(text,uuid) TO authenticated;
COMMIT;
