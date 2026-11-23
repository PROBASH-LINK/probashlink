import { centralCommunicationEnabled, isLocalReadRelay } from '@/lib/lead-routing/communication-mode';
import 'server-only';
import { createServerSupabase } from '@/utils/supabase/server';
import { AccessError, authenticationFailureStatus } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';

export type MarketplaceMembership = {id:string;name:string;role:'admin'|'manager'|'staff'};

export async function myMarketplaceAgencies(client?:Awaited<ReturnType<typeof createServerSupabase>>):Promise<MarketplaceMembership[]> {
  const config = await authConfiguration();
  if (!centralCommunicationEnabled() || config.preview || (config.url !== ownerPilotOrigin && !isLocalReadRelay(config.url)))
    throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
  const db = client ?? await createServerSupabase();
  const {data:identity,error:authError} = await db.auth.getUser();
  if (authError || !identity.user) throw new AccessError(authenticationFailureStatus(authError),'SIGN_IN_REQUIRED');
  const {data,error} = await db.rpc('app_marketplace_my_agencies');
  if (error || !Array.isArray(data)) throw new AccessError(503,'MEMBERSHIP_UNAVAILABLE');
  return data.map(row => {
    if (typeof row.id !== 'string' || row.id.length>60 || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(row.id) ||
        typeof row.name !== 'string' || !['admin','manager','staff'].includes(row.role))
      throw new AccessError(503,'INVALID_MEMBERSHIP');
    return {id:row.id,name:row.name,role:row.role};
  });
}
