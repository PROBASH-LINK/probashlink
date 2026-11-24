import { authConfiguration } from '@/lib/security/auth-config';
import { browserSupabaseEndpoint } from '@/lib/security/public-auth-config';
import { googleSignInAvailable } from '@/lib/security/google-provider';
import { privateHeaders } from '@/lib/security/http';

export async function GET(request: Request) {
  try {
    const config = await authConfiguration();
    if (process.env.APP_ENV === 'isolated' && !config.preview) throw Error('PREVIEW_AUTH_NOT_CONFIGURED');
    // Only the publishable/anon client configuration. No service-role or private keys.
    const whatsappLogin = (config.preview && config.whatsappLoginReady === true) || (!config.preview && process.env.APP_ENV !== 'isolated' && process.env.WHATSAPP_AUTH_ENABLED === 'true'
      && (process.env.WHATSAPP_AUTH_PROVIDER === 'ultramsg-postgres' || (Boolean(process.env.SUPABASE_SEND_SMS_HOOK_SECRET && process.env.SUPABASE_SERVICE_ROLE_KEY)
      && (process.env.WHATSAPP_AUTH_PROVIDER === 'ultramsg'
        ? Boolean(process.env.ULTRAMSG_TOKEN && process.env.ULTRAMSG_INSTANCE_ID)
        : Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_BUSINESS_ACCOUNT_ID)))));
    const googleLogin = await googleSignInAvailable(config);
    const endpoint = config.preview ? {} : browserSupabaseEndpoint(config.url, request.headers.get('host') ?? new URL(request.url).host);
    return Response.json({ ...config, ...endpoint, whatsappLogin, googleLogin }, { headers: privateHeaders });
  } catch {
    return Response.json({ error: 'AUTH_NOT_CONFIGURED' }, { status: 503, headers: privateHeaders });
  }
}
