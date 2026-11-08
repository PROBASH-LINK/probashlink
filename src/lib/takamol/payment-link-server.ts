import {takamolStorageOrigin} from '@/lib/takamol/runtime-target';
import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {AccessError} from '@/lib/security/access';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
export const tokenValid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function paymentLinkService(request:Request){
 const url=takamolStorageOrigin();
 if(process.env.TAKAMOL_PAYMENT_LINK_ENABLED!=='true'||process.env.NEXT_PUBLIC_SUPABASE_URL!==url||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 if(!workspaceSameOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');
 return createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)})}});
}
export function linkFailure(error:{code?:string}):never{throw new AccessError(error.code==='PT404'?404:error.code==='PT409'?409:error.code==='P0429'?429:error.code==='42501'?403:error.code==='22023'?400:503,'PAYMENT_LINK_UNAVAILABLE');}
export async function boundedUpload(request:Request){
 const max=10*1024*1024+65536;if(!request.body||!request.headers.get('content-type')?.startsWith('multipart/form-data;'))throw new AccessError(400,'INVALID_UPLOAD');
 const reader=request.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new AccessError(413,'FILE_TOO_LARGE');}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
 try{return await new Response(bytes,{headers:{'Content-Type':request.headers.get('content-type')!}}).formData();}catch{throw new AccessError(400,'INVALID_UPLOAD');}
}
