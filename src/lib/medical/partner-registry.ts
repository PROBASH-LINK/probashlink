import {partnerDistricts,partnerUpazilas} from './partner-geography';
import type {DocumentKind} from './task';

export const partnerTermsVersion = 'medical-partner-local-1';
export const partnerCapabilities = ['document_collection','center_visit','appointment_assistance','home_service','sample_collection','other_verified'] as const;
export type Capability = typeof partnerCapabilities[number];
export const restrictedPartnerCapabilities: readonly Capability[] = ['home_service','sample_collection','other_verified'];
// The single named additional service in this fixture has no clinical authority.
export const otherFixtureService = 'center_accessibility_assistance' as const;
export type RegistryPermission = 'application' | 'review' | 'approve' | 'registry_read' | 'availability' | 'document_review';
export interface RegistryActor { subject: string; sector: 'medical'; role: 'partner'|'manager'|'master'; permissions: readonly RegistryPermission[] }
export type PartnerState = 'draft'|'submitted'|'under_review'|'information_required'|'verified'|'active'|'unavailable'|'suspended'|'rejected'|'expired';
export const partnerReviewReasons = {
  begin_review:'review_started', request_info:'missing_information', verify_identity:'fixture_identity_checked',
  verify_license:'fixture_license_checked', verify_capabilities:'fixture_service_evidence', verify:'verification_complete',
  approve:'operations_approved', suspend:'operations_hold', reject:'requirements_unmet', resume:'operations_resumed',
  seed_demo_task:'local_task_demo',
} as const;
export type ReviewAction = keyof typeof partnerReviewReasons;
export interface PartnerReviewInput {
  action:ReviewAction; reason:string; expiresOn?:string; capabilities?:Capability[]; evidenceKinds?:Capability[]; feeMinor?:number;
}
export type PartnerErrorCode = 'invalid_input'|'forbidden'|'not_found'|'conflict'|'invalid_transition'|'ineligible';
export class PartnerRegistryError extends Error { constructor(readonly code:PartnerErrorCode) { super(code); } }
export interface PartnerInstitutionFixture {institutionName:string; licenseNumber:string; address:string; contactName:string; mobile:string}
export interface PartnerApplicationInput extends PartnerInstitutionFixture {
  division:string; district:string; upazila:string; localArea:string; coverageDistricts:string[];
  documents:{license:boolean;photo:boolean}; termsVersion:string; consent:boolean; requestedCapabilities:Capability[]; supportingCapabilities?:Capability[];
}
export interface PartnerAvailability {available:boolean;capacity:number;opens:string;closes:string}
export type PartnerSupportCategory = 'general'|'assignment'|'documents'|'payment'|'complaint';
export interface PartnerTaskView {
  id:string; orderId:string; assignedAt:string; completedAt:string|null; confirmedAt:string|null; deadlineAt:string|null; status:'awaiting_confirmation'|'pending_documents'|'complete';
  documents:DocumentKind[]; payableRef:string|null; feeMinor:number;
}
export interface PartnerProfile extends PartnerApplicationInput {
  id:string; partnerId:string|null; state:PartnerState; revision:number; appliedAt:string|null; consentedAt:string|null;
  verification:{identity:boolean; license:boolean; expiresOn:string|null};
  capabilities:Capability[]; availability:PartnerAvailability; tasks:PartnerTaskView[];
  support:{id:string; category:PartnerSupportCategory; status:'open'; createdAt:string}[];
  reviews:{action:ReviewAction;reason:string;reviewer:string;evidenceRef:string|null;at:string}[];
}

export function partnerFixtureArea(district:string) {
  const choices=Object.hasOwn(partnerUpazilas,district)?partnerUpazilas[district]:[];
  const upazila=choices.find(name=>name==='সাভার') ?? choices[0] ?? '';
  return {upazila,localArea:'নমুনা সেবা এলাকা'};
}
export function exactFields(value:unknown, keys:readonly string[]): value is Record<string,unknown> {
  return !!value && typeof value==='object' && !Array.isArray(value) && Object.keys(value).length===keys.length &&
    keys.every(k=>Object.hasOwn(value,k));
}
export function ensure(condition:unknown, code:PartnerErrorCode='invalid_input'): asserts condition {
  if (!condition) throw new PartnerRegistryError(code);
}
function stringSet(value:unknown, allowed:readonly string[], min:number): value is string[] {
  return Array.isArray(value) && value.length>=min && value.length<=allowed.length && new Set(value).size===value.length &&
    value.every(v=>typeof v==='string' && allowed.includes(v));
}
export function validatePartnerInput(input:unknown, fixture:PartnerInstitutionFixture, draft:boolean):PartnerApplicationInput {
  const keys=[...Object.keys(fixture),'division','district','upazila','localArea','coverageDistricts','documents','termsVersion','consent','requestedCapabilities'];
  if(input && typeof input==='object' && Object.hasOwn(input,'supportingCapabilities'))keys.push('supportingCapabilities');
  ensure(exactFields(input,keys));
  ensure(Object.entries(fixture).every(([k,v])=>input[k]===v));
  ensure(typeof input.district==='string' && partnerDistricts.some(g=>g.division===input.division && g.district===input.district));
  const area=partnerFixtureArea(input.district);
  ensure(typeof input.upazila==='string' && partnerUpazilas[input.district]?.includes(input.upazila) && input.localArea===area.localArea);
  ensure(stringSet(input.coverageDistricts, partnerDistricts.map(g=>g.district),1) && input.coverageDistricts.includes(input.district));
  const requested=input.requestedCapabilities;
  ensure(stringSet(requested,partnerCapabilities,draft?0:1));
  const supporting=input.supportingCapabilities===undefined?[]:input.supportingCapabilities;
  ensure(stringSet(supporting,restrictedPartnerCapabilities,0) && supporting.every(cap=>requested.includes(cap)));
  ensure(exactFields(input.documents,['license','photo']) && typeof input.documents.license==='boolean' && typeof input.documents.photo==='boolean');
  ensure(input.termsVersion===partnerTermsVersion && typeof input.consent==='boolean');
  if (!draft) ensure(input.consent && input.documents.license && input.documents.photo);
  return {...input,coverageDistricts:[...input.coverageDistricts].sort(),requestedCapabilities:[...requested].sort(),supportingCapabilities:[...supporting].sort()} as unknown as PartnerApplicationInput;
}
export function validateAvailability(input:unknown):PartnerAvailability {
  ensure(exactFields(input,['available','capacity','opens','closes']));
  ensure(typeof input.available==='boolean' && typeof input.capacity==='number' && Number.isSafeInteger(input.capacity) &&
    input.capacity>=0 && input.capacity<=10_000 && (!input.available || input.capacity>0));
  const hm = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  ensure(typeof input.opens==='string' && hm.test(input.opens) && typeof input.closes==='string' &&
    (input.closes==='24:00' || hm.test(input.closes)) && input.opens!==input.closes);
  return {available:input.available,capacity:input.capacity,opens:input.opens,closes:input.closes};
}
export function licenseCurrent(profile:PartnerProfile, now:number):boolean {
  if (!profile.verification.license || !profile.verification.expiresOn) return false;
  // A date-only license remains valid through the end of its Bangladesh calendar day.
  return now < Date.parse(profile.verification.expiresOn+'T00:00:00+06:00') + 86_400_000;
}
export function partnerEffectiveState(profile:PartnerProfile,now:number):PartnerState {
  if (['verified','active','unavailable'].includes(profile.state) && !licenseCurrent(profile,now)) return 'expired';
  return profile.state;
}
export function partnerAssignable(profile:PartnerProfile, capability:Capability, district:string, requiredUnits=1, now=Date.now(), otherService?:string) {
  const a=profile.availability;
  if ((capability==='other_verified'&&otherService!==otherFixtureService) || partnerEffectiveState(profile,now)!=='active' || !profile.partnerId || !profile.verification.identity || !a.available ||
      !profile.capabilities.includes(capability) || !profile.coverageDistricts.includes(district) ||
      !Number.isSafeInteger(requiredUnits) || requiredUnits<1 || a.capacity-profile.tasks.filter(t=>t.status!=='complete').length<requiredUnits) return false;
  const localTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
  return a.opens<a.closes ? a.opens<=localTime && localTime<a.closes : localTime>=a.opens || localTime<a.closes;
}
export const partnerNoticeKinds=['application_received','information_required','application_approved','application_rejected',
  'license_expiry_reminder','new_task','confirmation_deadline','document_rejection','task_complete','payable_status','manager_escalation'] as const;
export type PartnerNoticeKind=typeof partnerNoticeKinds[number];
export function partnerNotice(applicationId:string,sourceEventId:string,kind:PartnerNoticeKind){
  ensure(/^APP-[\w-]+$/.test(applicationId) && /^[\w:-]{1,150}$/.test(sourceEventId) && partnerNoticeKinds.includes(kind));
  return {key:JSON.stringify([applicationId,sourceEventId,kind]),applicationId,sourceEventId,kind,
    channel:'official_meta_whatsapp' as const,status:'local_only' as const,portalPath:'/medical/partners/dashboard'};
}

export function partnerQualityEvidence(profile:PartnerProfile) {
  const tasks=profile.tasks;
  const completed=tasks.filter(t=>t.status==='complete' && t.completedAt && t.deadlineAt);
  return {
    assigned:tasks.length, confirmed:tasks.filter(t=>t.confirmedAt).length, completed:completed.length,
    metDeadline:completed.filter(t=>Date.parse(t.completedAt!)<=Date.parse(t.deadlineAt!)).length,
    openComplaints:profile.support.filter(s=>s.category==='complaint'&&s.status==='open').length,
    // This fixture auto-validates known document samples. It cannot measure a real rejection rate.
    verifiedRejectionRate:null, verifiedServiceRating:null,
  };
}
