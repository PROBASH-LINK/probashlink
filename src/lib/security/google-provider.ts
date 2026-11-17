import 'server-only';
import {googleLoginRollout, googleProviderReady} from './google-login';
export async function googleSignInAvailable(config: {url: string; key: string; preview: boolean}) {
  if (!googleLoginRollout(process.env, config.preview)) return false;
  try {
    const response = await fetch(`${config.url}/auth/v1/settings`, {
      headers: {apikey: config.key}, next: {revalidate: 60}, redirect: 'error', signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return false;
    const settings = await response.json();
    // An Auth identity never grants application access. Every callback separately
    // requires an existing approved workspace membership, regardless of flags.
    // Projects may additionally require identities to exist before OAuth; this
    // optional provider policy must not change the shared project's signup setting.
    const requirePrecreatedAccount = process.env.GOOGLE_AUTH_REQUIRE_PRECREATED_ACCOUNT === 'true';
    return googleProviderReady(settings, requirePrecreatedAccount);
  } catch { return false; }
}
