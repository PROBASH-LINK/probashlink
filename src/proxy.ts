import {previewRuntime,previewRequestAllowed,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isPrivatePath } from '@/lib/security/policy';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerAuthFetch } from '@/lib/security/owner-pilot';
import {workspaceNavigation,customerUnavailableHtml} from '@/lib/security/workspace-routing';
import {masterOperationsPath,managerOperationsPath,medicalOperationsEnabled,operationsApi} from '@/lib/medical/operations-preview';
import {medicalMarketingApi,medicalMarketingEnabled,medicalMarketingPage} from '@/lib/medical/marketing-preview';
import {aymanHostRouting} from '@/lib/companies/ayman-host-routing';
import {isManagementDashboardPath,managementPathHeader} from '@/lib/security/management-access';

function localPreviewPort(origin: string | undefined): string {
  try {
    const url = new URL(origin ?? '');
    return url.protocol === 'http:' && url.hostname === 'localhost' && /^\d{2,5}$/.test(url.port) ? url.port : '3000';
  } catch { return '3000'; }
}

export async function proxy(request: NextRequest) {
  if (process.env.NODE_ENV === 'development' && process.env.PROBASHLINK_LOCAL_READ_ONLY === 'true') {
    const host = request.headers.get('host');
    // The loopback launcher binds the configured APP_ORIGIN port (3000 by default); an isolated
    // worktree preview runs the same read-only launcher on another local port. No other Host passes.
    const port = localPreviewPort(process.env.APP_ORIGIN);
    if (!host || !['localhost:'+port, '127.0.0.1:'+port, '[::1]:'+port].includes(host)) {
      return new NextResponse(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }
    // These exact opt-in fixture endpoints write only the disposable local Medical stores and, since 27 Nov 2026,
    // the passport wizard's local store (src/lib/passport-reader/local-preview.ts). The read-only relay and business
    // routes keep their gates; each of these routes checks the same gate again before it answers.
    const medicalPath = request.nextUrl.pathname;
    const contentType = request.headers.get('content-type')?.split(';')[0].trim();
    const multipartFixture = ['/api/medical/documents', '/api/passport-reader/local-upload'].includes(medicalPath);
    const medicalFixturePost = process.env.APP_ENV === 'localqa' && process.env.PL_MEDICAL_LOCAL_PREVIEW === '1' &&
      request.method === 'POST' && ['/api/medical/customer', '/api/medical/partner', '/api/medical/assignment', '/api/medical/documents', '/api/medical/finance', medicalMarketingApi, operationsApi,
        '/api/passport-reader/uploads', '/api/passport-reader/local-upload', '/api/passport-reader/extract', '/api/passport-reader/register', '/api/saudi-hub/services'].includes(medicalPath) &&
      request.headers.get('origin') === 'http://' + host &&
      (contentType === 'application/json' || multipartFixture && contentType === 'multipart/form-data') &&
      !request.headers.has('next-action');
    // Direct bKash local simulator (27 Nov 2026): the ledger and the simulated bKash page write only the disposable
    // local SQLite stores (src/lib/bkash/store.ts, simulator.ts); every route re-checks the gate and BKASH_MODE=simulator.
    const bkashFixturePost = medicalFixturePost === false && process.env.APP_ENV === 'localqa' && process.env.PL_MEDICAL_LOCAL_PREVIEW === '1' &&
      process.env.BKASH_MODE === 'simulator' && request.method === 'POST' && request.headers.get('origin') === 'http://' + host && !request.headers.has('next-action') &&
      ((['/api/bkash', '/api/bkash/link', '/api/bkash/start'].includes(medicalPath) && contentType === 'application/json') ||
       (medicalPath === '/api/bkash/simulator' && contentType === 'application/x-www-form-urlencoded'));
    if ((!['GET','HEAD','OPTIONS'].includes(request.method) && !medicalFixturePost && !bkashFixturePost) || request.nextUrl.pathname.startsWith('/api/cron/')) {
      return previewBlockedResponse();
    }
  }
  // Fail closed before auth/config loading; client headers cannot enable preview writes.
  if (!await previewRequestAllowed(request, previewRuntime(process.env))) return previewBlockedResponse();
  // Site-wide retention rule, including forged requests from stale browser code.
  if (request.method.toUpperCase() === 'DELETE') {
    return NextResponse.json({ error: 'DATA_DELETION_DISABLED', message: 'এই ওয়েবসাইটে তথ্য মুছে ফেলা বন্ধ।' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const path = request.nextUrl.pathname;
  // The local marketing preview uses its own purpose-bound fixture session.
  const wireHost=request.headers.get('host')??'';
  const marketingFixture=medicalMarketingEnabled(wireHost) &&
    (path===medicalMarketingApi || path===medicalMarketingPage || path.startsWith(medicalMarketingPage+'/'));
  const operationsFixture=medicalOperationsEnabled(wireHost) &&
    [operationsApi,managerOperationsPath,masterOperationsPath].some(entry=>path===entry||
      (entry!==operationsApi&&path.startsWith(entry+'/')));
  if (marketingFixture || operationsFixture) {
    return NextResponse.next({request,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'}});
  }
  if ((path === '/demo' || path.startsWith('/demo/')) && !['GET', 'HEAD'].includes(request.method)) {
    return new NextResponse(null, { status: 405, headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' } });
  }
  const aymanNavigation=aymanHostRouting(request);
  if(aymanNavigation)return aymanNavigation;
  const navigation=workspaceNavigation(request);
  if(navigation && 'location' in navigation) return NextResponse.redirect(navigation.location,{status:navigation.status,headers:{'Cache-Control':'private, no-store'}});
  if(navigation && 'customerUnavailable' in navigation) return new NextResponse(customerUnavailableHtml,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});
  if (/^\/takamol-(?:pay|account)(?:\/|$)/.test(request.nextUrl.pathname)) {
    const response=NextResponse.next({request});
    response.headers.set('Cache-Control','private, no-store, max-age=0');
    response.headers.set('Referrer-Policy','no-referrer');
    response.headers.set('X-Robots-Tag','noindex, nofollow');
    return response;
  }
  // Public pages do not need a workspace Auth refresh just to evaluate host routing.
  if(!isPrivatePath(request.nextUrl.pathname)) return NextResponse.next({request});
  function nextPrivateResponse(){
    if(!isManagementDashboardPath(path))return NextResponse.next({request});
    const headers=new Headers(request.headers);
    headers.set(managementPathHeader,path);
    return NextResponse.next({request:{headers}});
  }
  let response=nextPrivateResponse();
  const privatePath=isPrivatePath(request.nextUrl.pathname);
  if(privatePath){
    response.headers.set('Cache-Control','private, no-store, max-age=0');
    response.headers.set('X-Robots-Tag','noindex, nofollow');
    response.headers.set('Referrer-Policy','no-referrer');
  }
  let authConfig;
  try { authConfig=await authConfiguration(request.headers.get('host') || ''); } catch { return response; }
  const supabase = createServerClient(authConfig.url, authConfig.key, {
    cookieOptions:authConfig.cookieName?{name:authConfig.cookieName,sameSite:'lax'}:undefined,
    global:authConfig.preview?{fetch:ownerAuthFetch()}:undefined,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: items => {
        for (const { name, value } of items) {
          request.cookies.set(name, value);
        }
        response = nextPrivateResponse();
        for (const { name, value, options } of items) {
          response.cookies.set(name, value, {
            ...options,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
          });
        }
      },
    },
  });
  // Refresh only. All protected layouts and operations independently authorize.
  await supabase.auth.getClaims();
  if (privatePath) {
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Referrer-Policy', 'no-referrer');
  }
  return response;
}
export const config={matcher:['/((?!_next/static|_next/image|.*\\..*).*)','/api/:path*','/management/:company/:staffSlug/customer-chat',
  // Include dot/file paths only on AYMAN so another public brand cannot bypass the guard.
  {source:'/:path*',has:[{type:'host',value:'flyayman.com'}]},
  {source:'/:path*',has:[{type:'host',value:'www.flyayman.com'}]},
]};
