import {AccessError, accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {requireReceiptAdmin} from '@/lib/finance/receipt-admin';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: {params: Promise<{id: string}>}) {
  try {
    if (previewRuntime(process.env) || (await authConfiguration()).preview) throw new AccessError(403, 'PREVIEW_READ_ONLY');
    const {id} = await context.params;
    const actor = await requireReceiptAdmin(id, request);
    const {data: receipt, error} = await actor.supabase.from('money_receipts')
      .update({status: 'Rejected'}).eq('id', id).eq('status', 'Pending').select('id,status,voucher_no').maybeSingle();
    if (error) throw new AccessError(error.code === '42501' ? 403 : 503, 'REJECTION_UNAVAILABLE');
    if (!receipt) throw new AccessError(409, 'RECEIPT_NOT_PENDING');
    if (String(receipt.id) !== id || receipt.status !== 'Rejected') throw new AccessError(503, 'RECEIPT_RESPONSE_UNVERIFIED');

    // Preserve the existing activity record after the conditional update wins.
    // A separate activity write must not turn a committed decision into a retryable write.
    let activityRecorded = false;
    try {
      const {error: auditError} = await actor.supabase.from('activity_logs').insert({
        username: actor.staff.name || actor.staff.username || 'Unknown User',
        role: 'Admin',
        action_type: 'UPDATE',
        module: 'Money Receipt',
        details: `Admin Rejected Pending Receipt ${receipt.voucher_no ?? id}`,
      });
      activityRecorded = !auditError;
    } catch { /* Existing activity logs have separate availability from the receipt write. */ }
    return Response.json({success: true, id, status: 'Rejected', activityRecorded}, {headers: privateHeaders});
  } catch (error) {
    return accessFailure(error);
  }
}
