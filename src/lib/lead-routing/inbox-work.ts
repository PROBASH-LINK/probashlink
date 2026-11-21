export const inboxViews = ["all", "new", "assigned", "awaiting_reply", "followup_due", "today", "overdue"] as const;
export type InboxView = typeof inboxViews[number];

export const workStatuses = ["new", "in_progress", "waiting_customer", "completed"] as const;
export type WorkStatus = typeof workStatuses[number];

export const inquiryTimeZone = "Asia/Dhaka";
export const workStatusLabels: Record<WorkStatus, string> = {
  new: 'নতুন', in_progress: 'কাজ চলছে', waiting_customer: 'গ্রাহকের উত্তরের অপেক্ষায়', completed: 'কাজ সম্পন্ন',
};

export const inboxViewLabels: Record<InboxView, {bn:string; en:string}> = {
  all: {bn:'সব অনুসন্ধান',en:'All inquiries'},
  new: {bn:'নতুন অনুসন্ধান',en:'New inquiries'},
  assigned: {bn:'বরাদ্দ করা আছে',en:'Assigned'},
  awaiting_reply: {bn:'উত্তরের অপেক্ষায়',en:'Awaiting a reply'},
  followup_due: {bn:'ফলো-আপ বাকি',en:'Follow-up due'},
  today: {bn:'আজকের ফলো-আপ',en:"Today's follow-ups"},
  overdue: {bn:'সময় পেরোনো ফলো-আপ',en:'Overdue follow-ups'},
};

export const inboxSearchLimit = 80;

export function inboxDeliveryLabel(channel: string, state: string | null, receiptAt: string | null) {
  if (channel === 'website' && state === 'published') return 'Website · গ্রাহকের রসিদে উত্তর সংরক্ষিত';
  const receipts: Record<string, string> = {
    sent: 'পাঠানো হয়েছে', delivered: 'পৌঁছেছে', read: 'গ্রাহক দেখেছেন', failed: 'পাঠানো ব্যর্থ',
  };
  if (receiptAt && state && receipts[state]) return 'Meta · ' + receipts[state] + ' (' + state + ')';
  if (state === 'queued' || state === 'draft') return 'পাঠানোর অপেক্ষায়';
  if (state === 'provider_rejected') return 'Meta API অনুরোধ প্রত্যাখ্যান করেছে';
  if (state === 'dispatch_unavailable') return 'চ্যানেলে পাঠানো শুরু করা যায়নি';
  if (state === 'assistant_processing_failed') return 'স্বয়ংক্রিয় উত্তর প্রস্তুত করা যায়নি';
  if (state === 'suppressed') return 'পাঠানো বন্ধ';
  if (state === 'review') return 'পাঠানোর ফল পর্যালোচনায় · ডেলিভারি নিশ্চিত হওয়ার অপেক্ষায়';
  if (state === 'accepted') return 'Meta API গ্রহণ করেছে · ডেলিভারি নিশ্চিত হওয়ার অপেক্ষায়';
  return 'ডেলিভারি নিশ্চিত হওয়ার অপেক্ষায়';
}
