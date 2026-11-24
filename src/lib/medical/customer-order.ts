import type { CustomerDocumentProgress } from './document-types';
import type { CustomerAssignmentStatus } from './assignment-types';
import {geographicAssignmentSequence} from './integrations';

// Public catalogue and DTOs for the synthetic local portal. Monetary values are
// integer poisha. The deployed price and service availability need verified configuration.
export const customerDemoContact = {name: 'নমুনা গ্রাহক', mobile: '01000000000'} as const;
export const customerDemoLocations = [
  {division: 'ঢাকা', district: 'ঢাকা', locality: 'সাভার'},
  {division: 'ঢাকা', district: 'গাজীপুর', locality: 'কালিয়াকৈর'},
] as const;
export const customerDemoLocation = customerDemoLocations[0];
export type ServiceChoice = 'center_visit' | 'home_request';
export type PaymentChoice = 'pay_now' | 'pay_later';
export type SupportCategory = 'general' | 'information' | 'payment' | 'delay' | 'partner';
export const supportCategories: readonly SupportCategory[] = ['general', 'information', 'payment', 'delay', 'partner'];
export type CustomerOwner = Readonly<{subject: string; organization: string}>;

export interface CustomerPriceConfiguration {
  version: string;
  packageMinor: number;
  estimatedMedicalMinor: number;
  estimatedAppointmentMinor: number;
}
const proposedPackage: CustomerPriceConfiguration = {
  version: 'medical-local-1', packageMinor: 2_000_000, estimatedMedicalMinor: 850_000, estimatedAppointmentMinor: 150_000,
};
export function getCustomerOffer(config: CustomerPriceConfiguration = proposedPackage) {
  if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(config.version) ||
      ![config.packageMinor, config.estimatedMedicalMinor, config.estimatedAppointmentMinor]
        .every(value => Number.isSafeInteger(value) && value >= 0) || config.packageMinor < 1 ||
      config.packageMinor < config.estimatedMedicalMinor + config.estimatedAppointmentMinor) {
    throw new Error('Invalid medical price configuration');
  }
  return {...config, termsVersion: 'medical-request-local-1' as const, currency: 'BDT' as const, homeAvailable: false as const,
    grossServiceRevenueMinor: config.packageMinor - config.estimatedMedicalMinor - config.estimatedAppointmentMinor};
}
export type CustomerOffer = ReturnType<typeof getCustomerOffer>;
export type PriceSnapshot = CustomerOffer & {totalMinor: number};
export interface CustomerOrderInput {
  name: string; mobile: string; division: string; district: string; locality: string;
  service: ServiceChoice; paymentChoice: PaymentChoice; priceVersion: string; termsAccepted: boolean;
}
export interface CustomerDraft extends Omit<CustomerOrderInput, 'service'> {
  step: 1 | 2 | 3; service: ServiceChoice | null; idempotencyKey: string;
}
export interface CustomerSupport {
  id: string; orderId: string | null; category: SupportCategory; status: 'open'; createdAt: string;
}
export interface CustomerOrderView extends Omit<CustomerOrderInput, 'termsAccepted' | 'priceVersion'> {
  id: string; createdAt: string; updatedAt: string; price: PriceSnapshot;
  terms: {version: string; acceptedAt: string}; assignmentEligibility: 'eligible_for_search';
  paymentStatus: 'pending' | 'verified'; assignmentStatus: 'awaiting_partner';
  assignmentProgress?: CustomerAssignmentStatus;
  collectionProgress?: CustomerDocumentProgress;
  documentStatus: 'not_started'; appointmentStatus: 'not_booked'; clinicalStatus: 'not_started';
  support: CustomerSupport[];
}
export type OrderErrorCode = 'invalid_input' | 'unavailable' | 'price_changed' | 'retry_conflict' | 'not_found';
export class OrderError extends Error {
  constructor(readonly code: OrderErrorCode) { super(code); }
}
export function validRequestKey(key: unknown): key is string {
  return typeof key === 'string' && /^[a-zA-Z0-9_-]{8,100}$/.test(key);
}
const inputFields = ['name','mobile','division','district','locality','service','paymentChoice','priceVersion','termsAccepted'] as const;
function readFields(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new OrderError('invalid_input');
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== fields.length || fields.some(field => !Object.hasOwn(row, field))) throw new OrderError('invalid_input');
  return row;
}

function validateInput(value: unknown, draft: boolean) {
  const row = readFields(value, draft ? [...inputFields, 'step', 'idempotencyKey'] : inputFields);
  const allowedContact = (key: 'name' | 'mobile') => row[key] === customerDemoContact[key] || (draft && row[key] === '');
  if (!allowedContact('name') || !allowedContact('mobile') || typeof row.termsAccepted !== 'boolean' ||
      (!draft && row.termsAccepted !== true) || (row.paymentChoice !== 'pay_now' && row.paymentChoice !== 'pay_later') ||
      !(row.service === 'center_visit' || row.service === 'home_request' || (draft && row.service === null)) ||
      typeof row.priceVersion !== 'string' || !/^[a-zA-Z0-9_.-]{1,64}$/.test(row.priceVersion)) throw new OrderError('invalid_input');
  // Partial drafts can omit a location field. Every nonempty combination
  // still must be a known local fixture so the preview never retains real PII.
  if (!customerDemoLocations.some(location => (['division','district','locality'] as const)
    .every(key => row[key] === location[key] || (draft && row[key] === '')))) throw new OrderError('invalid_input');
  return row;
}
export function validateOrderInput(value: unknown): CustomerOrderInput {
  const row = validateInput(value, false);
  // Canonical field order makes retry fingerprints independent of request key order.
  return Object.fromEntries(inputFields.map(field => [field, row[field]])) as unknown as CustomerOrderInput;
}
export function validateCustomerDraft(value: unknown): CustomerDraft {
  const row = validateInput(value, true);
  if (![1,2,3].includes(Number(row.step)) || typeof row.step !== 'number' || !validRequestKey(row.idempotencyKey)) {
    throw new OrderError('invalid_input');
  }
  return row as unknown as CustomerDraft;
}

// Becoming eligible for a search does not promise that a partner has been
// found. An outstanding customer payment is independent of these prerequisites.
export function assignmentSearchPlan(order: Pick<CustomerOrderView, 'service' | 'terms' | 'division' | 'district' | 'locality'>) {
  const locationVerified = customerDemoLocations.some(location => location.division === order.division &&
    location.district === order.district && location.locality === order.locality);
  if (order.service !== 'center_visit' || !order.terms?.version || !Number.isFinite(Date.parse(order.terms.acceptedAt)) ||
      !locationVerified) return {eligible: false as const, tiers: [] as const};
  return {eligible: true as const, tiers: geographicAssignmentSequence};
}

export function eligibleAssignmentCandidate(order: Parameters<typeof assignmentSearchPlan>[0], candidate: {
  verified: boolean; active: boolean; available: boolean; supportsCenterVisit: boolean; deliveryFeasible: boolean;
}): boolean {
  return assignmentSearchPlan(order).eligible && candidate.verified === true && candidate.active === true &&
    candidate.available === true && candidate.supportsCenterVisit === true && candidate.deliveryFeasible === true;
}
