// A local outbox proposal. Only the existing Official Meta adapter may deliver
// after checking the current recipient, evidence, consent and approved template.
export const customerNoticeKinds = [
  'order_confirmed',
  'payment_reminder',
  'payment_verified',
  'payment_refunded',
  'balance_adjusted',
  'partner_assigned',
  'document_progress',
  'appointment_reminder',
  'medical_status',
  'result_released',
  'customer_support',
  'complaint_escalation',
] as const;
export type CustomerNoticeKind = (typeof customerNoticeKinds)[number];

export function createCustomerNotice(orderId: string, kind: CustomerNoticeKind, sourceEventId: string) {
  const reference = /^[a-zA-Z0-9_.:-]{1,160}$/;
  if (!reference.test(orderId) || !reference.test(sourceEventId) || !customerNoticeKinds.includes(kind))
    throw new Error('Invalid medical event reference');
  return {
    key: JSON.stringify([orderId, kind, sourceEventId]),
    orderId,
    kind,
    sourceEventId,
    channel: 'official_meta_whatsapp' as const,
    status: 'local_only' as const,
    portalPath: '/medical/customer',
  };
}

// A provider receipt must be authenticated upstream and tied to the exact
// submitted notice. Out-of-order receipts cannot roll delivery backwards.
type DeliveryState = 'submitted' | 'delivered' | 'read' | 'failed';
export function applyDeliveryReceipt(
  submitted: { providerMessageId: string; state: DeliveryState },
  receipt: { verified: boolean; providerMessageId: string; state: DeliveryState },
): DeliveryState {
  if (
    !receipt.verified ||
    !submitted.providerMessageId ||
    receipt.providerMessageId !== submitted.providerMessageId
  )
    return submitted.state;
  if (submitted.state === 'read' || submitted.state === receipt.state) return submitted.state;
  if (receipt.state === 'read' || receipt.state === 'delivered') return receipt.state;
  if (submitted.state === 'submitted' && receipt.state === 'failed') return 'failed';
  return submitted.state;
}

// The future scheduler supplies its reviewed cadence. Opening the portal or
// refreshing an order does not schedule reminders.
export function eligiblePaymentReminder(input: {
  paymentStatus: 'pending' | 'verified';
  consent: boolean;
  approvedTemplate: boolean;
  now: number;
  firstEligibleAt: number;
  lastReminderAt: number | null;
  minimumIntervalMs: number;
  sentCount: number;
  maximumCount: number;
}) {
  const { now, firstEligibleAt, lastReminderAt, minimumIntervalMs, sentCount, maximumCount } = input;
  if (
    input.paymentStatus !== 'pending' ||
    !input.consent ||
    !input.approvedTemplate ||
    ![now, firstEligibleAt, minimumIntervalMs, sentCount, maximumCount].every(Number.isSafeInteger) ||
    minimumIntervalMs <= 0 ||
    sentCount < 0 ||
    sentCount >= maximumCount ||
    now < firstEligibleAt
  )
    return false;
  return lastReminderAt === null
    ? sentCount === 0
    : sentCount > 0 && Number.isSafeInteger(lastReminderAt) && now - lastReminderAt >= minimumIntervalMs;
}
