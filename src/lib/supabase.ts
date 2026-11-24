import { createBrowserClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { previewDataFetch } from './security/preview-data-transport';
import { browserSupabaseEndpoint, publicAuthConfiguration } from './security/public-auth-config';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';

// The isolated preview transports reads through an owner/MFA-checked server
// endpoint. It never gives the legacy business client a live Auth credential.
export const isReadOnlyPreview = process.env.NODE_ENV === 'development' && supabaseUrl === 'http://127.0.0.1:54329';
export const supabase = isReadOnlyPreview
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: previewDataFetch() },
    })
  : (() => {
      const config = publicAuthConfiguration({url: supabaseUrl, anonKey: supabaseAnonKey});
      const endpoint = browserSupabaseEndpoint(config.url, typeof window === 'undefined' ? '' : window.location.host);
      return createBrowserClient(endpoint.url, config.key, {
        cookieOptions: endpoint.cookieName ? {name: endpoint.cookieName} : undefined,
      });
    })();
