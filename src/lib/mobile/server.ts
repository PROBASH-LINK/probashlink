import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {createServerSupabase} from '@/utils/supabase/server';
import {AccessError} from '@/lib/security/access';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {sameOrigin} from '@/lib/security/policy';
import {key,mobileRequestOrigin} from './policy';
export const mobileHeaders={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};
export function requireMobileLive(request:Request,cron=false){
 if(previewRuntime(process.env))throw new AccessError(403,'PREVIEW_READ_ONLY');
 if(process.env.MOBILE_APPS_ENABLED!=='true')throw new AccessError(503,'MOBILE_SETUP_PENDING');
 const origin=new URL(request.url).origin;
 const deployment=process.env.VERCEL_URL;
 if(!mobileRequestOrigin(request.url)&&!(cron&&deployment&&origin===`https://${deployment}`))throw new AccessError(403,'INVALID_ORIGIN');
}
export function requireMobileOrigin(request:Request){
 const origin=mobileRequestOrigin(request.url);
 if(!origin||!sameOrigin(request,origin))throw new AccessError(403,'INVALID_ORIGIN');
}
export function mobileAdmin(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,secret=process.env.MOBILE_SUPABASE_SERVICE_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!secret)throw new AccessError(503,'MOBILE_SETUP_PENDING');
 return createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',signal:AbortSignal.timeout(8000)})}});
}
export function mobileEncryptionKey(){return key(process.env.MOBILE_HANDOFF_KEY);}
export async function mobileActor(){
 const client=await createServerSupabase();
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const {data:context,error:accessError}=await client.rpc('app_mobile_access_context');
 if(accessError||!Array.isArray(context?.companies)||!context.companies.length)throw new AccessError(accessError?.code==='42501'?403:503,'MOBILE_ACCESS_DENIED');
 return {client,user,context};
}
export function verifiedGoogle(user:{email?:string;email_confirmed_at?:string;identities?:{provider:string;identity_data?:Record<string,unknown>}[]}){
 const email=user.email?.trim().toLowerCase();
 return Boolean(user.email_confirmed_at&&email&&user.identities?.some(identity=>identity.provider==='google'&&identity.identity_data?.email_verified===true&&typeof identity.identity_data.email==='string'&&identity.identity_data.email.trim().toLowerCase()===email));
}
export function mobileFailure(error:unknown){
 const known=error instanceof AccessError;
 return Response.json({error:known?error.code:'MOBILE_UNAVAILABLE'},{status:known?error.status:503,headers:mobileHeaders});
}
