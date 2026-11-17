import { normalizePhone } from '@/lib/phone';

type LeadContact = { id: number | string; mobile?: string | null; assigned_to?: string | null };
type LeadConversation = {
  id: string | null;
  lead_id?: number | string | null;
  phone_number: string;
  assigned_staff?: string | null;
  last_message_at?: string | null;
  staff_contact?: boolean;
};

/** Match only conversations already returned by the authenticated chat workspace. */
export function findLeadConversation<T extends LeadConversation>(lead: LeadContact, conversations: readonly T[]): T | null {
  const available = conversations.filter(conversation => conversation.id && !conversation.staff_contact);
  const linked = available.filter(conversation => conversation.lead_id != null && String(conversation.lead_id) === String(lead.id));
  if (linked.length) {
    return linked.sort((a, b) => (b.last_message_at || '').localeCompare(a.last_message_at || '') || String(a.id).localeCompare(String(b.id)))[0];
  }

  const phone = normalizePhone(lead.mobile || '');
  const owner = lead.assigned_to?.trim().toLowerCase();
  if (!owner || !/^[1-9][0-9]{7,14}$/.test(phone)) return null;
  const matches = available.filter(conversation =>
    !/^(fb|web):/.test(conversation.phone_number) &&
    conversation.assigned_staff?.trim().toLowerCase() === owner &&
    normalizePhone(conversation.phone_number) === phone,
  );
  // A shared phone or conflicting linkage is never grounds to create/reassign a chat.
  return matches.length === 1 && matches[0].lead_id == null ? matches[0] : null;
}
