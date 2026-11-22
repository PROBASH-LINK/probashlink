import 'server-only';
import {AccessError, requireRecord} from '@/lib/security/access';

export async function requireReceiptAdmin(id: string, request: Request) {
  if (!/^[1-9]\d{0,17}$/.test(id)) throw new AccessError(400, 'INVALID_RECEIPT');
  const actor = await requireRecord('finance.approve', 'money_receipts', id, request);
  const {data: mapping, error: mappingError} = await actor.supabase.from('app_memberships')
    .select('legacy_table,legacy_id,portal').eq('user_id', actor.user.id).eq('organization_id', actor.organizationId).single();
  if (mappingError || mapping?.legacy_table !== 'staff_list' || mapping.portal !== 'management') {
    throw new AccessError(403, 'ADMIN_REQUIRED');
  }
  const {data: staff, error: staffError} = await actor.supabase.from('staff_list')
    .select('role,name,username').eq('id', mapping.legacy_id).single();
  if (staffError || staff?.role !== 'Admin') throw new AccessError(403, 'ADMIN_REQUIRED');
  return {...actor, staff};
}
