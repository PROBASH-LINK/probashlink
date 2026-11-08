import {createServerSupabase} from '@/utils/supabase/server';
import {AccessError} from '@/lib/security/access';
import {digest,proofPattern,unseal,verifierPattern} from '@/lib/mobile/policy';
import {mobileActor,mobileAdmin,mobileEncryptionKey,mobileFailure,mobileHeaders,requireMobileLive,verifiedGoogle} from '@/lib/mobile/server';
export async function POST(request:Request){
 try{
  requireMobileLive(request);
  if(Number(request.headers.get('content-length'))>1024)throw new AccessError(400,'INVALID_AUTH_REQUEST');
  const text=await request.text();if(text.length>1024)throw new AccessError(400,'INVALID_AUTH_REQUEST');
  const body=new URLSearchParams(text),ticket=body.get('ticket')||'',verifier=body.get('verifier')||'';
  if(!proofPattern.test(ticket)||!verifierPattern.test(verifier))throw new AccessError(400,'INVALID_AUTH_REQUEST');
  // No cookie-based privilege is trusted here; the native verifier is mandatory.
  const {data,error}=await mobileAdmin().rpc('app_mobile_auth_consume',{p_ticket_hash:digest(ticket),p_challenge:digest(verifier)});
  if(error||!data?.ciphertext||!data?.user_id)throw new AccessError(401,'MOBILE_AUTH_EXPIRED');
  const decoded=unseal(data.ciphertext,mobileEncryptionKey()) as {access_token?:unknown;refresh_token?:unknown};
  if(typeof decoded.access_token!=='string'||typeof decoded.refresh_token!=='string')throw Error('INVALID_HANDOFF');
  const client=await createServerSupabase();
  const {error:sessionError}=await client.auth.setSession({access_token:decoded.access_token,refresh_token:decoded.refresh_token});
  try{
   if(sessionError)throw new AccessError(401,'MOBILE_AUTH_FAILED');
   const {user}=await mobileActor();
   if(user.id!==data.user_id||!verifiedGoogle(user))throw new AccessError(403,'GOOGLE_ACCOUNT_NOT_REGISTERED');
   return new Response(null,{status:303,headers:{...mobileHeaders,Location:'/login?app=probashlink'}});
  }catch(failure){await client.auth.signOut({scope:'local'});throw failure;}
 }catch(error){return mobileFailure(error);}
}
