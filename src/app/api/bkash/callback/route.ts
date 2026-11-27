import {AccessError} from '@/lib/security/access';
import {completeCallback, appOrigin} from '@/lib/bkash/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** bKash sends the customer here after the hosted page. Execute on our side, settle the ledger, show the result. */
export async function GET(request: Request) {
  let target = '/pay/result?state=error';
  try {
    const result = await completeCallback(request);
    target = result.redirect;
  } catch (error) {
    const code = error instanceof AccessError ? error.code : 'CALLBACK_FAILED';
    console.error('BKASH_CALLBACK_FAILED', {code});
    target = '/pay/result?state=' + (code === 'PAYMENT_AMOUNT_MISMATCH' ? 'review' : 'error');
  }
  let origin: string;
  try {origin = appOrigin(request);} catch {origin = new URL(request.url).origin;}
  return Response.redirect(new URL(target, origin), 303);
}
