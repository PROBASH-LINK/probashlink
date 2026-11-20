-- Remove only the native reply preflight and its four new ledger guards.
BEGIN;
DROP FUNCTION public.app_my_native_whatsapp_reply(text,uuid);
DROP TRIGGER guard_native_whatsapp_text_claim ON ayman_private.delivery_ledger;
DROP TRIGGER guard_native_whatsapp_text_claim ON mahmuda_private.delivery_ledger;
DROP TRIGGER guard_native_whatsapp_text_claim ON srp_private.delivery_ledger;
DROP TRIGGER guard_native_whatsapp_text_claim ON thawabet_private.delivery_ledger;
DROP FUNCTION app_private.guard_native_whatsapp_text_claim();
DROP FUNCTION app_private.native_whatsapp_reply_allowed(text,uuid,uuid,boolean);
COMMIT;
