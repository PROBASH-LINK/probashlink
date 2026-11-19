import {companyLabels} from '@/lib/companies/catalog';
import {companyProjectRefs} from '@/lib/companies/business-project';
import {anonymousCompanyTransport,localCompanyConnectionPreview,publicConnectionLanding} from '@/lib/companies/connection-transport';
import {privateHeaders} from '@/lib/security/http';
import type {IsolatedCompanyId} from '@/lib/companies/catalog';

export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(!localCompanyConnectionPreview(request)){
  // A browser may initially navigate from another site. This inert page performs no project or identity lookup.
  if(publicConnectionLanding(request))return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><title>Connection preview</title><h1>Local company connection preview</h1><p><a href="/api/preview/company-connection?view=destinations">Check all four company destinations</a></p></html>',{headers:{...privateHeaders,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
  return new Response(null,{status:404,headers:privateHeaders});
 }
 const companies=Object.keys(companyProjectRefs) as IsolatedCompanyId[];
 const checks=await Promise.all(companies.map(company=>anonymousCompanyTransport(company)));
 const states={'anonymous-denied':'Anonymous RPC access denied','unexpected-access':'Unexpected anonymous access',unconfirmed:'Denial unconfirmed',unavailable:'Configuration or transport unavailable'};
 const rows=checks.map(({company,project,state,status,reason})=>
  `<tr><th><a href="/api/preview/company-connection/${company}">${companyLabels[company]}</a></th><td>${project}</td><td>${states[state as keyof typeof states]}${reason?' ('+reason+')':''}</td><td>${status??'—'}</td><td><a href="/api/preview/company-connection/${company}/master">Master read and activity check</a></td></tr>`).join('');
 return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Company connection preview</title><style>body{font:16px/1.5 system-ui;margin:2rem;color:#172f2c}main{overflow:auto}table{border-collapse:collapse}td,th{padding:.6rem;text-align:left;border-bottom:1px solid #c4ccca}a{color:#006653}</style><main><h1>Company connection preview</h1><p>Unauthenticated requests to each destination’s restricted company binding function.</p><table><thead><tr><th>Company</th><th>Project ref</th><th>Result</th><th>HTTP</th><th>Authenticated check</th></tr></thead><tbody>${rows}</tbody></table></main></html>`,{headers:{...privateHeaders,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",'X-Robots-Tag':'noindex, nofollow'}});
}
