import {minorToTaka, validPaymentId, validTrxId} from './model';

// bKash Tokenized Checkout (URL-based) client. Documentation: https://developer.bka.sh → Tokenized Checkout.
// Endpoints used: /tokenized/checkout/token/grant, /tokenized/checkout/create, /tokenized/checkout/execute,
// /tokenized/checkout/payment/status. Every call goes through `bkashRequest`; the merchant credentials never leave
// the server, and the response shape is validated before anything is written to the ledger.
export const bkashOrigins = {
  sandbox: 'https://tokenized.sandbox.bka.sh/v1.2.0-beta',
  live: 'https://tokenized.pay.bka.sh/v1.2.0-beta',
} as const;
export type BkashMode = 'off' | 'simulator' | 'sandbox' | 'live';
export type BkashCredentials = {appKey: string; appSecret: string; username: string; password: string; baseUrl: string; mode: Exclude<BkashMode, 'off'>};

export class BkashProviderError extends Error {
  constructor(public readonly code: string, public readonly httpStatus: number | null = null, public readonly providerCode: string | null = null) {super(code); this.name = 'BkashProviderError';}
}

export function bkashMode(env: Record<string, string | undefined>): BkashMode {
  const mode = env.BKASH_MODE ?? 'off';
  if (!['off', 'simulator', 'sandbox', 'live'].includes(mode)) throw new BkashProviderError('BKASH_MODE_INVALID');
  // The simulator never runs in a production build: a misconfigured server fails closed rather than faking payments.
  if (mode === 'simulator' && env.NODE_ENV === 'production') throw new BkashProviderError('BKASH_SIMULATOR_FORBIDDEN');
  return mode as BkashMode;
}
const secret = (value: string | undefined, code: string) => {
  const v = (value ?? '').trim();
  if (!v || /[\r\n]/.test(v) || v.length > 512) throw new BkashProviderError(code);
  return v;
};
export function bkashCredentials(env: Record<string, string | undefined>): BkashCredentials {
  const mode = bkashMode(env);
  if (mode === 'off') throw new BkashProviderError('BKASH_NOT_CONFIGURED');
  if (mode === 'simulator') return {mode, appKey: 'simulator', appSecret: 'simulator', username: 'simulator', password: 'simulator', baseUrl: 'simulator://bkash'};
  const baseUrl = (env.BKASH_BASE_URL ?? bkashOrigins[mode]).replace(/\/$/, '');
  if (!/^https:\/\/tokenized\.(?:sandbox|pay)\.bka\.sh\/v[0-9.a-z-]+$/.test(baseUrl)) throw new BkashProviderError('BKASH_BASE_URL_INVALID');
  if (mode === 'live' && !baseUrl.startsWith(bkashOrigins.live)) throw new BkashProviderError('BKASH_BASE_URL_INVALID');
  return {mode, baseUrl, appKey: secret(env.BKASH_APP_KEY, 'BKASH_APP_KEY_MISSING'), appSecret: secret(env.BKASH_APP_SECRET, 'BKASH_APP_SECRET_MISSING'),
    username: secret(env.BKASH_USERNAME, 'BKASH_USERNAME_MISSING'), password: secret(env.BKASH_PASSWORD, 'BKASH_PASSWORD_MISSING')};
}

type Json = Record<string, unknown>;
async function bkashRequest(credentials: BkashCredentials, path: string, body: Json, headers: Record<string, string>, transport: typeof fetch): Promise<Json> {
  let response: Response;
  try {
    response = await transport(credentials.baseUrl + path, {method: 'POST', headers: {'Content-Type': 'application/json', Accept: 'application/json', ...headers},
      body: JSON.stringify(body), redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(30000)});
  } catch {throw new BkashProviderError('BKASH_UNREACHABLE');}
  const text = await response.text();
  if (text.length > 65536) throw new BkashProviderError('BKASH_RESPONSE_INVALID', response.status);
  let parsed: unknown;
  try {parsed = JSON.parse(text);} catch {throw new BkashProviderError(response.ok ? 'BKASH_RESPONSE_INVALID' : 'BKASH_UNAVAILABLE', response.status);}
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new BkashProviderError('BKASH_RESPONSE_INVALID', response.status);
  if (!response.ok) throw new BkashProviderError(response.status === 401 || response.status === 403 ? 'BKASH_ACCESS_DENIED' : 'BKASH_UNAVAILABLE', response.status, String((parsed as Json).statusCode ?? ''));
  return parsed as Json;
}

/** Grant token: valid for one hour. Callers cache it in memory per process; a 401 on a later call means re-grant. */
export async function grantToken(credentials: BkashCredentials, transport: typeof fetch = fetch): Promise<{idToken: string; expiresInSeconds: number}> {
  const v = await bkashRequest(credentials, '/tokenized/checkout/token/grant', {app_key: credentials.appKey, app_secret: credentials.appSecret},
    {username: credentials.username, password: credentials.password}, transport);
  if (v.statusCode !== '0000' || typeof v.id_token !== 'string' || !v.id_token) throw new BkashProviderError('BKASH_TOKEN_REJECTED', null, String(v.statusCode ?? ''));
  const expires = Number(v.expires_in);
  return {idToken: v.id_token, expiresInSeconds: Number.isFinite(expires) && expires > 0 ? expires : 3600};
}
const authHeaders = (credentials: BkashCredentials, idToken: string) => ({Authorization: idToken, 'X-App-Key': credentials.appKey});

export type CreatePaymentInput = {idToken: string; amountMinor: number; invoice: string; payerReference: string; callbackUrl: string};
export type CreatedPayment = {paymentId: string; bkashUrl: string};
export async function createPayment(credentials: BkashCredentials, input: CreatePaymentInput, transport: typeof fetch = fetch): Promise<CreatedPayment> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(input.invoice) || !/^[A-Za-z0-9 _-]{1,64}$/.test(input.payerReference)) throw new BkashProviderError('BKASH_INPUT_INVALID');
  if (!/^https?:\/\//.test(input.callbackUrl)) throw new BkashProviderError('BKASH_INPUT_INVALID');
  const v = await bkashRequest(credentials, '/tokenized/checkout/create', {
    mode: '0011', payerReference: input.payerReference, callbackURL: input.callbackUrl, amount: minorToTaka(input.amountMinor), currency: 'BDT', intent: 'sale', merchantInvoiceNumber: input.invoice,
  }, authHeaders(credentials, input.idToken), transport);
  if (v.statusCode !== '0000') throw new BkashProviderError('BKASH_CREATE_REJECTED', null, String(v.statusCode ?? ''));
  if (!validPaymentId(v.paymentID) || typeof v.bkashURL !== 'string') throw new BkashProviderError('BKASH_RESPONSE_INVALID');
  const url = checkoutUrl(v.bkashURL, credentials.mode);
  return {paymentId: v.paymentID, bkashUrl: url};
}
/** The hosted checkout page must live on a bKash origin for the mode; the simulator uses a same-site relative path. */
export function checkoutUrl(value: string, mode: BkashCredentials['mode']): string {
  if (mode === 'simulator') {
    if (!/^\/pay\/bkash-simulator\/[A-Za-z0-9]{8,64}$/.test(value)) throw new BkashProviderError('BKASH_CHECKOUT_URL_INVALID');
    return value;
  }
  let url: URL; try {url = new URL(value);} catch {throw new BkashProviderError('BKASH_CHECKOUT_URL_INVALID');}
  // Live pages: payment.bka.sh (or another bka.sh host) that is not a sandbox host. Sandbox: any bka.sh host.
  const bkash = /^(?:[a-z0-9-]+\.)*bka\.sh$/.test(url.hostname);
  if (url.protocol !== 'https:' || !bkash || url.username || url.password || (mode === 'live' && /sandbox/.test(url.hostname))) throw new BkashProviderError('BKASH_CHECKOUT_URL_INVALID');
  return url.href;
}

export type ExecutedPayment = {completed: true; paymentId: string; trxId: string; amountMinor: number; invoice: string; payerReference: string | null; paymentExecuteTime: string | null}
  | {completed: false; paymentId: string; status: 'Initiated' | 'Cancelled' | 'Failed' | 'Unknown'; providerCode: string | null};

function parseTaka(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{1,9}(?:\.\d{1,2})?$/.test(value)) throw new BkashProviderError('BKASH_RESPONSE_INVALID');
  const [whole, decimal = ''] = value.split('.');
  return Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
}
function executedFrom(v: Json, paymentId: string): ExecutedPayment {
  const status = String(v.transactionStatus ?? '');
  if (v.statusCode === '0000' && status === 'Completed') {
    if (v.paymentID !== paymentId || !validTrxId(v.trxID) || v.currency !== 'BDT' || typeof v.merchantInvoiceNumber !== 'string') throw new BkashProviderError('BKASH_RESPONSE_INVALID');
    return {completed: true, paymentId, trxId: v.trxID, amountMinor: parseTaka(v.amount), invoice: v.merchantInvoiceNumber,
      payerReference: typeof v.payerReference === 'string' ? v.payerReference : null, paymentExecuteTime: typeof v.paymentExecuteTime === 'string' ? v.paymentExecuteTime : null};
  }
  // 2023 = insufficient balance, 2029 = duplicate, 2062 = already executed; keep the code for the operator.
  const mapped = status === 'Initiated' ? 'Initiated' : status === 'Cancelled' || v.statusCode === '2056' ? 'Cancelled' : status === 'Failed' || /^2\d{3}$/.test(String(v.statusCode)) ? 'Failed' : 'Unknown';
  return {completed: false, paymentId, status: mapped, providerCode: v.statusCode === undefined ? null : String(v.statusCode)};
}
/** Execute after the customer finishes on the bKash page. Authoritative result; the redirect's `status` is a hint only. */
export async function executePayment(credentials: BkashCredentials, idToken: string, paymentId: string, transport: typeof fetch = fetch): Promise<ExecutedPayment> {
  if (!validPaymentId(paymentId)) throw new BkashProviderError('BKASH_INPUT_INVALID');
  const v = await bkashRequest(credentials, '/tokenized/checkout/execute', {paymentID: paymentId}, authHeaders(credentials, idToken), transport);
  return executedFrom(v, paymentId);
}
/** Query when execute timed out or returned an ambiguous result. */
export async function queryPayment(credentials: BkashCredentials, idToken: string, paymentId: string, transport: typeof fetch = fetch): Promise<ExecutedPayment> {
  if (!validPaymentId(paymentId)) throw new BkashProviderError('BKASH_INPUT_INVALID');
  const v = await bkashRequest(credentials, '/tokenized/checkout/payment/status', {paymentID: paymentId}, authHeaders(credentials, idToken), transport);
  return executedFrom(v, paymentId);
}

/** In-process token cache: one grant per process per hour, refreshed 60 seconds early. */
export function tokenCache(credentials: BkashCredentials, transport: typeof fetch = fetch, now: () => number = Date.now) {
  let cached: {idToken: string; expiresAt: number} | null = null;
  return {
    async get(force = false) {
      if (!force && cached && cached.expiresAt > now() + 60_000) return cached.idToken;
      const grant = await grantToken(credentials, transport);
      cached = {idToken: grant.idToken, expiresAt: now() + grant.expiresInSeconds * 1000};
      return cached.idToken;
    },
    clear() {cached = null;},
  };
}
