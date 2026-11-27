import type { AssignmentState } from '@/lib/medical/assignment-types';
import type { Capability, PartnerProfile } from '@/lib/medical/partner-registry';
import type { MedicalLanguage } from '@/lib/medical/ui-preferences';
import { partnerDistricts } from '@/lib/medical/partner-geography';
import { bnNumber, capabilityNames, errorText, PartnerApiError, stateNames } from './partner-api';

export const assignmentNames: Record<AssignmentState, string> = {
  awaiting_eligibility: 'যোগ্যতা যাচাইয়ের অপেক্ষায়', searching: 'উপযুক্ত পার্টনার খোঁজা হচ্ছে',
  partner_offered: 'কাজের প্রস্তাব দেওয়া হয়েছে', awaiting_confirmation: 'পার্টনারের নিশ্চিতকরণের অপেক্ষায়',
  confirmed: 'পার্টনার নিশ্চিত করেছেন', in_progress: 'নথি সংগ্রহ চলছে', declined: 'পার্টনার প্রস্তাব ফিরিয়েছেন',
  confirmation_expired: 'প্রস্তাবের মেয়াদ শেষ', reassignment_pending: 'পুনরায় বরাদ্দের অপেক্ষায়',
  manager_review_required: 'ম্যানেজারের পর্যালোচনা প্রয়োজন', cancelled: 'অর্ডার বাতিল', assignment_closed: 'নথি সংগ্রহ সম্পন্ন',
};
const reasons: Record<string, string> = {
  order_ineligible: 'অর্ডারের প্রয়োজনীয় তথ্য বা যোগ্যতা অসম্পূর্ণ', search_started: 'যোগ্য প্রতিষ্ঠান খোঁজা শুরু হয়েছে',
  eligible_partner_selected: 'নির্ধারিত ধাপে যোগ্য পার্টনার বাছাই হয়েছে', awaiting_partner_confirmation: 'প্রস্তাব পাঠানোর পর উত্তরের অপেক্ষা',
  partner_confirmed: 'পার্টনার দায়িত্ব গ্রহণ করেছেন', unavailable: 'নির্ধারিত সময়ে পাওয়া যাবে না',
  cannot_deliver: 'চাহিদা অনুযায়ী সেবা দেওয়া সম্ভব নয়', capacity_changed: 'কাজ নেওয়ার সক্ষমতা বদলেছে',
  confirmation_timeout: 'নিশ্চিতকরণের সময় পেরিয়েছে', partner_ineligible: 'পার্টনারের যোগ্যতা বা অনুমোদন বদলেছে',
  cooldown: 'পরবর্তী চেষ্টার সময় এখনও হয়নি', no_eligible_partner: 'সেবা দেওয়ার মতো যোগ্য পার্টনার পাওয়া যায়নি',
  attempt_limit: 'বরাদ্দের অনুমোদিত চেষ্টার সীমা শেষ', safe_handoff_required: 'চলমান কাজ নিরাপদে হস্তান্তরের পর্যালোচনা প্রয়োজন',
  task_overdue: 'নথি সংগ্রহের সময়সীমা পেরিয়েছে', documents_started: 'নথি সংগ্রহ শুরু হয়েছে',
  documents_verified: 'প্রয়োজনীয় নথি যাচাই হয়েছে', order_cancelled: 'মূল অর্ডার বাতিল হয়েছে',
  verified_conditions_changed: 'যাচাই করে সেবা দেওয়ার পরিস্থিতিতে পরিবর্তন পাওয়া গেছে',
  reviewed_eligible_partner: 'যোগ্যতা যাচাই করে এই পার্টনার বেছে নেওয়া হয়েছে',
};
const gaps: Record<string, string> = {
  capacity_gap: 'কাজ নেওয়ার সক্ষমতা কম', coverage_gap: 'যোগ্য সেবা প্রদানকারী পাওয়া যায়নি',
  repeated_failure: 'বারবার বরাদ্দ ব্যর্থ হয়েছে', handoff_review: 'চলমান কাজের নিরাপদ হস্তান্তর প্রয়োজন',
};
export const metricNames: Record<string, string> = {
  geography: 'ভৌগোলিক অবস্থান', capacity: 'কাজ নেওয়ার সক্ষমতা', performance: 'সময়ে কাজ শেষ',
  reliability: 'প্রস্তাবে উত্তর দেওয়ার হার', quality: 'সেবার মান',
};
const stages = ['উপজেলা', 'একই জেলা', 'প্রতিবেশী জেলা', 'একই বিভাগ', 'প্রতিবেশী বিভাগ', 'দেশব্যাপী'];
export const stageName = (n: number) => stages[n - 1] ? `ধাপ ${bnNumber(n)} · ${stages[n - 1]}` : 'ধাপ অনির্ধারিত';
export const reasonName = (code: string) => reasons[code] ?? 'অন্য নথিভুক্ত কারণ';
export const gapName = (code: string) => gaps[code] ?? 'সেবার ঘাটতি পর্যালোচনা প্রয়োজন';
export const districtName = (name: string) => partnerDistricts.find(row => row.district === name)?.districtBn ?? name;
export const serviceName = (name: string) => name === 'home_request' ? 'বাসায় সেবার অনুরোধ' :
  capabilityNames[name as keyof typeof capabilityNames] ?? 'অন্যান্য সেবা';

// English counterparts. The Bengali exports above are unchanged; each accessor below
// returns the Bengali text for 'bn' and the English text for 'en'.
const assignmentNamesEn: Record<AssignmentState, string> = {
  awaiting_eligibility: 'Awaiting eligibility check', searching: 'Searching for a suitable partner',
  partner_offered: 'Work offered to partner', awaiting_confirmation: 'Awaiting partner confirmation',
  confirmed: 'Confirmed by partner', in_progress: 'Document collection in progress', declined: 'Partner declined the offer',
  confirmation_expired: 'Offer expired', reassignment_pending: 'Awaiting reassignment',
  manager_review_required: 'Manager review required', cancelled: 'Order cancelled', assignment_closed: 'Document collection complete',
};
const reasonsEn: Record<string, string> = {
  order_ineligible: 'Required order details or eligibility are incomplete', search_started: 'Search for eligible institutions has started',
  eligible_partner_selected: 'Eligible partner selected at the set stage', awaiting_partner_confirmation: 'Waiting for a reply after the offer was sent',
  partner_confirmed: 'Partner has accepted the work', unavailable: 'Not available at the required time',
  cannot_deliver: 'Cannot provide the service as requested', capacity_changed: 'Capacity to take work has changed',
  confirmation_timeout: 'Confirmation time has passed', partner_ineligible: 'Partner eligibility or approval has changed',
  cooldown: 'The next attempt is not yet due', no_eligible_partner: 'No eligible partner was found to provide the service',
  attempt_limit: 'Permitted assignment attempts used up', safe_handoff_required: 'Safe handoff of ongoing work needs review',
  task_overdue: 'Document collection deadline has passed', documents_started: 'Document collection has started',
  documents_verified: 'Required documents have been verified', order_cancelled: 'The original order was cancelled',
  verified_conditions_changed: 'Verified conditions for providing the service have changed',
  reviewed_eligible_partner: 'This partner was chosen after an eligibility check',
};
const gapsEn: Record<string, string> = {
  capacity_gap: 'Low capacity to take work', coverage_gap: 'No eligible service provider found',
  repeated_failure: 'Assignment has failed repeatedly', handoff_review: 'Ongoing work needs a safe handoff',
};
const metricNamesEn: Record<string, string> = {
  geography: 'Geographic location', capacity: 'Capacity to take work', performance: 'On-time completion',
  reliability: 'Offer response rate', quality: 'Service quality',
};
const stagesEn = ['Upazila', 'Same district', 'Neighbouring district', 'Same division', 'Neighbouring division', 'Nationwide'];
const capabilityNamesEn: Record<Capability, string> = {
  document_collection: 'Document collection', center_visit: 'Coordination at diagnostic center', appointment_assistance: 'Appointment assistance',
  home_service: 'Approved home service', sample_collection: 'Approved sample collection', other_verified: 'Center access assistance',
};
const stateNamesEn: Record<PartnerProfile['state'], string> = {
  draft: 'Draft', submitted: 'Application submitted', under_review: 'Under review', information_required: 'More information required',
  verified: 'Verified', active: 'Approved and active', unavailable: 'Temporarily unavailable', suspended: 'Temporarily suspended',
  rejected: 'Rejected', expired: 'Expired',
};
const bn = (lang: MedicalLanguage) => lang === 'bn';
export const assignmentLabel = (state: AssignmentState, lang: MedicalLanguage) => bn(lang) ? assignmentNames[state] : assignmentNamesEn[state];
export const metricLabel = (key: string, lang: MedicalLanguage) => bn(lang) ? metricNames[key] ?? 'অন্যান্য' : metricNamesEn[key] ?? 'Other';
export const stageLabel = (n: number, lang: MedicalLanguage) => bn(lang) ? stageName(n) :
  stagesEn[n - 1] ? `Stage ${formatNumber(n, lang)} · ${stagesEn[n - 1]}` : 'Stage not set';
export const reasonLabel = (code: string, lang: MedicalLanguage) => bn(lang) ? reasonName(code) : reasonsEn[code] ?? 'Other recorded reason';
export const gapLabel = (code: string, lang: MedicalLanguage) => bn(lang) ? gapName(code) : gapsEn[code] ?? 'Service gap needs review';
/** District names are stored in English; Bengali shows the localized name. */
export const districtLabel = (name: string, lang: MedicalLanguage) => bn(lang) ? districtName(name) : name;
export const serviceLabel = (name: string, lang: MedicalLanguage) => bn(lang) ? serviceName(name) :
  name === 'home_request' ? 'Home service request' : capabilityNamesEn[name as Capability] ?? 'Other services';
export const capabilityLabel = (capability: Capability, lang: MedicalLanguage) => bn(lang) ? capabilityNames[capability] : capabilityNamesEn[capability];
export const partnerStateLabel = (state: PartnerProfile['state'], lang: MedicalLanguage) => bn(lang) ? stateNames[state] : stateNamesEn[state];
export const partnerStateOptions = (lang: MedicalLanguage) => Object.keys(stateNamesEn).map(key => [key, partnerStateLabel(key as PartnerProfile['state'], lang)] as const);
export const formatNumber = (value: number, lang: MedicalLanguage) => new Intl.NumberFormat(bn(lang) ? 'bn-BD' : 'en-GB').format(value);
export const formatDateTime = (iso: string, lang: MedicalLanguage) =>
  new Intl.DateTimeFormat(bn(lang) ? 'bn-BD' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' }).format(new Date(iso));
export const divisionLabel = (division: string, divisionBn: string, lang: MedicalLanguage) => bn(lang) ? divisionBn : division;
export function errorLabel(error: unknown, lang: MedicalLanguage) {
  if (bn(lang)) return errorText(error);
  if (!(error instanceof PartnerApiError)) return 'No connection. When the connection returns, try again with the same details.';
  if (error.status === 401) return 'Your session has expired or the sign-in details did not match. Sign in again.';
  if (error.status === 403) return 'The current session does not have permission for this action.';
  if (error.status === 429) return 'Too many attempts in a row. Try again shortly.';
  if (error.status === 409) return 'The status of this application or task has changed. Review the latest information and try again.';
  if (error.status === 400 || error.status === 422) return 'Check the sample details, service permissions and required evidence again.';
  return 'The request could not be completed. Try again.';
}
