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

// Owner decisions (26–27 Nov 2026, "Saudi Pre-Departure Hub"): official costs are shown as separate
// pass-through lines (the centre's medical fee and the Wafid appointment slip, USD 10 at a fixed
// ৳125 per dollar); PROBASH LINK's own service fee has two tiers; only the slip fee is paid upfront, the
// centre's fee is paid at the centre, and "pay later" applies to the service fee only; an unfit result
// refunds the service fee in full, never the official fees.
export type ServiceTier = 'normal' | 'premium';
export const serviceTiers: readonly ServiceTier[] = ['normal', 'premium'];
export const fixedUsdToBdtMinor = 12_500; // ৳125.00 per USD, fixed for receipts
export const wafidSlipUsd = 10;
export interface CustomerPriceConfiguration {
  version: string;
  estimatedMedicalMinor: number;      // the diagnostic centre's fee, passed through
  estimatedAppointmentMinor: number;  // the Wafid slip, USD 10 at the fixed rate
  serviceFeeMinor: Record<ServiceTier, number>;
}
const proposedPackage: CustomerPriceConfiguration = {
  version: 'medical-local-2', estimatedMedicalMinor: 850_000, estimatedAppointmentMinor: wafidSlipUsd * fixedUsdToBdtMinor,
  serviceFeeMinor: {normal: 300_000, premium: 500_000},
};
export function getCustomerOffer(config: CustomerPriceConfiguration = proposedPackage) {
  const fees = config.serviceFeeMinor;
  if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(config.version) || !fees || typeof fees !== 'object' ||
      Object.keys(fees).length !== serviceTiers.length || serviceTiers.some(tier => !Object.hasOwn(fees, tier)) ||
      ![config.estimatedMedicalMinor, config.estimatedAppointmentMinor, fees.normal, fees.premium]
        .every(value => Number.isSafeInteger(value) && value >= 0) || fees.normal < 1 || fees.premium < fees.normal) {
    throw new Error('Invalid medical price configuration');
  }
  const officialMinor = config.estimatedMedicalMinor + config.estimatedAppointmentMinor;
  const tiers = Object.fromEntries(serviceTiers.map(tier =>
    [tier, {serviceFeeMinor: fees[tier], totalMinor: officialMinor + fees[tier]}])) as Record<ServiceTier, {serviceFeeMinor: number; totalMinor: number}>;
  // packageMinor and grossServiceRevenueMinor describe the normal tier, so existing readers keep a single headline price.
  return {version: config.version, estimatedMedicalMinor: config.estimatedMedicalMinor, estimatedAppointmentMinor: config.estimatedAppointmentMinor,
    serviceFeeMinor: {...fees}, officialMinor, tiers, packageMinor: tiers.normal.totalMinor, grossServiceRevenueMinor: fees.normal,
    slipUsd: wafidSlipUsd, usdToBdtMinor: fixedUsdToBdtMinor, upfront: 'slip_only' as const, payLater: 'service_fee_only' as const, unfitRefund: 'service_fee' as const,
    termsVersion: 'medical-request-local-2' as const, currency: 'BDT' as const, homeAvailable: false as const};
}
export type CustomerOffer = ReturnType<typeof getCustomerOffer>;
/** The accepted price of one order: the offer plus the chosen tier's figures. */
export type PriceSnapshot = CustomerOffer & {tier: ServiceTier; totalMinor: number; upfrontMinor: number; atCentreMinor: number; deferrableMinor: number};
export function priceForTier(offer: CustomerOffer, tier: ServiceTier): PriceSnapshot {
  const chosen = offer.tiers[tier];
  return {...offer, tier, packageMinor: chosen.totalMinor, grossServiceRevenueMinor: chosen.serviceFeeMinor, totalMinor: chosen.totalMinor,
    upfrontMinor: offer.estimatedAppointmentMinor, atCentreMinor: offer.estimatedMedicalMinor, deferrableMinor: chosen.serviceFeeMinor};
}
export interface CustomerOrderInput {
  name: string; mobile: string; division: string; district: string; locality: string;
  service: ServiceChoice; tier: ServiceTier; paymentChoice: PaymentChoice; priceVersion: string; termsAccepted: boolean;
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
const inputFields = ['name','mobile','division','district','locality','service','tier','paymentChoice','priceVersion','termsAccepted'] as const;
function readFields(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new OrderError('invalid_input');
  const row = {...(value as Record<string, unknown>)};
  // The service tier arrived with price version 2; earlier clients and saved drafts mean the normal tier.
  if (!Object.hasOwn(row, 'tier')) row.tier = 'normal';
  if (Object.keys(row).length !== fields.length || fields.some(field => !Object.hasOwn(row, field))) throw new OrderError('invalid_input');
  return row;
}

function validateInput(value: unknown, draft: boolean) {
  const row = readFields(value, draft ? [...inputFields, 'step', 'idempotencyKey'] : inputFields);
  const allowedContact = (key: 'name' | 'mobile') => row[key] === customerDemoContact[key] || (draft && row[key] === '');
  if (!allowedContact('name') || !allowedContact('mobile') || typeof row.termsAccepted !== 'boolean' ||
      (!draft && row.termsAccepted !== true) || (row.paymentChoice !== 'pay_now' && row.paymentChoice !== 'pay_later') ||
      !serviceTiers.includes(row.tier as ServiceTier) ||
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
  return Object.fromEntries([...inputFields, 'step', 'idempotencyKey'].map(field => [field, row[field]])) as unknown as CustomerDraft;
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
