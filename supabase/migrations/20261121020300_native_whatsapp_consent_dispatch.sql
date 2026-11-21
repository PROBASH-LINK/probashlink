-- Central four-agency human WhatsApp text only. Existing account-native history is the source of consent.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='5s';

-- These exact writers bind a verified webhook event to the native conversation and provider timestamp,
-- preserve original request idempotency, and finish a claimed send only once.
DO $check$
DECLARE r record; f regprocedure;
BEGIN
  IF to_regprocedure('public.app_my_native_whatsapp_reply(text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'Install the reviewed native role and window guard first';
  END IF;
  FOR r IN SELECT * FROM (VALUES
    ('company_whatsapp','fad482d86e2d6666eda643d0a680f568','878d7e1a1dc81f9879ab1884ae7baa13','032c9d59c11d17bad3109da0db376001'),
    ('srp_company_whatsapp','b934836f75854df7cb30c936ecddbad2','6ed81f19d98445dc6080bc412a64d19c','8f9f78ed04305166c0f1734574ecb191'),
    ('mahmuda_company_whatsapp','b954fa7d6c47678845865e67d4ec3987','7e748d04323ac738467305ade759937a','3640fa164bc3a30fbf4172ee7e845132'),
    ('ayman_company_whatsapp','29f2bc809ba49a720295a325b150f3ac','fbc54d358e23f417785e083c54e665a6','2bba1fedd78c8cb19ec8d95b0b951e5a')
  ) funcs(prefix,claim,inbound,complete)
  CROSS JOIN LATERAL (VALUES ('_claim(uuid,uuid,uuid,text)',claim),('_inbound(text,jsonb)',inbound),
    ('_complete(uuid,text,text,text)',complete)) part(suffix,digest) LOOP
    f:=to_regprocedure('public.'||r.prefix||r.suffix);
    IF f IS NULL OR md5(pg_get_functiondef(f))<>r.digest OR NOT has_function_privilege('service_role',f,'execute')
      OR has_function_privilege('authenticated',f,'execute') OR has_function_privilege('anon',f,'execute') THEN
      RAISE EXCEPTION 'Review native writer definition or grants for %',r.prefix||r.suffix;
    END IF;
  END LOOP;
END $check$;

CREATE FUNCTION app_private.native_whatsapp_stop_command(body text)
RETURNS boolean LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $f$
  SELECT CASE
    WHEN lower(btrim(regexp_replace(regexp_replace(body,'[[:space:]]+',' ','g'),'[[:space:].!?।]+$','','g'))) IN
      ('stop','unsubscribe','বন্ধ','বন্ধ করুন','মেসেজ বন্ধ করুন','মেসেজ দেবেন না','মেসেজ দিবেন না',
       'আমাকে মেসেজ দেবেন না','আমাকে মেসেজ দিবেন না','please stop','stop messaging me','please stop messaging me',
       'stop sending me messages','please stop sending me messages','do not message me','do not contact me',
       'please do not contact me','please unsubscribe me') THEN true
    WHEN lower(btrim(body)) IN ('start','subscribe','আবার চালু') THEN false
    ELSE NULL END
$f$;
REVOKE ALL ON FUNCTION app_private.native_whatsapp_stop_command(text) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION app_private.native_whatsapp_contact_allowed(company text,chat uuid)
RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path=pg_catalog AS $f$
DECLARE eligible boolean;
BEGIN
  IF company IS NULL OR company NOT IN ('ayman','mahmuda','srp','thawabet') OR chat IS NULL THEN RETURN false; END IF;
  EXECUTE format($q$
    SELECT EXISTS (SELECT FROM %1$I.conversations c
      WHERE c.id=$1 AND c.channel='whatsapp' AND c.phone_number ~ '^[0-9]{7,15}$'
      AND c.last_customer_account_id=c.account_id AND c.last_customer_message_at>$2-interval '24 hours'
      AND c.last_customer_message_at<=$2
      AND EXISTS (SELECT FROM %1$I.messages m JOIN %1$I.webhook_events e
        ON e.channel=c.channel AND e.account_id=c.account_id AND e.event_key='message:'||m.meta_message_id
        WHERE m.conversation_id=c.id AND m.sender_type='customer' AND m.status='received'
        AND m.created_at=c.last_customer_message_at AND e.processed_at IS NOT NULL)
      AND (SELECT app_private.native_whatsapp_stop_command(m.content)
        FROM %1$I.messages m JOIN %1$I.webhook_events e
        ON e.channel=c.channel AND e.account_id=c.account_id AND e.event_key='message:'||m.meta_message_id
        WHERE m.conversation_id=c.id AND m.sender_type='customer' AND m.message_type='text'
        AND m.status='received' AND e.processed_at IS NOT NULL
        AND app_private.native_whatsapp_stop_command(m.content) IS NOT NULL
        ORDER BY m.created_at DESC,app_private.native_whatsapp_stop_command(m.content) DESC LIMIT 1
      ) IS NOT TRUE)
  $q$,company||'_private') INTO eligible USING chat,clock_timestamp();
  RETURN eligible IS TRUE;
END $f$;
REVOKE ALL ON FUNCTION app_private.native_whatsapp_contact_allowed(text,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION app_private.guard_native_whatsapp_staff_consent()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $f$
DECLARE company text:=TG_ARGV[0]; channel_name text; human boolean;
BEGIN
  IF company NOT IN ('ayman','mahmuda','srp','thawabet') OR TG_TABLE_SCHEMA<>company||'_private'
    OR TG_TABLE_NAME<>'delivery_ledger' THEN RAISE insufficient_privilege; END IF;
  -- The native claim owns the conversation lock. The signed inbound writer locks that same row
  -- before recording the customer message and its processed webhook marker in one transaction.
  EXECUTE format('SELECT channel FROM %I.conversations WHERE id=$1 FOR SHARE',TG_TABLE_SCHEMA)
    INTO STRICT channel_name USING NEW.conversation_id;
  IF channel_name<>'whatsapp' THEN RETURN NEW; END IF;
  EXECUTE format('SELECT sender_type=''staff'' FROM %I.messages WHERE id=$1 AND conversation_id=$2',TG_TABLE_SCHEMA)
    INTO STRICT human USING NEW.message_id,NEW.conversation_id;
  IF human AND NOT app_private.native_whatsapp_contact_allowed(company,NEW.conversation_id) THEN
    RAISE EXCEPTION 'NATIVE_WHATSAPP_CONSENT_DENIED' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION app_private.guard_native_whatsapp_staff_consent() FROM PUBLIC,anon,authenticated,service_role;

DO $guards$
DECLARE company text;
BEGIN
  FOREACH company IN ARRAY ARRAY['ayman','mahmuda','srp','thawabet'] LOOP
    EXECUTE format('CREATE TRIGGER guard_native_whatsapp_staff_consent BEFORE INSERT ON %I.delivery_ledger
      FOR EACH ROW WHEN (NEW.operation=''text'') EXECUTE FUNCTION app_private.guard_native_whatsapp_staff_consent(%L)',
      company||'_private',company);
  END LOOP;
END $guards$;

CREATE FUNCTION public.app_my_native_whatsapp_reply_v2(p_company text,p_conversation uuid)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $f$
BEGIN
  IF public.app_my_native_whatsapp_reply(p_company,p_conversation) IS NOT TRUE THEN RETURN false; END IF;
  IF NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid=to_regclass(format('%I.delivery_ledger',p_company||'_private'))
      AND tgname='guard_native_whatsapp_staff_consent' AND tgfoid='app_private.guard_native_whatsapp_staff_consent()'::regprocedure
      AND tgenabled IN ('O','A')) THEN RETURN false; END IF;
  RETURN app_private.native_whatsapp_contact_allowed(p_company,p_conversation);
END $f$;
REVOKE ALL ON FUNCTION public.app_my_native_whatsapp_reply_v2(text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_my_native_whatsapp_reply_v2(text,uuid) TO authenticated;

CREATE FUNCTION public.app_my_native_whatsapp_dispatch(p_company text,p_conversation uuid,p_request uuid,p_account text,p_peer text,p_body_sha256 text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $f$
DECLARE actor uuid:=auth.uid(); held boolean;
BEGIN
  -- Native direct callers keep the pre-existing assigned HR/operations authority. The Central web bridge
  -- continues to restrict its own preflight to owner, admin and assigned Staff.
  IF actor IS NULL OR p_company IS NULL OR p_company NOT IN ('ayman','mahmuda','srp','thawabet') OR p_request IS NULL
    OR auth.jwt()->>'iss' IS DISTINCT FROM 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'
    OR coalesce(auth.jwt()->>'aal','') NOT IN ('aal1','aal2') OR app_private.session_is_active() IS NOT TRUE
    OR app_private.native_whatsapp_reply_allowed(p_company,actor,p_conversation,false) IS NOT TRUE THEN RETURN false; END IF;
  IF 2<>(SELECT count(*) FROM pg_trigger WHERE tgrelid=to_regclass(format('%I.delivery_ledger',p_company||'_private'))
    AND (tgname,tgfoid) IN (('guard_native_whatsapp_text_claim','app_private.guard_native_whatsapp_text_claim()'::regprocedure),
      ('guard_native_whatsapp_staff_consent','app_private.guard_native_whatsapp_staff_consent()'::regprocedure)) AND tgenabled IN ('O','A'))
    THEN RETURN false; END IF;
  -- Graph receives only the original claimed peer, account and text. Serialize against an inbound STOP
  -- that is still being written, then use a new READ COMMITTED snapshot for consent and ownership.
  EXECUTE format('SELECT true FROM %1$I.conversations c JOIN %1$I.delivery_ledger d ON d.conversation_id=c.id
    WHERE c.id=$1 AND d.request_id=$2 AND d.actor_id=$3 FOR SHARE OF c,d',p_company||'_private')
    INTO held USING p_conversation,p_request,actor;
  IF held IS NOT TRUE THEN RETURN false; END IF;
  EXECUTE format($q$
    SELECT true FROM %1$I.conversations c JOIN %1$I.delivery_ledger d ON d.conversation_id=c.id
    JOIN %1$I.messages m ON m.conversation_id=c.id AND m.id=d.message_id
    WHERE c.id=$1 AND c.channel='whatsapp' AND c.account_id=$4 AND c.phone_number=$5
    AND d.request_id=$2 AND d.actor_id=$3 AND d.operation='text' AND d.state='sending' AND d.provider_id IS NULL
    AND m.sender_type='staff' AND m.message_type='text' AND m.status='sending' AND m.meta_message_id IS NULL
    AND d.payload_hash=md5(m.content) AND encode(sha256(convert_to(m.content,'UTF8')),'hex')=$6
    AND NOT EXISTS (SELECT FROM %1$I.messages stopped JOIN %1$I.webhook_events e
      ON e.channel=c.channel AND e.account_id=c.account_id AND e.event_key='message:'||stopped.meta_message_id
      WHERE stopped.conversation_id=c.id AND stopped.sender_type='customer' AND stopped.status='received'
      AND stopped.message_type='text' AND app_private.native_whatsapp_stop_command(stopped.content) IS TRUE
      AND e.processed_at>=d.created_at)
    FOR SHARE OF c,d,m$q$,p_company||'_private') INTO held USING p_conversation,p_request,actor,p_account,p_peer,p_body_sha256;
  IF held IS NOT TRUE THEN RETURN false; END IF;
  RETURN app_private.native_whatsapp_reply_allowed(p_company,actor,p_conversation,false)
    AND app_private.native_whatsapp_contact_allowed(p_company,p_conversation);
END $f$;
REVOKE ALL ON FUNCTION public.app_my_native_whatsapp_dispatch(text,uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_my_native_whatsapp_dispatch(text,uuid,uuid,text,text,text) TO authenticated;
COMMIT;
