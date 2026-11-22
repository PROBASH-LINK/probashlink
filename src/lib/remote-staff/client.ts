export async function completeRemoteStaffAction(
  action: 'approve' | 'medical-fit' | 'clear-commission',
  recordId: number,
  details: { leader?: string; proof?: string } = {},
) {
  const response = await fetch('/api/remote-staff/actions', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, recordId, ...details }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.success !== true) {
    const messages: Record<string, string> = {
      LEGACY_SOURCE_UNAVAILABLE: 'The Remote Staff data source is unavailable.',
      REMOTE_STAFF_ACTION_CONFLICT: 'This record has changed. Reload the list before trying again.',
      RESOURCE_ACCESS_DENIED: 'You do not have permission for this Remote Staff action.',
      DOCUMENT_ACCESS_DENIED: 'The payment proof could not be matched to this record.',
    };
    throw Error(messages[result?.error] || 'The operation could not be confirmed. Reload the record before trying again.');
  }
  return result.notification as 'pending' | 'accepted' | 'unknown' | 'skipped' | 'in-progress';
}
