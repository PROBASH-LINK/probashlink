import {accessFailure, AccessError} from '@/lib/security/access';
import {bkashLocalPreview} from '@/lib/bkash/server';
import {bkashSimulator} from '@/lib/bkash/simulator';
import {validPaymentId} from '@/lib/bkash/model';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The simulated bKash page's buttons post here; development localhost only. */
export async function POST(request: Request) {
  try {
    if (!bkashLocalPreview(request.headers.get('host'))) throw new AccessError(404, 'NOT_FOUND');
    const form = await request.formData();
    const paymentId = form.get('paymentID'), outcome = form.get('outcome'), msisdn = form.get('msisdn');
    if (!validPaymentId(paymentId) || !['success', 'cancel', 'failure'].includes(String(outcome))) throw new AccessError(400, 'INVALID_SIMULATOR_INPUT');
    const target = bkashSimulator().decide(paymentId, outcome as 'success' | 'cancel' | 'failure', typeof msisdn === 'string' && /^01\d{9}$/.test(msisdn) ? msisdn : null);
    return Response.redirect(target, 303);
  } catch (error) {return accessFailure(error);}
}
