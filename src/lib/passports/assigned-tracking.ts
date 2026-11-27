import type {SupabaseClient} from '@supabase/supabase-js';
import {readCompleteReportRows} from '@/lib/reports/paged-read';
import {passportStaffIdentities} from '@/lib/security/management-access';
import {matchesTrackingAssignment, type TrackingRow} from './tracking';

export const assignedTrackingCountry = 'Saudi Arabia';
const fields = 'id,unique_id,staff,country,status,medical_status,medical_date,visa_status,visa_submission_status,visa_issued_date,is_pp_received,is_delivered,flight_date,iqama_no';
type Profile = {role?: string; name?: string; username?: string};

export function assignedTrackingIdentities(profile: Profile) {
  return profile.role === 'Staff' || profile.role === 'Admin' || profile.role === 'HR'
    ? passportStaffIdentities(profile) : [];
}

export async function readAssignedTracking(client: Pick<SupabaseClient, 'from'>, staff: string[], signal: AbortSignal) {
  if (!staff.length) throw Error('PASSPORT_TRACKING_ASSIGNMENT_REQUIRED');
  const base = (head = false) => client.from('passport_list').select(head ? 'id' : fields, {count: 'exact', head})
    .eq('country', assignedTrackingCountry).or('age.neq.9999,age.is.null').in('staff', staff);
  const rows = await readCompleteReportRows<TrackingRow>({
    label: 'Assigned passport tracking', signal,
    readPage(afterId, pageSize, requestSignal) {
      const query = afterId === null ? base() : base().gt('id', afterId);
      return query.order('id', {ascending: true}).range(0, pageSize - 1).abortSignal(requestSignal)
        .overrideTypes<TrackingRow[], {merge: false}>();
    },
    readCount: requestSignal => base(true).abortSignal(requestSignal),
  });
  if (rows.some(row => !matchesTrackingAssignment(row, assignedTrackingCountry, staff))) {
    throw Error('PASSPORT_TRACKING_SCOPE_NOT_VERIFIED');
  }
  return rows.reverse();
}
