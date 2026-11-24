import type { AssignmentState } from '@/lib/medical/assignment-types';
import { partnerDistricts } from '@/lib/medical/partner-geography';
import { bnNumber, capabilityNames } from './partner-api';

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
