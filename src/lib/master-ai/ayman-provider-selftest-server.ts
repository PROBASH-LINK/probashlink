import 'server-only';
import {AccessError} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {requestCompany} from '@/lib/companies/request-company';
import {thawabetAiContext} from './thawabet-server';
import {aymanProviderSelftest,aymanWhatsappConnect} from './ayman-provider-selftest-contract';
const project='https://qxuxaymcsrjpzjserwzd.supabase.co';
async function providerContext<T>(request:Request,operation:'inspect'|'connect-whatsapp',decode:(value:unknown)=>T){
 if(requestCompany(request)!=='ayman')throw new AccessError(404,'COMPANY_NOT_FOUND');
 // Existing verified Master and own-company report membership gate runs before
 // reading the server credential or contacting any provider/worker.
 await thawabetAiContext(request,'ayman');
 const config=await authConfiguration();
 const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(config.url!==project||!service||service.length<30||service.length>4096||/[\r\n]/.test(service))throw new AccessError(503,'PROVIDER_SELFTEST_UNAVAILABLE');
 return async():Promise<T>=>{
  try{
   const response=await fetch(project+'/functions/v1/ayman-ai/provider-selftest',{
    method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json'},
    body:JSON.stringify({operation}),cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(95000),
   });
   if(!response.ok||!response.body)throw Error();
   const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
   try{while(true){const value=await reader.read();if(value.done)break;size+=value.value.byteLength;if(size>8192){void reader.cancel().catch(()=>{});throw Error();}chunks.push(value.value);}}
   finally{reader.releaseLock();}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   return decode(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
  }catch{throw new AccessError(503,'PROVIDER_SELFTEST_UNAVAILABLE');}
 };
}
export function aymanProviderSelftestContext(request:Request){return providerContext(request,'inspect',aymanProviderSelftest);}
export function aymanWhatsappConnectContext(request:Request){return providerContext(request,'connect-whatsapp',aymanWhatsappConnect);}
