import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

// Direct bKash Tokenized Checkout (owner, 27 Nov 2026). These tests drive the pure provider parsing, the intent store
// state machine and the full orchestration (create → start → callback → settle → receipt) against the in-process
// simulator, with a disposable SQLite directory standing in for the local preview store.
const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
class AccessError extends Error {constructor(status, code) {super(code); this.status = status; this.code = code;}}
const companies = ['alislah', 'thawabet', 'srp', 'mahmuda', 'ayman'];
function load(path, stubs, extraGlobals = {}) {
  const js = ts.transpileModule(read(path), {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}}).outputText;
  const exports = {};
  vm.runInNewContext(js, {exports, process, Buffer, Uint8Array, Date, Intl, JSON, Number, String, Math, URL, URLSearchParams, AbortSignal, Promise, console, Error, Object, Array, RegExp, setTimeout, fetch, Response, ...extraGlobals, require(name) {
    if (name.startsWith('node:')) return process.getBuiltinModule(name);
    assert.ok(Object.hasOwn(stubs, name), 'Unexpected import ' + name); return stubs[name];
  }});
  return exports;
}
const temp = mkdtempSync(join(tmpdir(), 'pl-bkash-'));
test.after(() => rmSync(temp, {recursive: true, force: true}));
const catalog = {isCompanyId: v => companies.includes(v)};
const model = load('src/lib/bkash/model.ts', {'@/lib/companies/catalog': catalog});
const provider = load('src/lib/bkash/provider.ts', {'./model': model});
const dir = {customerPreviewDirectory: () => temp};
const simulator = load('src/lib/bkash/simulator.ts', {'server-only': {}, '@/lib/medical/customer-order-directory': dir, './provider': provider, './model': model});
const store = load('src/lib/bkash/store.ts', {'server-only': {}, '@/lib/medical/customer-order-directory': dir, '@/lib/security/access': {AccessError}, './model': model});
let previewHost = 'localhost:3000';
const env = {BKASH_MODE: 'simulator', NODE_ENV: 'development', APP_ORIGIN: 'http://localhost:3000'};
const server = load('src/lib/bkash/server.ts', {
  'server-only': {}, '@/lib/medical/foundation': {medicalPreviewEnabled: h => h === previewHost}, '@/lib/security/access': {AccessError, requirePermission: async () => {throw new AccessError(401, 'SIGN_IN_REQUIRED');}},
  '@/lib/supabase/admin': {getSupabaseAdmin: () => {throw Error('NO_ADMIN_IN_TEST');}}, '@/lib/security/preview-write-policy': {previewRuntime: () => false}, '@/lib/companies/catalog': catalog,
  './model': model, './provider': provider, './simulator': simulator, './store': store,
}, {process: {...process, env, getBuiltinModule: process.getBuiltinModule.bind(process)}});
const plain = v => JSON.parse(JSON.stringify(v));
const req = (path, init = {}) => new Request('http://localhost:3000' + path, {headers: {host: 'localhost:3000', ...(init.headers ?? {})}, ...init});

test('amounts: taka text to poisha and back, with the ledger range enforced', () => {
  assert.equal(model.takaToMinor('1500'), 150000); assert.equal(model.takaToMinor('1500.5'), 150050); assert.equal(model.takaToMinor(20000), 2000000);
  assert.equal(model.minorToTaka(150050), '1500.50'); assert.equal(model.minorToTaka(100), '1.00');
  for (const bad of ['0', '0.99', '-5', '1,500', 'abc', '600000']) assert.throws(() => model.takaToMinor(bad), bad);
});
test('staff input is validated and normalised', () => {
  const ok = model.createIntentInput({company: 'alislah', purpose: 'medical', customerName: ' Rahim Uddin ', passportNo: 'a1234567', mobile: '+8801711223344', amount: '20000'});
  assert.deepEqual(plain(ok), {company: 'alislah', purpose: 'medical', customerName: 'Rahim Uddin', passportNo: 'A1234567', mobile: '01711223344', amountMinor: 2000000, note: null});
  assert.throws(() => model.createIntentInput({company: 'alislah', purpose: 'medical', customerName: 'R', amount: '1'}), /CUSTOMER_NAME_REQUIRED/);
  assert.throws(() => model.createIntentInput({company: 'alislah', purpose: 'rent', customerName: 'Rahim', amount: '1'}), /INVALID_PURPOSE/);
  assert.throws(() => model.createIntentInput({company: 'alislah', purpose: 'medical', customerName: 'Rahim', amount: '1', mobile: '0123'}), /INVALID_MOBILE/);
  assert.throws(() => model.createIntentInput({company: 'alislah', purpose: 'medical', customerName: 'Rahim', amount: '1', extra: 1}), /INVALID_INTENT/);
});
test('provider configuration fails closed: no mode, no simulator in production, only bKash origins', () => {
  assert.equal(provider.bkashMode({}), 'off');
  assert.throws(() => provider.bkashCredentials({BKASH_MODE: 'off'}), /BKASH_NOT_CONFIGURED/);
  assert.throws(() => provider.bkashMode({BKASH_MODE: 'simulator', NODE_ENV: 'production'}), /BKASH_SIMULATOR_FORBIDDEN/);
  assert.throws(() => provider.bkashCredentials({BKASH_MODE: 'sandbox', BKASH_APP_KEY: 'k'}), /BKASH_APP_SECRET_MISSING/);
  assert.throws(() => provider.bkashCredentials({BKASH_MODE: 'live', BKASH_BASE_URL: 'https://evil.example/v1.2.0-beta', BKASH_APP_KEY: 'k', BKASH_APP_SECRET: 's', BKASH_USERNAME: 'u', BKASH_PASSWORD: 'p'}), /BKASH_BASE_URL_INVALID/);
  const live = provider.bkashCredentials({BKASH_MODE: 'live', BKASH_APP_KEY: 'k', BKASH_APP_SECRET: 's', BKASH_USERNAME: 'u', BKASH_PASSWORD: 'p'});
  assert.equal(live.baseUrl, 'https://tokenized.pay.bka.sh/v1.2.0-beta');
  assert.throws(() => provider.checkoutUrl('https://attacker.example/pay', 'live'), /BKASH_CHECKOUT_URL_INVALID/);
  assert.equal(provider.checkoutUrl('https://tokenized.pay.bka.sh/?paymentId=TR001', 'live'), 'https://tokenized.pay.bka.sh/?paymentId=TR001');
});
test('provider: grant, create and execute parse the real response shapes and send credentials only in headers', async () => {
  const calls = [];
  const transport = async (url, init) => {
    calls.push({url, headers: init.headers, body: JSON.parse(init.body)});
    const path = new URL(url).pathname;
    const json = o => new Response(JSON.stringify(o), {status: 200, headers: {'content-type': 'application/json'}});
    if (path.endsWith('/token/grant')) return json({statusCode: '0000', statusMessage: 'Successful', id_token: 'TOKEN1', token_type: 'Bearer', expires_in: 3600});
    if (path.endsWith('/checkout/create')) return json({statusCode: '0000', paymentID: 'TR0011AbCdEf', bkashURL: 'https://sandbox.payment.bka.sh/?paymentId=TR0011AbCdEf', amount: '1500.00', currency: 'BDT', intent: 'sale', merchantInvoiceNumber: 'PL-1'});
    if (path.endsWith('/checkout/execute')) return json({statusCode: '0000', paymentID: 'TR0011AbCdEf', trxID: 'AHK12345XY', transactionStatus: 'Completed', amount: '1500.00', currency: 'BDT', merchantInvoiceNumber: 'PL-1', payerReference: '01711223344', paymentExecuteTime: '2026-11-27T10:00:00:000 GMT+0600'});
    return json({statusCode: '2029', statusMessage: 'Duplicate'});
  };
  const credentials = provider.bkashCredentials({BKASH_MODE: 'sandbox', BKASH_APP_KEY: 'APPKEY', BKASH_APP_SECRET: 'APPSECRET', BKASH_USERNAME: 'user', BKASH_PASSWORD: 'pass'});
  const cache = provider.tokenCache(credentials, transport, () => 0);
  const token = await cache.get(); assert.equal(token, 'TOKEN1'); assert.equal(await cache.get(), 'TOKEN1'); assert.equal(calls.length, 1, 'token is cached');
  assert.deepEqual(calls[0].headers.username, 'user'); assert.deepEqual(calls[0].body, {app_key: 'APPKEY', app_secret: 'APPSECRET'});
  const created = await provider.createPayment(credentials, {idToken: token, amountMinor: 150000, invoice: 'PL-1', payerReference: '01711223344', callbackUrl: 'http://localhost:3000/api/bkash/callback'}, transport);
  assert.deepEqual(plain(created), {paymentId: 'TR0011AbCdEf', bkashUrl: 'https://sandbox.payment.bka.sh/?paymentId=TR0011AbCdEf'});
  assert.equal(calls[1].headers.Authorization, 'TOKEN1'); assert.equal(calls[1].headers['X-App-Key'], 'APPKEY'); assert.equal(calls[1].body.amount, '1500.00'); assert.equal(calls[1].body.mode, '0011');
  const executed = await provider.executePayment(credentials, token, 'TR0011AbCdEf', transport);
  assert.equal(executed.completed, true); assert.equal(executed.trxId, 'AHK12345XY'); assert.equal(executed.amountMinor, 150000);
  assert.throws(() => provider.checkoutUrl('https://sandbox.payment.bka.sh/x', 'live'), /BKASH_CHECKOUT_URL_INVALID/, 'a sandbox page is refused in live mode');
});
test('provider: a non-completed execute is reported, never thrown as success', async () => {
  const transport = async () => new Response(JSON.stringify({statusCode: '2056', statusMessage: 'Cancelled', paymentID: 'TR0011AbCdEf', transactionStatus: 'Cancelled'}), {status: 200});
  const credentials = provider.bkashCredentials({BKASH_MODE: 'sandbox', BKASH_APP_KEY: 'k', BKASH_APP_SECRET: 's', BKASH_USERNAME: 'u', BKASH_PASSWORD: 'p'});
  const r = await provider.executePayment(credentials, 't', 'TR0011AbCdEf', transport);
  assert.deepEqual(plain(r), {completed: false, paymentId: 'TR0011AbCdEf', status: 'Cancelled', providerCode: '2056'});
  const denied = async () => new Response('{}', {status: 401});
  await assert.rejects(provider.executePayment(credentials, 't', 'TR0011AbCdEf', denied), e => e.code === 'BKASH_ACCESS_DENIED');
});
test('store: token hash only, state machine, idempotent paid, amount check', async () => {
  const s = store.localIntentStore(join(temp, 'store.sqlite'));
  const {intent, token} = await s.create({company: 'alislah', purpose: 'medical', customerName: 'Karim', passportNo: 'A1234567', mobile: null, amountMinor: 2000000, note: null, createdBy: 'test'});
  assert.match(token, /^[a-f0-9]{64}$/); assert.equal(intent.status, 'created');
  assert.equal((await s.byToken(token)).id, intent.id); assert.equal(await s.byToken('0'.repeat(64)), null);
  const open = await s.checkoutCreated(intent.id, 'TRAAAAAAAA'); assert.equal(open.status, 'checkout_created');
  await assert.rejects(s.settle(intent.id, {status: 'paid', trxId: 'TRX1', amountMinor: 1999900, payerReference: null, paidAt: 'now'}), e => e.code === 'PAYMENT_AMOUNT_MISMATCH');
  const paid = await s.settle(intent.id, {status: 'paid', trxId: 'TRX1', amountMinor: 2000000, payerReference: null, paidAt: 'now'});
  assert.equal(paid.status, 'paid'); assert.equal(paid.trxId, 'TRX1');
  assert.equal((await s.settle(intent.id, {status: 'paid', trxId: 'TRX1', amountMinor: 2000000, payerReference: null, paidAt: 'now'})).status, 'paid', 'same trxID replays');
  await assert.rejects(s.settle(intent.id, {status: 'paid', trxId: 'TRX2', amountMinor: 2000000, payerReference: null, paidAt: 'now'}), e => e.code === 'PAYMENT_ALREADY_SETTLED');
  await assert.rejects(s.settle(intent.id, {status: 'cancelled', reason: null}), e => e.code === 'PAYMENT_ALREADY_SETTLED');
  await assert.rejects(s.checkoutCreated(intent.id, 'TRBBBBBBBB'), e => e.code === 'PAYMENT_CLOSED');
  assert.equal((await s.list('alislah')).length, 1); assert.equal((await s.list('srp')).length, 0, 'company isolation');
});
test('end to end on the simulator: create → link → start → simulated bKash page → callback → paid → receipt', async () => {
  const created = await server.createIntent(req('/api/bkash'), {purpose: 'registration', customerName: 'Nomuna Jatri', passportNo: 'LP1234567', mobile: '01711223344', amount: '1500'});
  assert.equal(created.localPreview, true); assert.match(created.link, /^\/pay\/[a-f0-9]{64}$/);
  const token = created.link.slice(5);
  const ctx = await server.linkContext(req('/api/bkash/link'), token);
  assert.equal(ctx.amountMinor, 150000); assert.equal(ctx.passportMasked, 'LP•••••67'); assert.equal(ctx.status, 'created');
  const started = await server.startCheckout(req('/api/bkash/start'), token);
  assert.match(started.bkashUrl, /^\/pay\/bkash-simulator\/[A-Z0-9]+$/);
  const sim = simulator.bkashSimulator();
  const page = sim.page(started.paymentId); assert.equal(page.amount, '1500.00'); assert.match(page.callbackUrl, /^http:\/\/localhost:3000\/api\/bkash\/callback\?t=[a-f0-9]{64}$/);
  // Customer confirms on the "bKash page"; bKash redirects to our callback with paymentID and status.
  const back = sim.decide(started.paymentId, 'success', '01711223344');
  const result = await server.completeCallback(req(back.replace('http://localhost:3000', '')));
  assert.equal(result.outcome, 'paid'); assert.equal(result.redirect, created.link + '?result=paid'); assert.match(result.intent.trxId, /^[A-Z0-9]{10}$/);
  assert.match(result.intent.receiptRef, /^BK-\d{8}-\d{4}$/, 'a local receipt voucher was issued');
  // Replaying the callback is harmless.
  const again = await server.completeCallback(req(back.replace('http://localhost:3000', '')));
  assert.equal(again.outcome, 'paid'); assert.equal(again.intent.trxId, result.intent.trxId);
  await assert.rejects(server.startCheckout(req('/api/bkash/start'), token), e => e.code === 'PAYMENT_ALREADY_PAID');
  const list = await server.listIntents(req('/api/bkash'));
  assert.equal(list.intents.find(i => i.id === created.intent.id).status, 'paid');
});
test('callback: a cancel hint is confirmed with bKash before the ledger closes; a cancelled intent can be retried', async () => {
  const created = await server.createIntent(req('/api/bkash'), {purpose: 'medical', customerName: 'Second Customer', amount: '250'});
  const token = created.link.slice(5);
  const started = await server.startCheckout(req('/api/bkash/start'), token);
  const back = simulator.bkashSimulator().decide(started.paymentId, 'cancel', null);
  const r = await server.completeCallback(req(back.replace('http://localhost:3000', '')));
  assert.equal(r.outcome, 'cancelled'); assert.equal(r.intent.status, 'cancelled');
  const retried = await server.startCheckout(req('/api/bkash/start'), token);
  assert.notEqual(retried.paymentId, started.paymentId, 'a new bKash payment replaces the cancelled one');
});
test('callback: a forged "success" for a payment the customer never confirmed does not settle', async () => {
  const created = await server.createIntent(req('/api/bkash'), {purpose: 'service', customerName: 'Third Customer', amount: '99'});
  const token = created.link.slice(5);
  const started = await server.startCheckout(req('/api/bkash/start'), token);
  const r = await server.completeCallback(req('/api/bkash/callback?paymentID=' + started.paymentId + '&status=success&t=' + token));
  assert.equal(r.outcome, 'pending'); assert.equal(r.intent.status, 'checkout_created');
  await assert.rejects(server.completeCallback(req('/api/bkash/callback?paymentID=NOPE00000000&status=success')), e => e.code === 'PAYMENT_NOT_FOUND');
  await assert.rejects(server.completeCallback(req('/api/bkash/callback?paymentID=' + started.paymentId + '&status=success', {headers: {host: 'probashlink.com'}})), e => e.code === 'BKASH_NOT_CONFIGURED' || e.message === 'NO_ADMIN_IN_TEST');
});
test('the preview gate is the Medical gate plus BKASH_MODE=simulator; staff actions outside it need a session', async () => {
  assert.equal(server.bkashLocalPreview('localhost:3000'), true);
  assert.equal(server.bkashLocalPreview('probashlink.com'), false);
  await assert.rejects(server.createIntent(req('/api/bkash', {headers: {host: 'probashlink.com'}}), {purpose: 'medical', customerName: 'X Y', amount: '1'}), e => ['SIGN_IN_REQUIRED', 'BKASH_NOT_CONFIGURED'].includes(e.code));
});
