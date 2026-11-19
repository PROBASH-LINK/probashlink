import 'server-only';
import {businessProject,companyProjectRefs} from './business-project';
import type {IsolatedCompanyId} from './catalog';

function validLocalConnectionOrigin(request:Request,env:NodeJS.ProcessEnv){
 const configured=env.APP_ORIGIN;
 if(env.NODE_ENV!=='development'||env.APP_ENV!=='isolated'||env.VERCEL_ENV||
    env.COMPANY_CONNECTION_PREVIEW!=='true'||!configured||!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(configured))return false;
 const url=new URL(request.url);
 // Next development normalizes its internal 127.0.0.1 URL to localhost. The wire Host must still be exact.
 return url.protocol==='http:'&&(url.hostname==='localhost'||url.hostname==='127.0.0.1')&&
  !url.username&&!url.password&&'127.0.0.1:'+url.port===configured.slice(7)&&
  request.headers.get('host')===configured.slice(7)&&
  (!request.headers.has('origin')||request.headers.get('origin')===configured);
}

export function localCompanyConnectionPreview(request:Request,env:NodeJS.ProcessEnv=process.env){
 return validLocalConnectionOrigin(request,env)&&request.headers.get('sec-fetch-site')!=='cross-site';
}

export function publicConnectionLanding(request:Request,env:NodeJS.ProcessEnv=process.env){
 return validLocalConnectionOrigin(request,env)&&request.method==='GET'&&
  request.headers.get('sec-fetch-site')==='cross-site'&&request.headers.get('sec-fetch-mode')==='navigate'&&
  request.headers.get('sec-fetch-dest')==='document'&&!request.headers.has('origin');
}

type TransportResult = {
 company: IsolatedCompanyId;
 project: string;
 state: 'anonymous-denied' | 'unexpected-access' | 'unconfirmed' | 'unavailable';
 status: number | null;
 reason?: 'key-rejected' | 'different-permission-denial' | 'jwt-rejected' | 'jwt-required-or-rejected' | 'gateway-key-response' | 'different-gateway-response';
};

export async function anonymousCompanyTransport(company:IsolatedCompanyId,env:NodeJS.ProcessEnv=process.env,transport:typeof fetch=fetch):Promise<TransportResult>{
 const result={company,project:companyProjectRefs[company]};
 try{
  const config=businessProject(company,false,env);
  const response=await transport(config.url+'/rest/v1/rpc/company_business_binding',{
   method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify({p_company:company}),
   cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)
  });
  if(response.status===401||response.status===403){
   const data=await response.json();
   if(data?.code==='42501'&&data.message==='permission denied for function company_business_binding'){
    return {...result,state:'anonymous-denied',status:response.status};
   }
   const message=typeof data?.message==='string'?data.message.toLowerCase():'';
   const reason=message.includes('invalid api key')||message.includes('invalid key')?'key-rejected':
    data?.code==='42501'?'different-permission-denial':data?.code==='PGRST301'?'jwt-rejected':
    message.includes('jwt')?'jwt-required-or-rejected':message.includes('api key')?'gateway-key-response':'different-gateway-response';
   return {...result,state:'unconfirmed',status:response.status,reason};
  }
  return {...result,state:response.ok?'unexpected-access':'unconfirmed',status:response.status};
 }catch{return {...result,state:'unavailable',status:null};}
}
