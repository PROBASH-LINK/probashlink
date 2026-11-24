import type {DocumentKind} from './task';
import type {Capability} from './partner-registry';

export const assignmentStates=['awaiting_eligibility','searching','partner_offered','awaiting_confirmation','confirmed','in_progress',
  'declined','confirmation_expired','reassignment_pending','manager_review_required','cancelled','assignment_closed'] as const;
export type AssignmentState=typeof assignmentStates[number];
export type CustomerAssignmentStatus='awaiting_partner'|'awaiting_confirmation'|'partner_confirmed'|'collecting_documents'|'assistance_required'|'assignment_closed'|'cancelled';
export type AssignmentErrorCode='invalid_input'|'forbidden'|'not_found'|'conflict'|'ineligible'|'invalid_transition';
export class AssignmentError extends Error {constructor(readonly code:AssignmentErrorCode){super(code);}}
export function assignmentCheck(condition:unknown,code:AssignmentErrorCode='invalid_input'):asserts condition {if(!condition)throw new AssignmentError(code);}
export type RuleWeights={geography:number;capacity:number;performance:number;reliability:number;quality:number};
export interface AssignmentPolicy {
  version:string;weights:RuleWeights;offerMinutes:number;reminderMinutes:number;taskMinutes:number;escalationMinutes:number;
  cooldownMinutes:number;maxAttempts:number;feeMinor:number;prepaidServices:readonly Capability[];
}
export const localAssignmentPolicy:AssignmentPolicy={
  version:'medical-routing-local-v1',weights:{geography:40,capacity:25,performance:20,reliability:10,quality:5},
  offerMinutes:10,reminderMinutes:5,taskMinutes:1440,escalationMinutes:60,cooldownMinutes:0,maxAttempts:5,
  feeMinor:0,prepaidServices:[],
};
export interface RoutingOrder {
  id:string;organization:string;owner:string;division:string;district:string;upazila:string;service:string;
  capability:Capability|null;contact:{name:string;mobile:string}|null;consented:boolean;cancelled:boolean;paid:boolean;protectedWorkflow?:boolean;
}
export interface RankedCandidate {
  partnerId:string;stage:number;score:number;availableSlots:number;missingMetrics:string[];factors:RuleWeights;
}
export interface AssignmentHistory {state:AssignmentState;reason:string;actor:string;at:string;partnerId:string|null}
export interface ManagerAssignment {
  orderId:string;organization:string;district:string;service:string;state:AssignmentState;reason:string;stage:number|null;
  partnerId:string|null;offerId:string|null;confirmBy:string|null;taskDueAt:string|null;history:AssignmentHistory[];
  candidates:RankedCandidate[];attemptedStages:number[];gap:string|null;ruleVersion:string;
}
export interface PartnerAssignment {
  orderId:string;offerId:string;state:AssignmentState;service:string;district:string;offeredAt:string;confirmBy:string;
  confirmedAt:string|null;taskDueAt:string|null;contact:{name:string;mobile:string}|null;documents:DocumentKind[];payableRef:string|null;
}
