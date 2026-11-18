import {companyLabels,isIsolatedCompanyId} from '@/lib/companies/catalog';
import {masterConnectionCheck} from '@/lib/companies/master-connection-check';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readBody} from '@/lib/security/http';

type Context={params:Promise<{company:string}>};
export const dynamic='force-dynamic';
export async function GET(request:Request,ctx:Context){try{
 const {company}=await ctx.params;if(!isIsolatedCompanyId(company))throw new AccessError(404,'NOT_FOUND');
 const state=await masterConnectionCheck(request,company);
 if(new URL(request.url).searchParams.get('format')==='json')return Response.json(state,{headers:privateHeaders});
 const button=state.journalId===null?`<form method="post"><input type="hidden" name="run" value="${state.run}"><button>Record synthetic Master activity</button></form>`:'<p>Recorded activity ID: '+state.journalId+'</p>';
 return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Master connection check</title><h1>${companyLabels[company]}</h1><p>Project: ${state.project}</p><p>Work categories: ${state.categories}</p><p>Test run: ${state.run}</p>${button}<p><a href="?format=json">Read back from destination</a></p></html>`,{headers:{...privateHeaders,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}catch(error){return accessFailure(error);}}
export async function POST(request:Request,ctx:Context){try{
 const {company}=await ctx.params;
 if(!isIsolatedCompanyId(company)||request.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded')throw new AccessError(400,'INVALID_CONNECTION_TEST');
 const body=new URLSearchParams(new TextDecoder().decode(await readBody(request,128)));
 const run=body.get('run');
 if([...body].length!==1||!run||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(run))throw new AccessError(400,'INVALID_CONNECTION_TEST');
 await masterConnectionCheck(request,company,run);
 return new Response(null,{status:303,headers:{...privateHeaders,Location:'/api/preview/company-connection/'+company+'/master'}});
}catch(error){return accessFailure(error);}}
