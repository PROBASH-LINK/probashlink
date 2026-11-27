import {createServerSupabase} from '@/utils/supabase/server';
import {authConfiguration} from '@/lib/security/auth-config';
import {authenticationFailureStatus} from '@/lib/security/access';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import {googleSignInAvailable} from '@/lib/security/google-provider';
import {oauthCallbackCode} from '@/lib/security/google-login';
import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import {cookies} from 'next/headers';
import {hasPendingAgencyInvitation,isMarketingAssignment,isStaffAssignment,readAccessChoices} from '@/lib/access-control/server';
import {AccessError} from '@/lib/security/access';

export async function GET(request: Request) {
  // Fixed relative destination: neither query parameters nor forwarded hosts control navigation.
  const finish = (error?: string) => new Response(null, {status: 303, headers: {
    Location: error ? `/login?error=${error}` : '/login',
    'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
  }});
  const code = oauthCallbackCode(request.url);
  if (!code) return finish('GOOGLE_FAILED');
  let client: Awaited<ReturnType<typeof createServerSupabase>> | undefined;
  let config: Awaited<ReturnType<typeof authConfiguration>> | undefined;
  let exchanged = false;
  const deny = async (error: string) => {
    if (client && config && exchanged) {
      // Revoke only this browser's newly exchanged session. A provider outage
      // must still clear its cookies; unrelated device sessions are untouched.
      try { await client.auth.signOut({scope:'local'}); } catch { /* Clear below. */ }
      const jar = await cookies();
      const name = config.cookieName || `sb-${new URL(config.url).hostname.split('.')[0]}-auth-token`;
      for (const cookie of jar.getAll()) {
        if (cookie.name === config.organizationCookie || cookie.name === name ||
            cookie.name === `${name}-code-verifier` || cookie.name === `${name}-user` ||
            (cookie.name.startsWith(`${name}.`) && /^\d+$/.test(cookie.name.slice(name.length + 1)))) {
          jar.set(cookie.name, '', {path:'/',maxAge:0,secure:process.env.NODE_ENV==='production',sameSite:'lax'});
        }
      }
    }
    return finish(error);
  };
  try {
    config = await authConfiguration();
    if (!await googleSignInAvailable(config)) return finish('GOOGLE_UNAVAILABLE');
    client = await createServerSupabase();
    // Supabase SSR uses the browser's PKCE verifier cookie. A missing or mismatched verifier fails.
    const {error} = await client.auth.exchangeCodeForSession(code);
    if (error) return finish(authenticationFailureStatus(error)===503?'AUTH_UNAVAILABLE':'GOOGLE_FAILED');
    exchanged = true;
    // Google must verify the same email as the existing Auth account. Never
    // match legacy employees by name or grant membership from profile metadata.
    const {data:{user},error:userError}=await client.auth.getUser();
    if(userError)return deny(authenticationFailureStatus(userError)===503?'AUTH_UNAVAILABLE':'GOOGLE_ACCOUNT_NOT_REGISTERED');
    const email=user?.email?.trim().toLowerCase();
    const sameGoogleEmail=Boolean(user?.email_confirmed_at && email && user.identities?.some(identity=>
      identity.provider==='google' && identity.identity_data?.email_verified===true &&
      typeof identity.identity_data.email==='string' && identity.identity_data.email.trim().toLowerCase()===email));
    if(!user||!sameGoogleEmail)return deny('GOOGLE_ACCOUNT_NOT_REGISTERED');
    const membershipRequired = isConfiguredGrandMaster(user.id)?'FOUNDER_MEMBERSHIP_REQUIRED':'GOOGLE_ACCOUNT_NOT_REGISTERED';
    const {data:memberships,error:membershipError}=await client.from('app_memberships')
      .select('organization_id,portal,permissions,verified_at').eq('user_id',user.id).eq('active',true);
    if(membershipError)return deny('ACCESS_MAPPING_NOT_READY');
    if(!Array.isArray(memberships))return deny('ACCESS_MAPPING_NOT_READY');
    // Match /api/auth/session: an ambiguous standard organization cannot be
    // silently selected, and an unapproved standard mapping cannot fall through.
    if(memberships.length>1)return deny('ORGANIZATION_SELECTION_REQUIRED');
    if(memberships.length===1){
      const member=memberships[0];
      if(!member.verified_at||!['management','ksa','agent','remote'].includes(member.portal)||
        !Array.isArray(member.permissions)||!member.permissions.includes(`portal.${member.portal}`))return deny(membershipRequired);
      const {data:organization,error:organizationError}=await client.from('app_organizations')
        .select('id').eq('id',member.organization_id).eq('active',true).maybeSingle();
      if(organizationError)return deny('ACCESS_MAPPING_NOT_READY');
      if(!organization)return deny(membershipRequired);
    }else{
      // An independently verified dashboard grant can exist without a legacy organization or company profile.
      try {
        const choices = await readAccessChoices(client,user.id);
        if (choices.some(choice => isMarketingAssignment(choice) || isStaffAssignment(choice) || choice.role === 'central_admin' || (choice.role === 'agency_admin' && !!choice.agencyId))) return finish();
      } catch (error) {
        if (!(error instanceof AccessError) || (error.status !== 403 && error.code !== 'ACCESS_FOUNDATION_NOT_INSTALLED'))
          return deny('ACCESS_MAPPING_NOT_READY');
      }
      // Use the same existing selector as session resume, including SRP. This
      // self-access RPC proves private membership; it never provisions an account.
      const {data:company,error:companyError}=await client.rpc('app_my_isolated_company_access');
      if (!isIsolatedCompanyId(company?.company) && (!companyError || companyError.code==='42501') && await hasPendingAgencyInvitation(client)) return finish();
      if(centralCommunicationEnabled() && !isIsolatedCompanyId(company?.company) &&
         (!companyError || companyError.code==='42501')) {
        const {myMarketplaceAgencies}=await import('@/lib/companies/marketplace-membership');
        if((await myMarketplaceAgencies(client)).length>0)return finish();
      }
      if(companyError)return deny(companyError.code==='42501'?membershipRequired:'ACCESS_MAPPING_NOT_READY');
      if(!isIsolatedCompanyId(company?.company)||!['owner','admin','hr','staff','operations'].includes(company.role))return deny(membershipRequired);
    }
    // The login page resumes only through /api/auth/session and the verified profile check.
    // This route never creates memberships, grants a role or trusts Google profile metadata.
    return finish();
  } catch { return deny('GOOGLE_FAILED'); }
}
