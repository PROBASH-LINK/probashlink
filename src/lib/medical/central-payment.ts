import 'server-only';
import {createHash, timingSafeEqual} from 'node:crypto';
import {merchantRequest, moneyMinor} from '../paid-services/provider';

export type MedicalPaymentIntent = Readonly<{
  id: string;
  company: string;
  centralOrder: string;
  merchant: string;
  amountMinor: number;
}>;
export type MedicalMerchant = Readonly<{
  company: string;
  merchant: string;
  origin: string;
  key: string;
  sector: 'medical';
}>;

function fingerprint(value: string) {
  return createHash('sha256').update(value).digest();
}

// Both bindings must come from private server configuration and a durable intent.
// An inbound webhook supplies an invoice hint only. No callback can mark an order paid.
export async function verifyMedicalPayment(
  request: Request, intent: MedicalPaymentIntent, merchant: MedicalMerchant, transport: typeof fetch,
) {
  if (merchant.sector !== 'medical' || merchant.company !== intent.company || merchant.merchant !== intent.merchant
      || !Number.isSafeInteger(intent.amountMinor) || intent.amountMinor <= 0
      || !/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(merchant.origin)
      || !merchant.key.trim()) throw new Error('MEDICAL_MERCHANT_UNAVAILABLE');
  const presented = request.headers.get('RT-UDDOKTAPAY-API-KEY');
  if (!presented || !timingSafeEqual(fingerprint(presented), fingerprint(merchant.key))) {
    throw new Error('UNVERIFIED_MEDICAL_WEBHOOK');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new Error('INVALID_INVOICE');
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    length += part.value.length;
    if (length > 32768) {
      await reader.cancel();
      throw new Error('INVALID_INVOICE');
    }
    chunks.push(part.value);
  }
  const invoice = JSON.parse(Buffer.concat(chunks).toString('utf8'))?.invoice_id;
  if (typeof invoice !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(invoice)) throw new Error('INVALID_INVOICE');
  const result = await merchantRequest('verify-payment', merchant.key, {invoice_id:invoice}, transport, merchant.origin);
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('INVALID_MEDICAL_VERIFICATION');
  const payment = result as Record<string,unknown>;
  const meta = payment.metadata as Record<string,unknown> | null;
  if (!meta || meta.sector !== 'medical' || meta.company !== intent.company || meta.order_id !== intent.centralOrder
      || meta.request_id !== intent.id || meta.merchant !== intent.merchant || payment.invoice_id !== invoice
      || payment.status !== 'COMPLETED' || payment.currency !== 'BDT' || moneyMinor(payment.amount) !== intent.amountMinor
      || typeof payment.transaction_id !== 'string' || !/^[A-Za-z0-9_.:-]{1,128}$/.test(payment.transaction_id)) {
    throw new Error('INVALID_MEDICAL_VERIFICATION');
  }
  const fee = moneyMinor(payment.fee);
  if (moneyMinor(payment.charged_amount) !== intent.amountMinor + fee) throw new Error('INVALID_MEDICAL_VERIFICATION');
  // This contract supports a payer-borne fee only. Settled principal equals the quoted amount.
  return {intentId:intent.id, merchant:intent.merchant, invoice, transaction:payment.transaction_id,
    amountMinor:intent.amountMinor, currency:'BDT' as const};
}

type MedicalFinanceConnection = {
  query(sql: string, args: (string|number)[]): Promise<{rows: {receipt_id: string}[]}>;
};

// Wire only to the dedicated evidence worker connection; this module has no
// default transport, credentials, HTTP route or fallback to an agency merchant.
export async function captureMedicalPayment(
  request: Request, intent: MedicalPaymentIntent, merchant: MedicalMerchant,
  transport: typeof fetch, evidence: MedicalFinanceConnection,
) {
  const verified = await verifyMedicalPayment(request,intent,merchant,transport);
  const result = await evidence.query(
    'SELECT medical_finance_source.capture($1::uuid,$2,$3,$4,$5,$6::bigint)::text AS receipt_id',
    [verified.intentId,verified.merchant,verified.invoice,verified.transaction,verified.currency,verified.amountMinor],
  );
  const id = result.rows[0]?.receipt_id;
  if (result.rows.length !== 1 || !id || !/^[1-9]\d*$/.test(id)) throw new Error('MEDICAL_CAPTURE_UNCONFIRMED');
  return id;
}
