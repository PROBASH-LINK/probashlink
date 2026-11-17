export const ownerPilotOrigin = 'https://qxuxaymcsrjpzjserwzd.supabase.co';
export const ownerPilotEmail = 'alwafint@gmail.com';

export function validPilotConfig(value: unknown): value is { publishableKey: string } {
  if (!value || typeof value !== 'object') return false;
  const key = (value as Record<string, unknown>).publishableKey;
  // This temporary flow never accepts a service-role JWT or a secret API key.
  return typeof key === 'string' && /^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
}

export function ownerAuthFetch(upstream: typeof fetch = fetch, allowPhoneAuth = false): typeof fetch {
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const path = url.pathname;
    const allowed =
      (allowPhoneAuth && method === 'POST' && ['/auth/v1/otp', '/auth/v1/verify'].includes(path)) ||
      (method === 'POST' && path === '/auth/v1/token' && ['password', 'refresh_token'].includes(url.searchParams.get('grant_type') || '')) ||
      (method === 'GET' && ['/auth/v1/user', '/auth/v1/factors', '/auth/v1/.well-known/jwks.json'].includes(path)) ||
      (method === 'POST' && ['/auth/v1/factors', '/auth/v1/logout'].includes(path)) ||
      (method === 'POST' && /^\/auth\/v1\/factors\/[a-f0-9-]{36}\/(challenge|verify)$/.test(path));
    if (url.origin !== ownerPilotOrigin || url.username || url.password || !allowed) {
      throw new Error('OWNER_PILOT_AUTH_ONLY');
    }
    return upstream(input, { ...init, cache: 'no-store', redirect: 'error', credentials: 'omit' });
  };
}

/** The preview may read identity metadata and its media entitlement, never mutate business data. */
export function previewIdentityFetch(upstream: typeof fetch = fetch): typeof fetch {
  const authFetch = ownerAuthFetch(upstream);
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.startsWith('/auth/')) return authFetch(input, init);
    const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    // This RPC only checks the authenticated actor's existing chat entitlement.
    // Do not allow generic RPC forwarding or upload/send actions in the preview.
    if (url.origin === ownerPilotOrigin && !url.username && !url.password &&
        url.pathname === '/rest/v1/rpc/app_chat_media_authorize' && !url.search && method === 'POST') {
      const body = init?.body ?? (input instanceof Request ? await input.clone().text() : null);
      let payload: Record<string, unknown> | null = null;
      try { payload = typeof body === 'string' ? JSON.parse(body) : null; } catch { /* reject below */ }
      if (payload && Object.keys(payload).length === 1 && Object.hasOwn(payload, 'p_conversation') &&
          (payload.p_conversation === null || (typeof payload.p_conversation === 'string' &&
            /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(payload.p_conversation)))) {
        return upstream(input, { ...init, cache: 'no-store', redirect: 'error', credentials: 'omit' });
      }
      throw new Error('PREVIEW_IDENTITY_READ_ONLY');
    }
    // Explicit, read-only owner directory/history and self company access RPCs only.
    if (url.origin === ownerPilotOrigin && !url.username && !url.password && !url.search && method === 'POST' &&
        ['/rest/v1/rpc/app_master_staff_directory','/rest/v1/rpc/app_master_staff_history','/rest/v1/rpc/app_my_thawabet_access','/rest/v1/rpc/app_my_srp_access','/rest/v1/rpc/app_my_mahmuda_access','/rest/v1/rpc/app_my_ayman_access','/rest/v1/rpc/app_my_isolated_company_access','/rest/v1/rpc/app_employee_onboarding_status'].includes(url.pathname)) {
      const body = init?.body ?? (input instanceof Request ? await input.clone().text() : null);
      let payload: Record<string, unknown> | null = null;
      try { payload = typeof body === 'string' ? JSON.parse(body) : null; } catch { /* deny */ }
      const fields = url.pathname.endsWith('directory') ? ['p_company','p_search','p_role','p_page'] : url.pathname.endsWith('history') ? ['p_company','p_staff'] : [];
      if (!payload || Array.isArray(payload) || Object.keys(payload).some(k => !fields.includes(k))) throw Error('PREVIEW_IDENTITY_READ_ONLY');
      return upstream(input, { ...init, cache:'no-store', redirect:'error', credentials:'omit' });
    }
    const columns: Record<string, string[]> = {
      '/rest/v1/app_memberships': ['user_id','organization_id','active','permissions','portal','legacy_table','legacy_id','verified_at'],
      '/rest/v1/app_organizations': ['id','active'],
      '/rest/v1/staff_list': ['id','name','username','role'],
    };
    const allowedColumns = columns[url.pathname];
    const select = url.searchParams.get('select')?.split(',');
    const uuidFilter = /^eq\.[a-f0-9-]{36}$/i;
    const allowedFilters = url.pathname.endsWith('/app_memberships')
      ? new Set(['select','user_id','organization_id','active']) : new Set(['select','id','active']);
    const validFilter = [...url.searchParams].every(([key, value]) =>
      allowedFilters.has(key) && (key === 'select' || (key === 'active' ? value === 'eq.true' :
        url.pathname.endsWith('/staff_list') ? key === 'id' && /^eq\.[1-9][0-9]{0,9}$/.test(value) : uuidFilter.test(value))));
    const bounded = url.pathname.endsWith('/app_memberships') ? uuidFilter.test(url.searchParams.get('user_id') || '') :
      url.pathname.endsWith('/staff_list') ? /^eq\.[1-9][0-9]{0,9}$/.test(url.searchParams.get('id') || '') : uuidFilter.test(url.searchParams.get('id') || '');
    if (url.origin !== ownerPilotOrigin || url.username || url.password || method !== 'GET' ||
        !allowedColumns || !select?.length || !select.every(column => allowedColumns.includes(column)) ||
        !validFilter || !bounded || [...url.searchParams.keys()].some(key => url.searchParams.getAll(key).length !== 1)) {
      throw new Error('PREVIEW_IDENTITY_READ_ONLY');
    }
    return upstream(input, { ...init, cache: 'no-store', redirect: 'error', credentials: 'omit' });
  };
}
