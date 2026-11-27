import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/utils/supabase/server';
import { accessFailure, AccessError, authenticationFailureStatus } from '@/lib/security/access';
import { authConfiguration, configuredIdentityAllowed } from '@/lib/security/auth-config';
import {hasPendingAgencyInvitation,isMarketingAssignment,isStaffAssignment,readAccessChoices} from '@/lib/access-control/server';
import {verifiedMasterAccess} from '@/lib/security/master-access';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import { sessionCookieMaxAge } from '@/lib/security/session-persistence';
import {employeeOnboardingStatus,OnboardingReadError} from '@/lib/security/onboarding';

export async function GET(request:Request){
 try{
  const client=await createServerSupabase();
  const {data:{user},error}=await client.auth.getUser();
  if(error || !user){const status=authenticationFailureStatus(error);throw new AccessError(status,status===503?'AUTH_UNAVAILABLE':'SIGN_IN_REQUIRED');}
  if(!await configuredIdentityAllowed(user))throw new AccessError(403,'PREVIEW_OWNER_REQUIRED');
  const {data:claims,error:claimError}=await client.auth.getClaims();
  if(claimError){const status=authenticationFailureStatus(claimError);throw new AccessError(status,status===503?'AUTH_UNAVAILABLE':'INVALID_SESSION');}
  if(!['aal1','aal2'].includes(String(claims?.claims.aal)))throw new AccessError(401,'INVALID_SESSION');
  if(await employeeOnboardingStatus(client)==='pending')return NextResponse.json({setupRequired:true},{headers:{'Cache-Control':'private, no-store'}});
  let platformMaster = false;
  let centralDashboard = false;
  let agencyDashboard = false;
  let staffDashboard = false;
  let marketingDashboard = false;
  let chooseAccess = false;
  let foundationInstalled = true;
  try {
    const choices = await readAccessChoices(client, user.id);
    platformMaster = choices.some(choice => choice.role === 'master_admin' && choice.platformMaster);
    centralDashboard = choices.some(choice => choice.role === 'central_admin');
    agencyDashboard = choices.some(choice => choice.role === 'agency_admin' && choice.agencyId !== null);
    staffDashboard = choices.some(isStaffAssignment);
    marketingDashboard = choices.some(isMarketingAssignment);
    // Multiple agencies in one dashboard use its own picker.
    const dashboardTypes = new Set(choices.filter(choice => choice.role !== 'marketing_staff' || isMarketingAssignment(choice)).map(choice => isStaffAssignment(choice) ? 'staff' : choice.role));
    chooseAccess = dashboardTypes.size > 1;
  } catch (issue) {
    // Existing agency logins retain their own verified routes before the access migration is installed.
    if (!(issue instanceof AccessError) || issue.code !== 'ACCESS_FOUNDATION_NOT_INSTALLED') throw issue;
    foundationInstalled = false;
  }
  if (platformMaster || centralDashboard || agencyDashboard || staffDashboard || marketingDashboard) {
    const dashboard = platformMaster ? {masterDashboard:true, platformMaster:true,
        founderDashboard:new URL(request.url).searchParams.get('workspace')==='grand-master' && isConfiguredGrandMaster(user.id)}
      : centralDashboard ? {centralDashboard:true, chooseAccess}
      : agencyDashboard ? {agencyDashboard:true, chooseAccess}
      : staffDashboard ? {staffDashboard:true, chooseAccess} : {marketingDashboard:true, chooseAccess};
    const response = NextResponse.json({portal:'management', ...dashboard}, {headers:{'Cache-Control':'private, no-store'}});
    // Preserve an independent home for legacy modules. Delegated access never uses this cookie as an assignment.
    const {data: homes} = await client.from('app_memberships').select('organization_id').eq('user_id',user.id)
      .eq('active',true).eq('portal','management').limit(2);
    const {organizationCookie} = await authConfiguration();
    if (homes?.length === 1) {
      response.cookies.set(organizationCookie, homes[0].organization_id, {httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:sessionCookieMaxAge});
    } else response.cookies.delete(organizationCookie);
    return response;
  }
  const {data,error:mappingError}=await client.from('app_memberships').select('organization_id,portal,permissions,legacy_table,legacy_id,verified_at').eq('user_id',user.id).eq('active',true);
  if(mappingError)throw new AccessError(503,'ACCESS_MAPPING_NOT_READY');
  if(data?.length===0){
    const {data:company,error:companyError}=await client.rpc('app_my_isolated_company_access');
    if (!isIsolatedCompanyId(company?.company) && (!companyError || companyError.code==='42501') && foundationInstalled &&
        await hasPendingAgencyInvitation(client)) {
      return NextResponse.json({portal:'management',agencyInvitation:true},{headers:{'Cache-Control':'private, no-store'}});
    }
    if(centralCommunicationEnabled() && !isIsolatedCompanyId(company?.company) &&
       (!companyError || companyError.code==='42501')) {
      const {myMarketplaceAgencies}=await import('@/lib/companies/marketplace-membership');
      if((await myMarketplaceAgencies(client)).length>0)
        return NextResponse.json({portal:'management',marketplace:true},{headers:{'Cache-Control':'private, no-store'}});
    }
    if(companyError)throw new AccessError(companyError.code==='42501'?403:503,companyError.code==='42501'?'ACCESS_MAPPING_REQUIRED':'ACCESS_MAPPING_NOT_READY');
    if(!isIsolatedCompanyId(company?.company))throw new AccessError(403,'ACCESS_MAPPING_REQUIRED');
    return NextResponse.json({portal:'management',company:company.company,companyRole:company.role,masterDashboard:false},{headers:{'Cache-Control':'private, no-store'}});
  }
  if(data?.length!==1)throw new AccessError(403,data?.length?'ORGANIZATION_SELECTION_REQUIRED':'ACCESS_MAPPING_REQUIRED');
  const membership=data[0];
  const {data:organization,error:organizationError}=await client.from('app_organizations').select('id').eq('id',membership.organization_id).eq('active',true).maybeSingle();
  if(organizationError)throw new AccessError(503,'ACCESS_MAPPING_NOT_READY');
  if(!organization || !membership.permissions.includes(`portal.${membership.portal}`))throw new AccessError(403,'ACCESS_DENIED');
  const masterDashboard=!foundationInstalled&&membership.portal==='management'&&await verifiedMasterAccess(client,user.id,membership.organization_id,membership);
  const response=NextResponse.json({portal:membership.portal,organizationId:membership.organization_id,masterDashboard},{headers:{'Cache-Control':'private, no-store'}});
  const {organizationCookie}=await authConfiguration();
  response.cookies.set(organizationCookie,membership.organization_id,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:sessionCookieMaxAge});
  return response;
 }catch(error){return accessFailure(error instanceof OnboardingReadError?new AccessError(error.status,error.message):error);}
}
