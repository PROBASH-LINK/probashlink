import 'server-only';
import {medicalPreviewEnabled} from '@/lib/medical/foundation';
import {AccessError, requirePermission} from '@/lib/security/access';
import {getSupabaseAdmin} from '@/lib/supabase/admin';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import type {CompanyId} from '@/lib/companies/catalog';
import {bkashPurposes, createIntentInput, payHref, publicIntent, validLinkToken, validPaymentId, type BkashIntent} from './model';
import {bkashCredentials, bkashMode, BkashProviderError, createPayment, executePayment, queryPayment, tokenCache, type BkashCredentials, type CreatePaymentInput, type CreatedPayment, type ExecutedPayment} from './provider';
import {bkashSimulator} from './simulator';
import {hashToken, hostedIntentStore, localIntentStore, localReceipt, type IntentStore} from './store';

// Orchestration of the direct bKash flow. Four moments:
//   1. staff creates an intent and gets a customer link            (createIntent)
//   2. the customer opens the link                                 (linkContext)
//   3. the customer presses Pay: create payment on bKash, redirect (startCheckout)
//   4. bKash sends the customer back: execute, settle, receipt     (completeCallback)
// The intent ledger is authoritative; the redirect's `status` query is a hint and never settles anything.

/** Company enabled for direct bKash in this release: AL ISLAH only (its merchant account). */
export const bkashCompany: CompanyId = 'alislah';
export function bkashLocalPreview(host: string | null | undefined): boolean {
  return medicalPreviewEnabled(host ?? '') && process.env.BKASH_MODE === 'simulator';
}
export function bkashConfigured(): boolean {
  try {return bkashMode(process.env) !== 'off';} catch {return false;}
}
export type Gateway = {
  createPayment(input: Omit<CreatePaymentInput, 'idToken'>): Promise<CreatedPayment>;
  executePayment(paymentId: string): Promise<ExecutedPayment>;
  queryPayment(paymentId: string): Promise<ExecutedPayment>;
  mode: BkashCredentials['mode'];
};
let liveTokens: ReturnType<typeof tokenCache> | null = null;
export function gateway(env: Record<string, string | undefined> = process.env, transport: typeof fetch = fetch): Gateway {
  const credentials = bkashCredentials(env);
  if (credentials.mode === 'simulator') {
    const sim = bkashSimulator();
    return {mode: 'simulator', createPayment: i => sim.createPayment({...i, idToken: 'simulator'}), executePayment: id => sim.executePayment(id), queryPayment: id => sim.queryPayment(id)};
  }
  liveTokens ??= tokenCache(credentials, transport);
  const tokens = liveTokens;
  // One retry with a fresh grant when bKash rejects the cached token.
  async function withToken<T>(work: (idToken: string) => Promise<T>): Promise<T> {
    try {return await work(await tokens.get());}
    catch (error) {
      if (error instanceof BkashProviderError && error.code === 'BKASH_ACCESS_DENIED') {tokens.clear(); return work(await tokens.get(true));}
      throw error;
    }
  }
  return {
    mode: credentials.mode,
    createPayment: i => withToken(t => createPayment(credentials, {...i, idToken: t}, transport)),
    executePayment: id => withToken(t => executePayment(credentials, t, id, transport)),
    queryPayment: id => withToken(t => queryPayment(credentials, t, id, transport)),
  };
}

type Context = {store: IntentStore; local: boolean; company: CompanyId};
/** The store for requests that carry no staff session: the customer link, the callback, the simulator. */
export function publicContext(request: Request): Context {
  if (bkashLocalPreview(request.headers.get('host'))) return {store: localIntentStore(), local: true, company: bkashCompany};
  if (!bkashConfigured() || previewRuntime(process.env)) throw new AccessError(503, 'BKASH_NOT_CONFIGURED');
  return {store: hostedIntentStore(getSupabaseAdmin(), bkashCompany), local: false, company: bkashCompany};
}
/** The store for staff actions: local preview, or the signed-in staff member's own session (the RPC checks standing). */
export async function staffContext(request: Request): Promise<Context & {actor: string}> {
  if (bkashLocalPreview(request.headers.get('host'))) return {store: localIntentStore(), local: true, company: bkashCompany, actor: 'local-preview'};
  if (!bkashConfigured() || previewRuntime(process.env)) throw new AccessError(503, 'BKASH_NOT_CONFIGURED');
  const actor = await requirePermission('portal.management', request);
  return {store: hostedIntentStore(actor.supabase, bkashCompany), local: false, company: bkashCompany, actor: actor.user.id};
}

export async function createIntent(request: Request, body: unknown) {
  const context = await staffContext(request);
  let input; try {input = createIntentInput({...(body as object), company: bkashCompany});} catch (error) {throw new AccessError(400, error instanceof Error ? error.message : 'INVALID_INTENT');}
  const {intent, token} = await context.store.create({...input, createdBy: context.actor});
  return {intent, link: payHref(token), localPreview: context.local};
}
export async function listIntents(request: Request) {
  const context = await staffContext(request);
  return {company: context.company, mode: context.local ? 'simulator' : bkashMode(process.env), intents: await context.store.list(context.company), localPreview: context.local};
}

export async function linkContext(request: Request, token: unknown) {
  if (!validLinkToken(token)) throw new AccessError(404, 'PAYMENT_LINK_UNAVAILABLE');
  const intent = await publicContext(request).store.byToken(token);
  if (!intent) throw new AccessError(404, 'PAYMENT_LINK_UNAVAILABLE');
  return {...publicIntent(intent), purposeLabel: bkashPurposes[intent.purpose], expired: intent.status !== 'paid' && intent.expiresAt < new Date().toISOString()};
}
export function appOrigin(request: Request): string {
  const configured = process.env.APP_ORIGIN;
  if (configured) return configured.replace(/\/$/, '');
  const host = request.headers.get('host');
  if (process.env.NODE_ENV !== 'production' && host && /^(?:localhost|127\.0\.0\.1):\d+$/.test(host)) return 'http://' + host;
  throw new AccessError(503, 'APP_ORIGIN_NOT_CONFIGURED');
}
/** Create the bKash payment for the intent behind the token and return where to send the customer. */
export async function startCheckout(request: Request, token: unknown, provider: Gateway = gateway()) {
  if (!validLinkToken(token)) throw new AccessError(404, 'PAYMENT_LINK_UNAVAILABLE');
  const {store} = publicContext(request);
  const intent = await store.byToken(token);
  if (!intent) throw new AccessError(404, 'PAYMENT_LINK_UNAVAILABLE');
  if (intent.status === 'paid') throw new AccessError(409, 'PAYMENT_ALREADY_PAID');
  if (intent.status === 'expired') throw new AccessError(410, 'PAYMENT_LINK_EXPIRED');
  if (intent.expiresAt < new Date().toISOString()) {await store.settle(intent.id, {status: 'expired', reason: 'link_expired'}); throw new AccessError(410, 'PAYMENT_LINK_EXPIRED');}
  const callback = new URL('/api/bkash/callback', appOrigin(request));
  callback.searchParams.set('t', token);
  const invoice = 'PL-' + intent.id.replace(/-/g, '').slice(0, 20).toUpperCase();
  let created: CreatedPayment;
  try {created = await provider.createPayment({amountMinor: intent.amountMinor, invoice, payerReference: intent.mobile ?? intent.passportNo ?? 'customer', callbackUrl: callback.href});}
  catch (error) {
    const code = error instanceof BkashProviderError ? error.code : 'BKASH_CREATE_FAILED';
    await store.event(intent.id, 'checkout.failed', {code, providerCode: error instanceof BkashProviderError ? error.providerCode : null});
    console.error('BKASH_CREATE_FAILED', {code, intent: intent.id});
    throw new AccessError(503, code === 'BKASH_ACCESS_DENIED' ? 'BKASH_ACCESS_DENIED' : 'BKASH_UNAVAILABLE');
  }
  await store.checkoutCreated(intent.id, created.paymentId);
  return {bkashUrl: created.bkashUrl, paymentId: created.paymentId};
}

export type CallbackOutcome = {intent: BkashIntent; outcome: 'paid' | 'failed' | 'cancelled' | 'pending'; redirect: string};
/** bKash redirect: ?paymentID=…&status=success|failure|cancel (&t=link token we added). Execute is the authority. */
export async function completeCallback(request: Request, provider: Gateway = gateway()): Promise<CallbackOutcome> {
  const q = new URL(request.url).searchParams;
  const paymentId = q.get('paymentID'), hint = q.get('status'), token = q.get('t');
  if (!validPaymentId(paymentId)) throw new AccessError(400, 'INVALID_CALLBACK');
  const {store, local} = publicContext(request);
  const intent = await store.byPaymentId(paymentId);
  if (!intent) throw new AccessError(404, 'PAYMENT_NOT_FOUND');
  // The token in the callback must be this intent's own; otherwise the customer lands on a neutral result page.
  const ownToken = validLinkToken(token) && (await store.byToken(token))?.id === intent.id ? token : null;
  const redirect = (result: string) => ownToken ? payHref(ownToken) + '?result=' + result : '/pay/result?state=' + result;
  if (intent.status === 'paid') return {intent, outcome: 'paid', redirect: redirect('paid')};
  if (hint === 'cancel' || hint === 'failure') {
    // Confirm with bKash before closing: a stale "cancel" must not override a completed payment.
    let state: ExecutedPayment | null = null;
    try {state = await provider.queryPayment(paymentId);} catch {/* fall back to the hint */}
    if (!state?.completed) {
      const settled = await store.settle(intent.id, {status: hint === 'cancel' ? 'cancelled' : 'failed', reason: 'customer_' + hint});
      return {intent: settled, outcome: hint === 'cancel' ? 'cancelled' : 'failed', redirect: redirect(hint === 'cancel' ? 'cancelled' : 'failed')};
    }
  }
  let executed: ExecutedPayment;
  try {executed = await provider.executePayment(paymentId);}
  catch (error) {
    // Ambiguous: bKash may have completed it. Ask once more before giving up.
    try {executed = await provider.queryPayment(paymentId);}
    catch {
      await store.event(intent.id, 'execute.unknown', {code: error instanceof BkashProviderError ? error.code : 'EXECUTE_FAILED'});
      return {intent, outcome: 'pending', redirect: redirect('pending')};
    }
  }
  if (!executed.completed) {
    if (executed.status === 'Initiated') return {intent, outcome: 'pending', redirect: redirect('pending')};
    const status = executed.status === 'Cancelled' ? 'cancelled' : 'failed';
    const settled = await store.settle(intent.id, {status, reason: executed.providerCode});
    return {intent: settled, outcome: status, redirect: redirect(status)};
  }
  if (executed.amountMinor !== intent.amountMinor) {
    await store.event(intent.id, 'payment.amount_mismatch', {expected: intent.amountMinor, got: executed.amountMinor, trxId: executed.trxId});
    throw new AccessError(409, 'PAYMENT_AMOUNT_MISMATCH');
  }
  const paid = await store.settle(intent.id, {status: 'paid', trxId: executed.trxId, amountMinor: executed.amountMinor, payerReference: executed.payerReference, paidAt: executed.paymentExecuteTime ?? new Date().toISOString()});
  const receipt = await issueReceipt(store, paid, local);
  return {intent: {...paid, receiptRef: receipt ?? paid.receiptRef}, outcome: 'paid', redirect: redirect('paid')};
}

/** The money receipt for a paid intent. Never blocks the settlement: a failure is logged as an event for the operator. */
export async function issueReceipt(store: IntentStore, intent: BkashIntent, local: boolean) {
  if (intent.status !== 'paid' || intent.receiptRef) return intent.receiptRef;
  try {
    if (local) {const voucher = localReceipt(undefined, intent); await store.receiptLinked(intent.id, voucher); return voucher;}
    const admin = getSupabaseAdmin();
    // AL ISLAH legacy ledger: the same columns the money receipt modal writes, already Approved because bKash confirmed the trxID.
    let passportId: number | null = null;
    if (intent.passportNo) {
      const {data} = await admin.from('passport_list').select('id').eq('passport_no', intent.passportNo).limit(1).maybeSingle();
      if (data && Number.isSafeInteger(Number(data.id))) passportId = Number(data.id);
    }
    const voucher = 'BK-' + intent.trxId;
    const {error} = await admin.from('money_receipts').insert({voucher_no: voucher, date: (intent.paidAt ?? new Date().toISOString()).slice(0, 10), passport_id: passportId, passport_name: intent.customerName,
      passport_no: intent.passportNo, method: 'bKash', purpose: bkashPurposes[intent.purpose].en, gross_amount: intent.amountMinor / 100, charge_amount: 0, amount: intent.amountMinor / 100,
      transaction_id: intent.trxId, note: 'Online bKash payment ' + intent.id, attachment_url: null, country: null, status: 'Approved'});
    if (error) throw Error(error.code === '23505' ? 'RECEIPT_EXISTS' : 'RECEIPT_INSERT_FAILED');
    await store.receiptLinked(intent.id, voucher);
    return voucher;
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown';
    await store.event(intent.id, 'receipt.failed', {reason});
    console.error('BKASH_RECEIPT_FAILED', {intent: intent.id, reason});
    return null;
  }
}
/** Staff re-check of an intent still shown as in progress (customer closed the bKash page, callback never arrived). */
export async function refreshIntent(request: Request, id: string, provider: Gateway = gateway()) {
  const context = await staffContext(request);
  const intent = await context.store.byId(context.company, id);
  if (!intent) throw new AccessError(404, 'PAYMENT_NOT_FOUND');
  if (intent.status !== 'checkout_created' || !intent.paymentId) return intent;
  const state = await provider.queryPayment(intent.paymentId);
  if (state.completed) {
    if (state.amountMinor !== intent.amountMinor) throw new AccessError(409, 'PAYMENT_AMOUNT_MISMATCH');
    const paid = await context.store.settle(intent.id, {status: 'paid', trxId: state.trxId, amountMinor: state.amountMinor, payerReference: state.payerReference, paidAt: state.paymentExecuteTime ?? new Date().toISOString()});
    const receipt = await issueReceipt(context.store, paid, context.local);
    return {...paid, receiptRef: receipt ?? paid.receiptRef};
  }
  if (state.status === 'Cancelled' || state.status === 'Failed') return context.store.settle(intent.id, {status: state.status === 'Cancelled' ? 'cancelled' : 'failed', reason: state.providerCode});
  return intent;
}
export {hashToken};
