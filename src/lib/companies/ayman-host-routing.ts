import {agencyFooterArtwork} from '../branding/agency-footer-brand';
import {aymanPublicPaths} from './ayman-public-paths';
import {documentIconLinks,documentIconPaths} from '../branding/document-icons';

const publicPaths = new Set<string>(aymanPublicPaths);
const sharedWorkspacePath = /^\/(?:login$|reset-password$|auth(?:\/|$)|(?:admin|central|agency-admin|staff-dashboard|marketing-dashboard|agency-invitations)(?:\/|$)|management(?:\/|$)|mobile(?:\/|$))/;
const canonicalOrigin = 'https://flyayman.com';
const workspaceOrigin = 'https://probashlink.com';
const notFoundHtml = `<!doctype html><html lang="bn"><head><meta charset="utf-8">${documentIconLinks}<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>পেজ পাওয়া যায়নি · AYMAN TOURS &amp; TRAVELS</title><link rel="stylesheet" href="/ayman-site/assets/fonts.css"><style>body{margin:0;background:#f7f3ea;color:#10263d;font:17px/1.7 "Hind Siliguri","Plus Jakarta Sans",sans-serif;display:grid;min-height:100vh;place-items:center}main{max-width:540px;margin:20px;padding:32px;background:white;border:1px solid #e5d8bc;border-radius:20px}strong{font-size:14px}a{display:inline-block;margin:8px 12px 0 0;color:#10263d;text-underline-offset:4px}.home{padding:10px 18px;background:#c6a15b;border-radius:10px;font-weight:700;text-decoration:none}</style></head><body><main><strong>AYMAN TOURS &amp; TRAVELS</strong><h1>পেজটি পাওয়া যায়নি</h1><p>আয়মান ট্যুরস অ্যান্ড ট্রাভেলসের হোমপেজে ফিরে প্রয়োজনীয় সেবা নির্বাচন করুন।</p><a class="home" href="/">হোমপেজে ফিরুন</a><a href="https://probashlink.com/admin">অফিস লগইন</a></main></body></html>`;

function reject(request:Request,status:404|405,api=false,allow?:string):Response {
 const headers:Record<string,string>={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
 if(allow)headers.Allow=allow;
 if(api)return Response.json({error:status===405?'METHOD_NOT_ALLOWED':'NOT_FOUND'},{status,headers});
 headers['Content-Type']='text/html; charset=utf-8';
 return new Response(request.method==='HEAD'?null:notFoundHtml,{status,headers});
}
function redirect(location:string,status:307|308):Response {
 return new Response(null,{status,headers:{Location:location,'Cache-Control':'private, no-store'}});
}

/** Public-domain presentation boundary only; APIs retain their own tenant/session checks.
 * This runs before beforeFiles rewrites. Other hosts and their access rules are unchanged.
 */
export function aymanHostRouting(request:Request):Response|null {
 const url=new URL(request.url);
 const host=(request.headers.get('host')||url.host).toLowerCase();
 if(host!=='flyayman.com'&&host!=='www.flyayman.com')return null;
 const path=url.pathname,read=['GET','HEAD'].includes(request.method);
 // Match the existing next.config workspace redirects; never introduce a write replay.
 if(sharedWorkspacePath.test(path))return read?redirect(workspaceOrigin+path+url.search,307):reject(request,405,false,'GET, HEAD');
 if(path.startsWith('/api/')){
  if(path==='/api/website-chat')return request.method==='POST'?null:reject(request,405,true,'POST');
  if(path==='/api/ayman-pricing'||/^\/api\/website-chat\/media\/[^/]+$/.test(path))return read?null:reject(request,405,true,'GET, HEAD');
  return reject(request,404,true);
 }
 if(path.startsWith('/ayman-site/'))return read?null:reject(request,405,false,'GET, HEAD');
 if(!read)return reject(request,405,false,'GET, HEAD');
 if(documentIconPaths.has(path)||path===agencyFooterArtwork)return null;
 const normal=path==='/'?'/':path.replace(/\/$/,'');
 const alias=normal==='/ayman'?'/':normal.startsWith('/ayman/')?normal.slice('/ayman'.length):null;
 if(alias!==null)return publicPaths.has(alias)?redirect(canonicalOrigin+alias+url.search,308):reject(request,404);
 if(publicPaths.has(normal)||normal==='/robots.txt'||normal==='/sitemap.xml'){
  if(host==='www.flyayman.com'||normal!==path)return redirect(canonicalOrigin+normal+url.search,308);
  return null;
 }
 return reject(request,404);
}
