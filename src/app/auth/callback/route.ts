import {createServerSupabase} from '@/utils/supabase/server';
import {authConfiguration} from '@/lib/security/auth-config';
import {googleSignInAvailable} from '@/lib/security/google-provider';
import {oauthCallbackCode} from '@/lib/security/google-login';

export async function GET(request: Request) {
  // Fixed relative destination: neither query parameters nor forwarded hosts control navigation.
  const finish = (error?: string) => new Response(null, {status: 303, headers: {
    Location: error ? `/login?error=${error}` : '/login',
    'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
  }});
  const code = oauthCallbackCode(request.url);
  if (!code) return finish('GOOGLE_FAILED');
  try {
    if (!await googleSignInAvailable(await authConfiguration())) return finish('GOOGLE_UNAVAILABLE');
    const client = await createServerSupabase();
    // Supabase SSR uses the browser's PKCE verifier cookie. A missing or mismatched verifier fails.
    const {error} = await client.auth.exchangeCodeForSession(code);
    if (error) return finish('GOOGLE_FAILED');
    // Google must verify the same email as the existing Auth account. Never
    // match legacy employees by name or grant membership from profile metadata.
    const {data:{user},error:userError}=await client.auth.getUser();
    const email=user?.email?.trim().toLowerCase();
    const sameGoogleEmail=Boolean(user?.email_confirmed_at && email && user.identities?.some(identity=>
      identity.provider==='google' && identity.identity_data?.email_verified===true &&
      typeof identity.identity_data.email==='string' && identity.identity_data.email.trim().toLowerCase()===email));
    const deny=async(error:string)=>{await client.auth.signOut({scope:'local'});return finish(error);};
    if(userError||!user||!sameGoogleEmail)return deny('GOOGLE_ACCOUNT_NOT_REGISTERED');
    const {data:memberships,error:membershipError}=await client.from('app_memberships')
      .select('organization_id,portal,permissions,verified_at').eq('user_id',user.id).eq('active',true);
    if(membershipError)return deny('ACCESS_MAPPING_NOT_READY');
    let registered=false;
    for(const member of memberships??[]){
      if(!member.verified_at||!['management','ksa','agent','remote'].includes(member.portal)||
        !Array.isArray(member.permissions)||!member.permissions.includes(`portal.${member.portal}`))continue;
      const {data:organization,error:organizationError}=await client.from('app_organizations')
        .select('id').eq('id',member.organization_id).eq('active',true).maybeSingle();
      if(organizationError)return deny('ACCESS_MAPPING_NOT_READY');
      if(organization){registered=true;break;}
    }
    if(!registered){
      const {data:company,error:companyError}=await client.rpc('app_my_thawabet_access');
      if(companyError&&companyError.code!=='42501')return deny('ACCESS_MAPPING_NOT_READY');
      registered=!companyError&&company?.company==='thawabet'&&['owner','admin','hr','staff'].includes(company.role);
    }
    if(!registered){
      // A Mahmuda-only employee has no legacy AL ISLAH organization membership.
      // This RPC proves the existing private membership; it never creates access.
      const {data:company,error:companyError}=await client.rpc('app_my_mahmuda_access');
      if(companyError&&companyError.code!=='42501')return deny('ACCESS_MAPPING_NOT_READY');
      registered=!companyError&&company?.company==='mahmuda'&&['owner','admin','hr','staff'].includes(company.role);
    }
    if(!registered){
      const {data:company,error:companyError}=await client.rpc('app_my_ayman_access');
      if(companyError&&companyError.code!=='42501')return deny('ACCESS_MAPPING_NOT_READY');
      registered=!companyError&&company?.company==='ayman'&&['owner','admin','hr','staff'].includes(company.role);
    }
    if(!registered)return deny('GOOGLE_ACCOUNT_NOT_REGISTERED');
    // The login page resumes only through /api/auth/session and the verified profile check.
    // This route never creates memberships, grants a role or trusts Google profile metadata.
    return finish();
  } catch { return finish('GOOGLE_FAILED'); }
}
