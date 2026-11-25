// Maps the business status vocabulary used across dashboards to a presentation tone.
// Presentation only: it never changes stored statuses or workflow rules.
export type Tone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

const tones: Record<string, Tone> = {
  completed: 'success', approved: 'success', verified: 'success', active: 'success', available: 'success', delivered: 'success',
  read: 'success', confirmed: 'success', issued: 'success', fulfilled: 'success', accepted: 'success', published: 'success',
  enabled: 'success', allowed: 'success', recorded: 'success', posted: 'success', paid: 'success', success: 'success', fit: 'success',
  pending: 'info', new: 'info', open: 'info', in_progress: 'info', queued: 'info', sending: 'info', scheduled: 'info',
  sent: 'info', assigned: 'info', selected: 'info', received: 'info', submitted: 'info', draft: 'info', review: 'info', checking: 'info',
  overdue: 'warning', suspended: 'warning', expired: 'warning', uncertain: 'warning', unverified: 'warning', waiting_customer: 'warning',
  on_leave: 'warning', partial: 'warning', unavailable: 'warning', blocked: 'warning', escalated: 'warning', hold: 'warning', paused: 'warning',
  failed: 'danger', denied: 'danger', rejected: 'danger', revoked: 'danger', missing: 'danger', declined: 'danger', inactive: 'danger',
  unfit: 'danger', cancelled: 'danger', canceled: 'danger', error: 'danger', critical: 'danger', disabled: 'danger', not_approved: 'danger',
};

export function statusTone(status: string | null | undefined): Tone {
  if (!status) return 'neutral';
  const key = status.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return tones[key] ?? 'neutral';
}
