import 'server-only';
import { cookies } from 'next/headers';
import { createServerSupabase } from '@/utils/supabase/server';
import { isUuid, permits, type Membership } from './policy';
import { authConfiguration, configuredIdentityAllowed } from './auth-config';
import {workspaceSameOrigin} from './workspace-origin';
import {employeeOnboardingStatus,OnboardingReadError} from './onboarding';

export class AccessError extends Error {
  constructor(public readonly status: number, public readonly code: string) {super(code);}
}

/** An unavailable Auth service is not evidence that a session was revoked. */
export function authenticationFailureStatus(error: unknown): 401 | 503 {
  const value = error as { name?: string; status?: number } | null;
  return value && (value.name === 'AuthRetryableFetchError' || value.name === 'TypeError' ||
    value.name === 'AbortError' || value.name === 'TimeoutError' || value.status === 0 ||
    value.status === 408 || value.status === 429 || (value.status ?? 0) >= 500) ? 503 : 401;
}

export async function requirePermission(permission: string, request?: Request) {
  if (request && !['GET','HEAD','OPTIONS'].includes(request.method) && process.env.NODE_ENV==='production' && !process.env.APP_ORIGIN) throw new AccessError(503,'APP_ORIGIN_NOT_CONFIGURED');
  if (request) {
    let allowedOrigin: boolean;
    try { allowedOrigin = workspaceSameOrigin(request, process.env.APP_ORIGIN); }
    catch { throw new AccessError(503, 'APP_ORIGIN_NOT_CONFIGURED'); }
    if (!allowedOrigin) throw new AccessError(403, 'INVALID_ORIGIN');
  }
  const supabase=await createServerSupabase();
  const {data:{user},error}=await supabase.auth.getUser();
  if(error || !user) {const status=authenticationFailureStatus(error);throw new AccessError(status,status===503?'AUTH_UNAVAILABLE':'SIGN_IN_REQUIRED');}
  if(!await configuredIdentityAllowed(user)) throw new AccessError(403,'PREVIEW_OWNER_REQUIRED');
  const {data:claims,error:claimsError}=await supabase.auth.getClaims();
  if(claimsError || !claims) {const status=authenticationFailureStatus(claimsError);throw new AccessError(status,status===503?'AUTH_UNAVAILABLE':'INVALID_SESSION');}
  try{if(await employeeOnboardingStatus(supabase)==='pending')throw new AccessError(403,'ACCOUNT_SETUP_REQUIRED');}catch(error){if(error instanceof OnboardingReadError)throw new AccessError(error.status,error.message);throw error;}
  const {organizationCookie}=await authConfiguration();
  const organizationId=request?.headers.get('x-organization-id') || (await cookies()).get(organizationCookie)?.value;
  if(!isUuid(organizationId)) throw new AccessError(403,'ORGANIZATION_REQUIRED');
  // Both reads depend only on the verified identity and selected organization.
  // Await both before authorizing; no permission result is cached across requests.
  const [membershipResult,organizationResult]=await Promise.all([
    supabase.from('app_memberships').select('user_id,organization_id,active,permissions,portal').eq('user_id',user.id).eq('organization_id',organizationId).maybeSingle(),
    supabase.from('app_organizations').select('id,active').eq('id',organizationId).eq('active',true).maybeSingle(),
  ]);
  const {data:membership,error:membershipError}=membershipResult;
  if(membershipError) throw new AccessError(503,'ACCESS_MAPPING_NOT_READY');
  if(!permits(membership as Membership | null,user.id,organizationId,permission,claims.claims.aal)) throw new AccessError(403,'ACCESS_DENIED');
  const {data:organization,error:organizationError}=organizationResult;
  if(organizationError) throw new AccessError(503,'ACCESS_MAPPING_NOT_READY');
  if(!organization) throw new AccessError(403,'ORGANIZATION_INACTIVE');
  return {supabase,user,organizationId,membership:membership as Membership};
}

export async function requireRecord(permission: string, table: string, id: string, request: Request) {
  const context=await requirePermission(permission,request);
  const {data,error}=await context.supabase.rpc('app_can_access_record',{p_table:table,p_record_id:id,p_permission:permission,p_organization_id:context.organizationId});
  if(error || data!==true) throw new AccessError(403,'RESOURCE_ACCESS_DENIED');
  return context;
}

export function accessFailure(error: unknown) {
  const known=error instanceof AccessError;
  return Response.json({success:false,error:known?error.code:'SERVICE_UNAVAILABLE'},{status:known?error.status:503,headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
}
