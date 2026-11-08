import type { JoiningKind } from './joining-templates';

type Row = Record<string, unknown>;
const object = (value: unknown): Row | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Row : null;
const idOf = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? String(value) : typeof value === 'string' && /^(?:[1-9][0-9]{0,17}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(value) ? value : null;

// Only call after authenticating the database webhook. Never expose a public
// caller-supplied recipient, message body or template selection endpoint.
export function joiningEvent(payload: Record<string, unknown>): { kind: JoiningKind; table: 'agent_list' | 'remote_staff_list'; id: string; status: string; phone: string; eventKey: string } | null {
  if (payload.schema !== 'public' || !['agent_list', 'remote_staff_list'].includes(String(payload.table))) return null;
  const row = object(payload.record), previous = object(payload.old_record);
  if (!row) return null;
  const id = idOf(row.id);
  if (!id) return null;
  let kind: JoiningKind;
  if (payload.table === 'agent_list' && payload.type === 'INSERT' && row.status === 'Pending') kind = 'agent_received';
  else if (payload.type === 'UPDATE' && row.status === 'Approved' && previous?.status === 'Pending' && idOf(previous.id) === id) {
    kind = payload.table === 'agent_list' ? 'agent_approved' : 'remote_approved';
  } else return null;
  const phone = row.whatsapp_number || row.mobile_number;
  if (typeof phone !== 'string') return null;
  return { kind, table: payload.table as 'agent_list' | 'remote_staff_list', id, status: String(row.status), phone, eventKey: `joining:${kind}:${id}` };
}
