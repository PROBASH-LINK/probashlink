import 'server-only';
import { sendUltraMessage, type UltraConfig } from '@/lib/operations/ultramsg-provider';

export type RemoteStaffAction = 'approve' | 'medical-fit' | 'clear-commission';
export type NotificationState = 'pending' | 'accepted' | 'unknown' | 'skipped';

type ClaimedNotification = {
  action: RemoteStaffAction;
  phone: string | null;
  staffName: string;
  candidateName?: string;
  passport?: string;
  leader?: string;
};
type DispatchDependencies = {
  claim(id: string): Promise<ClaimedNotification | null>;
  settle(id: string, state: Exclude<NotificationState, 'pending'>, reason: string, providerId?: string): Promise<void>;
  transport?: typeof fetch;
};

function normalizeRecipient(value: string | null) {
  const phone = value?.trim();
  if (!phone || !/^\+?[\d ()-]+$/.test(phone)) return null;
  const digits = phone.replace(/\D/g, '');
  const international = /^01\d{9}$/.test(digits) ? '88' + digits : digits;
  return /^[1-9]\d{7,14}$/.test(international) ? international : null;
}

function message(job: ClaimedNotification) {
  switch (job.action) {
    case 'approve':
      return `🎉 *অভিনন্দন ${job.staffName}!*\nAL ISLAH INTERNATIONAL (RL-1628)-এর রিমোট স্টাফ হিসেবে আপনার আবেদন অনুমোদিত হয়েছে।\n\nআপনার টিম লিডার: *${job.leader}*\n\nhttps://alislahint.com/remote/login লিংকে গিয়ে আপনার WhatsApp নম্বর ও OTP দিয়ে লগইন করুন।\n\n- *Al Islah Team*`;
    case 'medical-fit':
      return `🏥 *মেডিকেল ফিট স্ট্যাটাস!*\n\nহ্যালো ${job.staffName},\nআপনার ক্যান্ডিডেট *${job.candidateName}* (PP: ${job.passport || 'N/A'})-কে মেডিকেল ফিট হিসেবে মার্ক করা হয়েছে। ✅\n\nআপনার *৳৩,০০০* কমিশন আনলক হয়েছে এবং ড্যাশবোর্ডে যোগ হয়েছে।\n\n- *AL ISLAH INT. HQ*`;
    case 'clear-commission':
      return `💸 *Payment Received!*\n\nHello ${job.staffName},\nআপনার ক্যান্ডিডেট *${job.candidateName}* (PP: ${job.passport || 'N/A'})-এর কমিশন *৩,০০০ ৳* আপনার একাউন্টে ক্লিয়ার করা হয়েছে। ✅\n\nদয়া করে ড্যাশবোর্ড থেকে পেমেন্ট প্রুফ চেক করে নিন।\n\n- *AL ISLAH INT. HQ*`;
  }
}

export async function dispatchRemoteStaffNotification(
  id: string,
  config: UltraConfig | null,
  deps: DispatchDependencies,
): Promise<NotificationState | 'in-progress'> {
  if (!config || !/^instance\d+$/.test(config.instance) || !config.token) return 'pending';
  // The database gives at most one caller the claim. An interrupted claim is
  // reconciled by an operator; it must never be reclaimed by an automatic retry.
  const job = await deps.claim(id);
  if (!job) return 'in-progress';
  const recipient = normalizeRecipient(job.phone);
  if (!recipient) {
    await deps.settle(id, 'skipped', 'RECIPIENT_UNAVAILABLE');
    return 'skipped';
  }

  let providerId: string;
  try {
    ({ providerId } = await sendUltraMessage(config, recipient, { text: message(job) }, undefined, deps.transport));
  } catch {
    // A timeout, connection reset or unparseable response can follow acceptance.
    await deps.settle(id, 'unknown', 'PROVIDER_OUTCOME_UNKNOWN');
    return 'unknown';
  }
  await deps.settle(id, 'accepted', 'PROVIDER_ACCEPTED', providerId);
  return 'accepted';
}
