import { requireRecord, accessFailure, AccessError } from '@/lib/security/access';
import { privateHeaders, readJson, recordId } from '@/lib/security/http';

export async function POST(request: Request) {
  try {
    const input = await readJson(request);
    const id = recordId(input.id);
    const actor = await requireRecord('leads.update', 'leads', id, request);
    if (process.env.APP_ENV === 'isolated') throw new AccessError(503, 'PREVIEW_READ_ONLY');
    if (typeof input.expected_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.expected_date)) {
      throw new AccessError(400, 'INVALID_FOLLOWUP_DATE');
    }
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
    if (input.expected_date >= today) throw new AccessError(409, 'FOLLOWUP_NOT_OVERDUE');
    // Compare-and-set preserves a newer schedule saved by another staff member.
    const { data, error } = await actor.supabase.from('leads')
      .update({ next_followup_date: today })
      .eq('id', id).eq('next_followup_date', input.expected_date)
      .select('id, next_followup_date').maybeSingle();
    if (error || !data) throw new AccessError(409, 'FOLLOWUP_NOT_UPDATED');
    return Response.json({ success: true, next_followup_date: data.next_followup_date }, { headers: privateHeaders });
  } catch (error) { return accessFailure(error); }
}
