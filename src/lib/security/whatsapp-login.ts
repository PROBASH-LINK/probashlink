import 'server-only';

/** Preview readiness comes from the validated local owner configuration. */
export function whatsappLoginAvailable(config: { preview: boolean; whatsappLoginReady?: boolean }) {
  const env = process.env;
  if (env.WHATSAPP_AUTH_ENABLED && env.WHATSAPP_AUTH_ENABLED !== 'true') return false;
  if (env.WHATSAPP_AUTH_PROVIDER && env.WHATSAPP_AUTH_PROVIDER !== 'meta') return false;
  if (config.preview) return env.NODE_ENV === 'development' && env.APP_ENV === 'isolated' && config.whatsappLoginReady === true;
  return env.APP_ENV !== 'isolated' && env.WHATSAPP_AUTH_ENABLED === 'true' &&
    Boolean(env.SUPABASE_SEND_SMS_HOOK_SECRET && env.SUPABASE_SERVICE_ROLE_KEY &&
      env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_BUSINESS_ACCOUNT_ID);
}
