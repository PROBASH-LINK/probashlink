import {previewRuntime,previewRequestAllowed,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isPrivatePath } from '@/lib/security/policy';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerAuthFetch } from '@/lib/security/owner-pilot';
import {workspaceNavigation,customerUnavailableHtml} from '@/lib/security/workspace-routing';
import {disconnectedMetaRoute,retiredCommunicationPage} from '@/lib/lead-routing/disconnected-meta-routes';
import {aymanHostRouting} from '@/lib/companies/ayman-host-routing';

export async function proxy(request: NextRequest) {
  if (disconnectedMetaRoute(request.nextUrl.pathname, request.nextUrl.searchParams)) {
    return NextResponse.json({error:'META_CHANNEL_DISCONNECTED'}, {
      status:410,headers:{'Cache-Control':'no-store'},
    });
  }
  if (retiredCommunicationPage(request.nextUrl.pathname, request.nextUrl.searchParams)) {
    const destination = new URL(request.url);
    const agency = destination.pathname.match(/^\/management\/(companies|agencies)\/([^/]+)\/?$/);
    destination.pathname = agency ? agency[0] : destination.pathname.startsWith('/admin') ? '/admin' : '/management/dashboard';
    destination.search = '';
    return NextResponse.redirect(destination,{status:307,headers:{'Cache-Control':'private, no-store'}});
  }
  // Fail closed before auth/config loading; client headers cannot enable preview writes.
  if (!await previewRequestAllowed(request, previewRuntime(process.env))) return previewBlockedResponse();
  // Site-wide retention rule, including forged requests from stale browser code.
  if (request.method.toUpperCase() === 'DELETE') {
    return NextResponse.json({ error: 'DATA_DELETION_DISABLED', message: 'এই ওয়েবসাইটে তথ্য মুছে ফেলা বন্ধ।' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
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
  let response=NextResponse.next({request});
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
        response = NextResponse.next({request});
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
