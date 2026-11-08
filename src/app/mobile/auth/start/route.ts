import {cookies} from 'next/headers';
import {createServerSupabase} from '@/utils/supabase/server';
import {authConfiguration} from '@/lib/security/auth-config';
import {googleSignInAvailable} from '@/lib/security/google-provider';
import {AccessError} from '@/lib/security/access';
import {digest,proofPattern,secret,mobileCallbackFor} from '@/lib/mobile/policy';
import {mobileAdmin,mobileEncryptionKey,mobileFailure,mobileHeaders,requireMobileLive} from '@/lib/mobile/server';
export async function GET(request:Request){
 try{
  requireMobileLive(request);mobileEncryptionKey();
  if(process.env.MOBILE_GOOGLE_ENABLED!=='true'||!await googleSignInAvailable(await authConfiguration()))throw new AccessError(503,'MOBILE_GOOGLE_PENDING');
  const query=new URL(request.url).searchParams,challenge=query.get('challenge')||'',platform=query.get('platform');
  if(!proofPattern.test(challenge)||!['android','ios'].includes(platform||''))throw new AccessError(400,'INVALID_AUTH_REQUEST');
  const browserSecret=secret();
  // IP never stored raw; begin rate limits the hashed bucket at the database.
  const rate=digest((request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-forwarded-for')||'unknown').split(',')[0]+process.env.MOBILE_HANDOFF_KEY);
  const {error}=await mobileAdmin().rpc('app_mobile_auth_begin',{p_browser_hash:digest(browserSecret),p_challenge:challenge,p_platform:platform,p_rate_hash:rate});
  if(error)throw new AccessError(error.code==='54000'?429:503,'MOBILE_AUTH_START_FAILED');
  (await cookies()).set('__Host-probashlink-oauth',browserSecret,{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:300});
  const client=await createServerSupabase();
  const {data,error:oauthError}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:mobileCallbackFor(request.url),skipBrowserRedirect:true,queryParams:{prompt:'select_account'}}});
  if(oauthError||!data.url)throw new AccessError(503,'MOBILE_AUTH_START_FAILED');
  // Provider URL comes from our configured Supabase Auth instance, never from a request redirect parameter.
  const url=new URL(data.url),auth=new URL((await authConfiguration()).url);
  if(url.origin!==auth.origin||url.pathname!=='/auth/v1/authorize'||url.searchParams.get('provider')!=='google')throw Error('INVALID_PROVIDER_URL');
  return new Response(null,{status:303,headers:{...mobileHeaders,Location:url.toString()}});
 }catch(error){return mobileFailure(error);}
}
