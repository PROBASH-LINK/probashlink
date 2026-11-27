// Drafts for the single official WABA. No bearer URLs, order IDs or variable components.
const definitions = [
  ['application', 'customer', '/medical/customer', 'আপনার আবেদনটি গ্রহণ করা হয়েছে। অগ্রগতি দেখতে আপনার অ্যাকাউন্টে প্রবেশ করুন।', ['order_confirmed']],
  ['assignment', 'partner', '/medical/partners/dashboard', 'আপনার প্রতিষ্ঠানের নির্ধারিত কাজে নতুন তথ্য রয়েছে। কাজের বিবরণ দেখতে প্রবেশ করুন।', ['new_assignment_offer', 'assignment_confirmed']],
  ['correction', 'partner', '/medical/partners/documents', 'আপনার নির্ধারিত কাজের একটি নথি সংশোধন করতে হবে। নির্দেশনা দেখতে প্রবেশ করুন।', ['document_correction_required']],
  ['collection', 'partner', '/medical/partners/documents', 'আপনার নির্ধারিত কাজের নথি সংগ্রহ সম্পন্ন হয়েছে। কাজের বিবরণ দেখতে প্রবেশ করুন।', ['document_collection_completed']],
  ['receipt', 'customer', '/medical/finance/customer', 'আপনার পেমেন্টের রসিদ প্রস্তুত। রসিদ দেখতে আপনার অ্যাকাউন্টে প্রবেশ করুন।', ['payment_verified', 'money_receipt_available']],
  ['payable', 'partner', '/medical/finance/partner', 'আপনার প্রতিষ্ঠানের নথি সংগ্রহের পারিশ্রমিকের বিবরণ প্রস্তুত। হিসাব দেখতে প্রবেশ করুন।', ['partner_payable_eligibility']],
  ['support', 'customer', '/medical/customer?view=support', 'আপনার সহায়তার অনুরোধের উত্তর এসেছে। উত্তর দেখতে আপনার অ্যাকাউন্টে প্রবেশ করুন।', ['customer_support']],
  ['escalation', 'manager', '/medical/operations', 'আপনার পর্যালোচনার জন্য একটি বিষয় পাঠানো হয়েছে। দায়িত্বপ্রাপ্ত অ্যাকাউন্টে প্রবেশ করুন।', ['complaint_escalation', 'manager_escalation', 'manager_exception']],
  ['owner_alert', 'master', '/admin/medical', 'একটি জরুরি বিষয় আপনার পর্যালোচনার অপেক্ষায় আছে। অনুমোদিত অ্যাকাউন্টে প্রবেশ করুন।', ['critical_owner_alert']],
] as const;

export const medicalNoticeDrafts = definitions.map(([key, recipient, path, text, events]) => ({
  name: 'pl_medical_' + key + '_bn_v1',
  recipient, events, language: 'bn', category: 'UTILITY',
  body: text + ' https://probashlink.com' + path,
  status: 'DRAFT',
} as const));

export function isReservedMedicalTemplate(name: unknown) {
  return typeof name === 'string' && name.startsWith('pl_medical_');
}

type Binding = { company: string; orderId: string; subject: string };
type VerifiedEvent = Binding & { eventId: string; kind: string };
type RecipientGrant = Binding & {
  role: 'customer' | 'partner' | 'manager' | 'master';
  active: boolean; serviceConsent: boolean; optedOut: boolean;
};

// Called with independently resolved server records at enqueue and again at claim.
// This local planning result has no transport, queue writes or recipient phone number.
export function prepareMedicalNotice(event: VerifiedEvent, recipient: RecipientGrant) {
  const draft = medicalNoticeDrafts.find(row => row.events.some(kind => kind === event.kind));
  if (!draft || !event.eventId.trim() || !event.subject || !event.company || !event.orderId ||
      event.company !== recipient.company || event.orderId !== recipient.orderId ||
      event.subject !== recipient.subject || draft.recipient !== recipient.role ||
      !recipient.active || !recipient.serviceConsent || recipient.optedOut) return null;

  return {
    draft, dispatch: 'held' as const,
    deduplicationKey: JSON.stringify([event.company, event.orderId, event.eventId, event.subject, draft.name]),
  };
}
