import type { SupabaseClient } from '@supabase/supabase-js';
import type { InterviewCandidate } from './remote-types';

type Profile = { role?: string; name?: string; username?: string };
export type InterviewView = 'handover' | 'withdrawals';

export async function readRemoteInterviews(client: SupabaseClient, profile: Profile, view: InterviewView, signal: AbortSignal) {
  const canAct = profile.role === 'Admin';
  const teamOnly = !canAct && profile.role !== 'HR';
  const leader = profile.name || profile.username;
  if (teamOnly && !leader) throw Error('TEAM_SCOPE_UNAVAILABLE');

  let rosterQuery = client.from('remote_staff_list').select('full_name,team_leader');
  if (teamOnly) rosterQuery = rosterQuery.eq('team_leader', leader);
  if (view === 'handover') rosterQuery = rosterQuery.eq('status', 'Approved');
  const roster = await rosterQuery.abortSignal(signal);
  if (teamOnly && (roster.error || !Array.isArray(roster.data))) throw Error('TEAM_SCOPE_UNAVAILABLE');

  const leaders = new Map<string, string | null>();
  for (const member of roster.error ? [] : roster.data ?? []) {
    if (typeof member.full_name !== 'string' || !member.full_name.trim()) continue;
    // A display name shared by multiple people cannot identify their leader.
    leaders.set(member.full_name, leaders.has(member.full_name) ? null : member.team_leader);
  }
  if (teamOnly && leaders.size === 0) return {rows: [], canAct};

  const statuses = view === 'handover'
    ? ['Sent to HQ', 'PASSED', 'Withdraw Requested', 'Commission Cleared']
    : ['PASSED', 'Commission Cleared'];
  let query = client.from('interview_list')
    .select('id,name,passport,mobile,country,job,staff_ref,result,appointment_date,appointment_time,payment_proof_url')
    .in('result', statuses)
    .order('id', { ascending: false });
  if (teamOnly) query = query.in('staff_ref', [...leaders.keys()]);
  const result = await query.abortSignal(signal);
  if (result.error || !Array.isArray(result.data)) throw Error('INTERVIEWS_UNAVAILABLE');
  const rows: InterviewCandidate[] = result.data.map(row => ({...row, team_leader: leaders.get(row.staff_ref) ?? '—'}));
  return {rows, canAct};
}
