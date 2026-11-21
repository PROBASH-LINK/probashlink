-- Disable the four scoped release switches and roll back the guarded Edge senders before this step.
-- Native inbound history, claims, receipts and earlier role guards are retained.
BEGIN;
SET LOCAL lock_timeout='5s';
DROP FUNCTION public.app_my_native_whatsapp_dispatch(text,uuid,uuid,text,text,text);
DROP FUNCTION public.app_my_native_whatsapp_reply_v2(text,uuid);
DROP TRIGGER guard_native_whatsapp_staff_consent ON ayman_private.delivery_ledger;
DROP TRIGGER guard_native_whatsapp_staff_consent ON mahmuda_private.delivery_ledger;
DROP TRIGGER guard_native_whatsapp_staff_consent ON srp_private.delivery_ledger;
DROP TRIGGER guard_native_whatsapp_staff_consent ON thawabet_private.delivery_ledger;
DROP FUNCTION app_private.guard_native_whatsapp_staff_consent();
DROP FUNCTION app_private.native_whatsapp_contact_allowed(text,uuid);
DROP FUNCTION app_private.native_whatsapp_stop_command(text);
COMMIT;
