import { authConfiguration } from '@/lib/security/auth-config';
import { browserSupabaseEndpoint } from '@/lib/security/public-auth-config';
import { googleSignInAvailable } from '@/lib/security/google-provider';
import { whatsappLoginAvailable } from '@/lib/security/whatsapp-login';
import { privateHeaders } from '@/lib/security/http';

export async function GET(request: Request) {
  try {
    const config = await authConfiguration();
    if (process.env.APP_ENV === 'isolated' && !config.preview) throw Error('PREVIEW_AUTH_NOT_CONFIGURED');
    // Only the publishable/anon client configuration. No service-role or private keys.
    const whatsappLogin = whatsappLoginAvailable(config);
    const googleLogin = await googleSignInAvailable(config);
    const endpoint = config.preview ? {} : browserSupabaseEndpoint(config.url, request.headers.get('host') ?? new URL(request.url).host);
    return Response.json({ ...config, ...endpoint, whatsappLogin, googleLogin }, { headers: privateHeaders });
  } catch {
    return Response.json({ error: 'AUTH_NOT_CONFIGURED' }, { status: 503, headers: privateHeaders });
  }
}
