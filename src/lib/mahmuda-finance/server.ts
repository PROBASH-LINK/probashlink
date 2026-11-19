import 'server-only';
import {createHash} from 'node:crypto';
import {companyBusinessService,companyFinanceStorage,readCentralFinanceProof} from '@/lib/companies/business-service';
import {availablePaymentOrigin,companyMerchant} from '@/lib/paid-services/company-merchant';
import {companyFinanceActor} from '@/lib/companies/finance-actor';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {workspaceOrigin} from '@/lib/security/workspace-origin';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {detectFile} from '@/lib/documents/format';
import {merchantRequest, paymentUrl, verifiedPayment, PaymentProviderError, checkoutDefinitelyRejected} from '@/lib/paid-services/provider';
import {financeDocumentBucket, financeDocumentLimit, financeDocumentPath, financeEnvelope, financeObject, financeUuid} from './input';

export function requireFinanceEnabled() {
  if (process.env.MAHMUDA_FINANCE_ENABLED !== 'true' || previewRuntime(process.env) || process.env.VERCEL_ENV === 'preview') throw new AccessError(503, 'MAHMUDA_FINANCE_SETUP_PENDING');
}
export async function financeAccess(request: Request) {
  requireFinanceEnabled();
  return companyFinanceActor('mahmuda', request);
}
export type FinanceActor = Awaited<ReturnType<typeof financeAccess>>;
function rpcFailure(error: {code?: string; message?: string}): never {
  const allowed = /^[A-Z][A-Z0-9_]{2,100}$/;
  const code = allowed.test(error.message || '') ? error.message! : 'MAHMUDA_FINANCE_UNAVAILABLE';
  throw new AccessError(error.code === '42501' ? 403 : error.code === '22023' ? 400 : error.code === 'PT409' || error.code === '23505' ? 409 : 503, code);
}
async function serverRpc(actor: FinanceActor, name: string, input: Record<string, unknown>) {
  if(actor.gatewayRpc){
    const {data,error}=await actor.gatewayRpc(name,input);
    if(error) rpcFailure(error);
    return data;
  }
  const {data, error} = await companyBusinessService(actor.company, name !== 'app_mahmuda_finance_document_read').rpc(name, {...input, p_actor: actor.user.id});
  if (error) rpcFailure(error);
  return data;
}
export async function financeRead(actor: FinanceActor, passportId: string | null) {
  const {data, error} = await actor.client.rpc('app_mahmuda_finance_read', {p_passport_id: passportId});
  if (error) rpcFailure(error);
  if (!financeObject(data) || !financeObject(data.context) || data.context.company !== 'mahmuda' || data.context.userId !== actor.user.id || data.context.isMaster !== actor.isMaster || !Array.isArray(data.passports) || !Array.isArray(data.services)) throw new AccessError(503, 'FINANCE_RESPONSE_NOT_VERIFIED');
  if (!actor.isMaster && ['privateCosts', 'privateProfit', 'privateSummary', 'marketingCosts', 'policyHistory', 'correctionTargets', 'corrections'].some(key => Object.hasOwn(data, key))) throw new AccessError(503, 'FINANCE_PRIVACY_BOUNDARY_FAILED');
  const paymentOrigin=await availablePaymentOrigin(actor.company,'finance');
  return {...data,context:{...data.context,onlinePaymentsEnabled:paymentOrigin!==null,paymentOrigin}};
}
const masterActions = new Set([
  'record_service_cost', 'record_staff_payment', 'record_office_payment', 'record_marketing_cost', 'record_general_expense',
  'approve_manual_payment', 'reject_manual_payment', 'enroll_existing', 'record_refund_exception', 'publish_policy',
  'record_finance_correction', 'approve_service_refund', 'confirm_service_refund', 'cancel_service_refund',
  'confirm_office_remittance', 'reject_office_remittance',
]);
export async function financeCommand(actor: FinanceActor, input: unknown, request: Request) {
  let envelope;
  try { envelope = financeEnvelope(input); } catch (error) { throw new AccessError(400, error instanceof Error ? error.message : 'INVALID_FINANCE_COMMAND'); }
  if (masterActions.has(envelope.action)) {
    const master = await requireMasterOwner(request);
    if (!actor.isMaster || master.user.id !== actor.user.id) throw new AccessError(403, 'MASTER_ACCESS_DENIED');
  }
  const {data, error} = await actor.client.rpc('app_mahmuda_finance_command', {
    p_request_id: envelope.requestId, p_action: envelope.action, p_payload: envelope.payload, p_expected_revision: envelope.expectedRevision,
  });
  if (error) rpcFailure(error);
  if (!financeObject(data) || data.saved !== true) throw new AccessError(503, 'FINANCE_WRITE_NOT_CONFIRMED');
  return data;
}
export async function financeCheckout(actor: FinanceActor, serviceId: string, requestId: string) {
  const {key,origin:paymentOrigin} = await companyMerchant(actor.company,'finance');
  if (!actor.user.email) throw new AccessError(400, 'PAYMENT_EMAIL_REQUIRED');
  const origin = process.env.APP_ORIGIN;
  if (!origin || !/^https?:\/\//.test(origin)) throw new AccessError(503, 'APP_ORIGIN_NOT_CONFIGURED');
  const returnUrl = new URL(actor.isMaster ? '/admin/companies/mahmuda/paid-services' : '/management/companies/mahmuda', actor.isMaster ? workspaceOrigin : origin);
  if (!actor.isMaster) returnUrl.searchParams.set('module', 'paid-services');
  returnUrl.searchParams.set('service_id', serviceId);
  const claim = await serverRpc(actor, 'app_mahmuda_finance_checkout_claim', {p_service_id: serviceId, p_request_id: requestId});
  if (claim?.payment_url || claim?.paymentUrl) return {payment_url: paymentUrl(claim.payment_url || claim.paymentUrl,paymentOrigin)};
  if (claim?.state !== 'claimed' || !financeUuid(claim.nonce) || typeof claim.amount !== 'number' || claim.amount <= 0) throw new AccessError(409, 'CHECKOUT_RECONCILIATION_REQUIRED');
  let contacted = false;
  try {
    const response = await merchantRequest('checkout-v2', key, {full_name: actor.payerName, email: actor.user.email, amount: String(claim.amount), metadata: {request_id: serviceId, company: 'mahmuda', checkout_nonce: claim.nonce}, return_type: 'GET', redirect_url: returnUrl.href, cancel_url: returnUrl.href},fetch,paymentOrigin);
    if (!financeObject(response) || response.status !== true) throw new PaymentProviderError(financeObject(response) && response.status === false ? 'PAYMENT_PROVIDER_REJECTED' : 'INVALID_PROVIDER_RESPONSE');
    const url = paymentUrl(response.payment_url,paymentOrigin);
    contacted = true;
    const current=await financeAccess(actor.request);
    if(current.user.id!==actor.user.id)throw new AccessError(403,'SESSION_CHANGED');
    const saved = await serverRpc(current, 'app_mahmuda_finance_checkout_ready_bound', {p_service_id: serviceId, p_nonce: claim.nonce, p_url: url});
    if (saved !== true && saved?.saved !== true) throw Error('CHECKOUT_LINK_NOT_SAVED');
    return {payment_url: url};
  } catch (error) {
    if (!contacted && checkoutDefinitelyRejected(error)) {
      const current=await financeAccess(actor.request);
      if(current.user.id!==actor.user.id)throw new AccessError(403,'SESSION_CHANGED');
      await serverRpc(current, 'app_mahmuda_finance_checkout_rejected', {p_service_id: serviceId, p_nonce: claim.nonce, p_reason: 'confirmed_provider_rejection'});
      throw new AccessError(503, 'PAYMENT_CHECKOUT_REJECTED');
    }
    // Uncertain provider responses retain the original claim; never create a second charge.
    throw new AccessError(503, 'CHECKOUT_RECONCILIATION_REQUIRED');
  }
}
export async function financeVerify(actor: FinanceActor, serviceId: string, invoiceId: string, request: Request) {
  if (!/^[A-Za-z0-9_-]{5,200}$/.test(invoiceId)) throw new AccessError(400, 'INVALID_PAYMENT_INVOICE');
  const {key,origin:paymentOrigin} = await companyMerchant(actor.company,'finance');
  const binding = await serverRpc(actor, 'app_mahmuda_finance_checkout_binding', {p_service_id: serviceId});
  if (!financeObject(binding) || binding.id !== serviceId || binding.company !== 'mahmuda' || !financeUuid(binding.nonce) || !Number.isFinite(Number(binding.amount)) || Number(binding.amount) <= 0) throw new AccessError(409, 'NO_PAYMENT_CHECKOUT');
  let payment;
  try { payment = verifiedPayment(await merchantRequest('verify-payment', key, {invoice_id: invoiceId},fetch,paymentOrigin), {id: serviceId, company: 'mahmuda', nonce: binding.nonce, amount: Number(binding.amount)}, invoiceId); }
  catch { throw new AccessError(503, 'PAYMENT_VERIFICATION_FAILED'); }
  const current = await financeAccess(request);
  if (current.user.id !== actor.user.id) throw new AccessError(403, 'SESSION_CHANGED');
  if (!payment.completed) {
    await serverRpc(current, 'app_mahmuda_finance_checkout_pending', {p_service_id: serviceId, p_invoice_id: invoiceId});
    return {completed: false};
  }
  const result = await serverRpc(current, 'app_mahmuda_finance_checkout_settle', {p_service_id: serviceId, p_nonce: binding.nonce, p_payment: payment});
  if (!result || result.paymentState !== 'paid') throw new AccessError(503, 'PAYMENT_SETTLEMENT_UNAVAILABLE');
  return {completed: true, service: result};
}
async function inspectDocument(bytes: Uint8Array) {
  if (bytes.length < 8 || bytes.length > financeDocumentLimit) throw new AccessError(400, 'INVALID_DOCUMENT_SIZE');
  const kind = detectFile(bytes);
  if (!kind || !['pdf', 'jpg', 'png'].includes(kind.extension)) throw new AccessError(400, 'DOCUMENT_PDF_JPG_PNG_ONLY');
  try {
    if (kind.extension === 'pdf') {
      const {PDFDocument} = await import('pdf-lib');
      const pdf = await PDFDocument.load(bytes, {ignoreEncryption: false, updateMetadata: false, throwOnInvalidObject: true});
      if (pdf.getPageCount() < 1 || pdf.getPageCount() > 20) throw Error();
    } else {
      const sharp = (await import('sharp')).default;
      const metadata = await sharp(bytes, {limitInputPixels: 24_000_000, failOn: 'error'}).metadata();
      if (!metadata.width || !metadata.height || metadata.width < 16 || metadata.height < 16 || (metadata.pages ?? 1) > 1) throw Error();
      await sharp(bytes, {limitInputPixels: 24_000_000, failOn: 'error'}).resize(1, 1).raw().toBuffer();
    }
  } catch { throw new AccessError(400, 'DOCUMENT_UNREADABLE'); }
  return {...kind, sha256: createHash('sha256').update(bytes).digest('hex')};
}
export async function financeUpload(actor: FinanceActor, serviceId: string, requestId: string, bytes: Uint8Array, request: Request) {
  const file = await inspectDocument(bytes), path = financeDocumentPath(serviceId, requestId, file.extension);
  const record = await serverRpc(actor, 'app_mahmuda_finance_document_reserve', {p_service_id: serviceId, p_request_id: requestId, p_mime: file.mime, p_size: bytes.length, p_sha256: file.sha256, p_kind: 'payment_slip'});
  if (!record || record.id !== requestId || record.path !== path || record.bucket !== financeDocumentBucket || record.sha256 !== file.sha256) throw new AccessError(503, 'DOCUMENT_BINDING_INVALID');
  const storage = companyFinanceStorage(actor.company, true).from(financeDocumentBucket);
  const {error} = await storage.upload(path, bytes, {contentType: file.mime, upsert: false, metadata: {sha256: file.sha256}});
  if (error) {
    const {data: prior, error: readError} = await storage.download(path);
    if (readError || !prior || prior.size !== bytes.length || createHash('sha256').update(new Uint8Array(await prior.arrayBuffer())).digest('hex') !== file.sha256) throw new AccessError(503, 'DOCUMENT_UPLOAD_NOT_CONFIRMED');
  }
  const current = await financeAccess(request);
  if (current.user.id !== actor.user.id) throw new AccessError(403, 'SESSION_CHANGED');
  const result = await serverRpc(current, 'app_mahmuda_finance_document_commit', {p_service_id: serviceId, p_document_id: requestId, p_sha256: file.sha256});
  if (result?.saved !== true) throw new AccessError(503, 'DOCUMENT_COMMIT_NOT_CONFIRMED');
  return {documentRef: requestId, documentId: requestId, serviceId};
}
export async function financeDocument(actor: FinanceActor, serviceId: string, documentId: string) {
  if (process.env.PROBASHLINK_DATABASE_MODE === 'central') return readCentralFinanceProof(actor,serviceId,documentId);
  const record = await serverRpc(actor, 'app_mahmuda_finance_document_read', {p_service_id: serviceId, p_document_id: documentId});
  const extension = record?.mime === 'application/pdf' ? 'pdf' : record?.mime === 'image/png' ? 'png' : record?.mime === 'image/jpeg' ? 'jpg' : null;
  if (!extension || record.bucket !== financeDocumentBucket || record.path !== financeDocumentPath(serviceId, documentId, extension) || !Number.isSafeInteger(record.size) || record.size < 8 || record.size > financeDocumentLimit || typeof record.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(record.sha256)) throw new AccessError(503, 'DOCUMENT_BINDING_INVALID');
  const {data, error} = await companyFinanceStorage(actor.company, false).from(financeDocumentBucket).download(record.path);
  if (error || !data || data.size !== record.size) throw new AccessError(503, 'DOCUMENT_UNAVAILABLE');
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== record.sha256) throw new AccessError(503, 'DOCUMENT_INTEGRITY_FAILED');
  return {bytes, mime: record.mime as string, extension};
}
