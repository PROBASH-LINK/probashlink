import 'server-only';
import { createServerSupabase } from '@/utils/supabase/server';
import { AccessError, authenticationFailureStatus } from '@/lib/security/access';
import { configuredIdentityAllowed } from '@/lib/security/auth-config';
import { isUuid } from '@/lib/security/policy';

import { staffRoles, type StaffRole } from './contract';

const states = ['pending', 'accepted', 'declined', 'fulfilled', 'expired'] as const;
export type Invitation = {
  id: string; agencyId: string; agencyName: string; role: StaffRole; state: typeof states[number];
  createdAt: string; expiresAt: string;
};

export async function invitationActor() {
  const client = await createServerSupabase();
  const {data:{user},error} = await client.auth.getUser();
  if (error || !user) throw new AccessError(authenticationFailureStatus(error), 'SIGN_IN_REQUIRED');
  if (!await configuredIdentityAllowed(user)) throw new AccessError(403, 'ACCESS_DENIED');
  return {client,userId:user.id};
}

export function invitationFailure(code?: string): never {
  if (code === '42501' || code === '28000') throw new AccessError(403, 'INVITATION_ACCESS_DENIED');
  if (code === '40001') throw new AccessError(409, 'INVITATION_CHANGED');
  throw new AccessError(503, 'INVITATIONS_UNAVAILABLE');
}

export async function recipientInvitations() {
  const { client,userId } = await invitationActor();
  const { data,error } = await client.rpc('s14_my_invitations');
  if (error) invitationFailure(error.code);
  if (!data || !Array.isArray(data.invitations)) invitationFailure();
  const seen = new Set<string>();
  const invitations: Invitation[] = data.invitations.map((value: Invitation) => {
    if (!value || !isUuid(value.id) || seen.has(value.id) || typeof value.agencyId !== 'string' || !value.agencyId.trim() ||
        typeof value.agencyName !== 'string' || !value.agencyName.trim() || !staffRoles.includes(value.role) || !states.includes(value.state) ||
        !Number.isFinite(Date.parse(value.createdAt)) || !Number.isFinite(Date.parse(value.expiresAt))) invitationFailure();
    seen.add(value.id);
    const {id,agencyId,agencyName,role,state,createdAt,expiresAt} = value;
    return {id,agencyId,agencyName,role,state,createdAt,expiresAt};
  });
  return {userId,invitations,binding:JSON.stringify(invitations.map(({id,state,expiresAt})=>[id,state,expiresAt]).sort())};
}
