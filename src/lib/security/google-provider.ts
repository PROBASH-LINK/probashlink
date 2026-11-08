import 'server-only';
import {googleLoginRollout} from './google-login';
export async function googleSignInAvailable(config: {url: string; key: string; preview: boolean}) {
  if (!googleLoginRollout(process.env, config.preview)) return false;
  try {
    const response = await fetch(`${config.url}/auth/v1/settings`, {
      headers: {apikey: config.key}, next: {revalidate: 60}, redirect: 'error', signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return false;
    const settings = await response.json();
    return settings.external?.google === true;
  } catch { return false; }
}
