import {cookies} from 'next/headers';
import {createServerSupabase} from '@/utils/supabase/server';
import {oauthCallbackCode} from '@/lib/security/google-login';
import {digest,proofPattern,returnUrl,seal,secret} from '@/lib/mobile/policy';
import {mobileActor,mobileAdmin,mobileEncryptionKey,mobileFailure,mobileHeaders,requireMobileLive,verifiedGoogle} from '@/lib/mobile/server';
import {AccessError} from '@/lib/security/access';
export async function GET(request:Request){
 try{
  requireMobileLive(request);
  const jar=await cookies(),browserSecret=jar.get('__Host-probashlink-oauth')?.value||'',code=oauthCallbackCode(request.url);
  jar.set('__Host-probashlink-oauth','',{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:0});
  if(!proofPattern.test(browserSecret)||!code)throw new AccessError(400,'MOBILE_AUTH_EXPIRED');
  const client=await createServerSupabase();
  const {error}=await client.auth.exchangeCodeForSession(code);
  if(error)throw new AccessError(401,'MOBILE_AUTH_FAILED');
  try{
   const {user}=await mobileActor();
   if(!verifiedGoogle(user))throw new AccessError(403,'GOOGLE_ACCOUNT_NOT_REGISTERED');
   const {data:{session},error:sessionError}=await client.auth.getSession();
   if(sessionError||!session)throw new AccessError(401,'MOBILE_AUTH_FAILED');
   const ticket=secret();
   const {data,error:handoffError}=await mobileAdmin().rpc('app_mobile_auth_complete',{p_browser_hash:digest(browserSecret),p_ticket_hash:digest(ticket),p_user_id:user.id,p_ciphertext:seal({access_token:session.access_token,refresh_token:session.refresh_token},mobileEncryptionKey())});
   if(handoffError||!proofPattern.test(data?.challenge||''))throw new AccessError(401,'MOBILE_AUTH_EXPIRED');
   const url=returnUrl(ticket,data.challenge);
   // Only opaque, one-use, verifier-bound ticket leaves the server; session tokens never enter URLs.
   const html=`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Return to ProbashLink</title><link rel="stylesheet" href="/project-fonts.css"></head><body style="font-family:var(--font-project-sans);background:#f3f7f5;color:#12382d;display:grid;place-items:center;min-height:90vh"><main style="max-width:380px;padding:32px;text-align:center"><h1>Sign-in ready</h1><p>Return to ProbashLink to finish signing in.</p><a style="display:block;padding:16px;background:#087f5b;color:white;border-radius:12px;text-decoration:none" href="${url}">Open ProbashLink</a><p>This secure link expires in one minute.</p></main></body></html>`;
   return new Response(html,{headers:{...mobileHeaders,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
  }catch(failure){await client.auth.signOut({scope:'local'});throw failure;}
 }catch(error){return mobileFailure(error);}
}
