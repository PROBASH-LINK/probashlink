/** Only public request validation lives here. Supplier costs and margins stay on the server. */
export const financeDocumentLimit = 5 * 1024 * 1024;
export const financeDocumentBucket = 'mahmuda-finance-documents';
export function financeUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
}
export function financePassportId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{0,17}$/.test(value);
}
export function financeObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}
export function financeEnvelope(value: unknown) {
  if (!financeObject(value) || Object.keys(value).some(key => !['requestId', 'action', 'payload', 'expectedRevision'].includes(key)) || !financeUuid(value.requestId) || typeof value.action !== 'string' || !/^[a-z_]{3,60}$/.test(value.action) || !financeObject(value.payload)) throw Error('INVALID_FINANCE_COMMAND');
  if (value.expectedRevision !== undefined && value.expectedRevision !== null && (!Number.isSafeInteger(value.expectedRevision) || Number(value.expectedRevision) < 0)) throw Error('INVALID_FINANCE_REVISION');
  if (['actor', 'actorId', 'userId', 'isMaster', 'role', 'company'].some(key => Object.hasOwn(value.payload as object, key))) throw Error('ACTOR_FIELDS_FORBIDDEN');
  return {requestId: value.requestId, action: value.action, payload: value.payload, expectedRevision: value.expectedRevision ?? null};
}
export function financeDocumentPath(serviceId: string, requestId: string, extension: string) {
  if (!financeUuid(serviceId) || !financeUuid(requestId) || !['pdf', 'jpg', 'png'].includes(extension)) throw Error('INVALID_DOCUMENT_BINDING');
  return `mahmuda/${serviceId.toLowerCase()}/${requestId.toLowerCase()}.${extension}`;
}
