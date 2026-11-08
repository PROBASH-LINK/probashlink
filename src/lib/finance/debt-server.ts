import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {AccessError,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotEmail,ownerPilotOrigin} from '@/lib/security/owner-pilot';
export async function debtContext(request:Request){
 const actor=await requirePermission('portal.management',request);
 const config=await authConfiguration();
 if(config.url!==ownerPilotOrigin||actor.user.email?.toLowerCase()!==ownerPilotEmail||!actor.user.email_confirmed_at)throw new AccessError(403,'OWNER_REQUIRED');
 const {data:m,error}=await actor.supabase.from('app_memberships').select('legacy_table,legacy_id').eq('user_id',actor.user.id).eq('organization_id',actor.organizationId).maybeSingle();
 if(error||m?.legacy_table!=='staff_list'||String(m.legacy_id)!=='7')throw new AccessError(403,'OWNER_REQUIRED');
 const {data:{session}}=await actor.supabase.auth.getSession();
 if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 const allowed=new Set(['/rest/v1/debt_repayments','/rest/v1/rpc/app_debt_summary','/rest/v1/rpc/app_record_debt_saving']);
 return createClient(config.url,config.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{headers:{Authorization:`Bearer ${session.access_token}`},fetch:(input,init)=>{
  const url=new URL(input instanceof Request?input.url:String(input));
  if(url.origin!==ownerPilotOrigin||!allowed.has(url.pathname)||!['GET','POST'].includes(init?.method||'GET'))throw new AccessError(403,'DEBT_OPERATION_DENIED');
  return fetch(input,{...init,cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)});
 }}});
}
