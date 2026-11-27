import {isIsolatedCompanyId} from '@/lib/companies/catalog';
// Match @supabase/ssr's persistent Auth-cookie lifetime. This does not extend
// JWT validity or bypass server-side session, membership or MFA checks.
export const sessionCookieMaxAge = 400 * 24 * 60 * 60;

export function verifiedDashboardPath(session: { portal?: unknown; organizationId?: unknown; masterDashboard?: unknown;platformMaster?:unknown;founderDashboard?:unknown;centralDashboard?:unknown;agencyDashboard?:unknown;staffDashboard?:unknown;marketingDashboard?:unknown;agencyInvitation?:unknown;chooseAccess?:unknown;company?:unknown;companyRole?:unknown;setupRequired?:unknown;marketplace?:unknown }) {
  if(session.setupRequired===true)return '/reset-password';
  if(session.portal==='management' && session.platformMaster===true && session.masterDashboard===true)return session.founderDashboard===true?'/grand-master':'/admin';
  if(session.portal==='management' && session.centralDashboard===true)
    return session.chooseAccess===true ? '/management/agencies/access-control' : '/central';
  if(session.portal==='management' && session.agencyDashboard===true)
    return session.chooseAccess===true ? '/management/agencies/access-control' : '/agency-admin';
  if(session.portal==='management' && session.staffDashboard===true)
    return session.chooseAccess===true ? '/management/agencies/access-control' : '/staff-dashboard';
  if(session.portal==='management' && session.marketingDashboard===true)
    return session.chooseAccess===true ? '/management/agencies/access-control' : '/marketing-dashboard';
  if(session.portal==='management' && session.agencyInvitation===true)return '/agency-invitations';
  if(session.portal==='management' && session.marketplace===true)return '/management/marketplace';
  if(session.portal==='management'&&isIsolatedCompanyId(session.company)&&['owner','admin','hr','staff','operations'].includes(String(session.companyRole)))return `/management/agencies/${session.company}`;
  if (typeof session.portal !== 'string' || !['management','ksa','agent','remote'].includes(session.portal)
    || typeof session.organizationId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(session.organizationId)) return null;
  if(session.portal==='management' && session.masterDashboard===true)return session.founderDashboard===true?'/grand-master':'/admin';
  return `/${session.portal}/dashboard`;
}

/** Navigation hint only: it grants no account, role or company permission. */
export function probashLinkLaunch(search: string) {
  return new URLSearchParams(search).get('app') === 'probashlink';
}

export function verifiedAppDashboardPath(session: Parameters<typeof verifiedDashboardPath>[0], profile: {role?: unknown}) {
  const fallback = verifiedDashboardPath(session);
  if (!fallback || fallback === '/reset-password' || session.portal !== 'management' || session.masterDashboard === true || session.centralDashboard === true || session.agencyDashboard === true || session.staffDashboard === true || session.marketingDashboard === true || session.agencyInvitation === true) return fallback;
  if (!profile || typeof profile !== 'object') return null;
  if (isIsolatedCompanyId(session.company)) return `/management/agencies/${session.company}?module=leads`;
  if (session.company == null || session.company === 'alislah') return '/management/dashboard/whatsapp-chat';
  return null;
}

// Only server-verified authenticated sessions can resume. Local profile caches and client
// JWT decoding never establish authorization. Also check current profile access
// so a disabled legacy account cannot loop between the dashboard and login.
export async function resumeVerifiedSession(signal: AbortSignal, request: typeof fetch = fetch, appLaunch = false, options: {timeoutMs?:number;founderLaunch?:boolean} = {}) {
  // Bound the response body too; a stalled connection must not hide the login form forever.
  const read = async (url:string) => {
    const timeout = new AbortController();
    const timer = setTimeout(()=>timeout.abort(),options.timeoutMs??10000);
    try {
      const response = await request(url,{cache:'no-store',signal:AbortSignal.any([signal,timeout.signal])});
      const body: unknown = await response.json();
      if(signal.aborted||timeout.signal.aborted)throw Error('SESSION_RESUME_UNAVAILABLE');
      return {response,body:body as Record<string,unknown>};
    }catch{throw Error('SESSION_RESUME_UNAVAILABLE');}
    finally{clearTimeout(timer);}
  };
  const {response,body:session} = await read(options.founderLaunch?'/api/auth/session?workspace=grand-master':'/api/auth/session');
  if (response.status === 401) return null;
  if (response.status === 403 && session.error === 'MFA_REQUIRED') return null;
  if (!response.ok) throw Error('SESSION_RESUME_UNAVAILABLE');
  const path = verifiedDashboardPath(session);
  if (!path) throw Error('SESSION_RESUME_UNAVAILABLE');
  if(path==='/admin' && session.platformMaster===true)return path;
  if(path==='/central' || path==='/agency-admin' || path==='/staff-dashboard' || path==='/marketing-dashboard' || path==='/management/agencies/access-control')return path;
  if(path==='/agency-invitations' || path==='/reset-password' || path==='/management/marketplace')return path;
  const {response:profile,body:currentProfile} = await read(path==='/grand-master'?'/api/auth/profile?view=grand-master-scope':
    `/api/auth/profile?portal=${encodeURIComponent(String(session.portal))}&view=workspace${isIsolatedCompanyId(session.company)?`&company=${session.company}`:''}`);
  if (!profile.ok) throw Error('SESSION_RESUME_UNAVAILABLE');
  if (!appLaunch) return path;
  if (!currentProfile || typeof currentProfile !== 'object') throw Error('SESSION_RESUME_UNAVAILABLE');
  const appPath = verifiedAppDashboardPath(session, currentProfile);
  if (!appPath) throw Error('SESSION_RESUME_UNAVAILABLE');
  return appPath;
}
