import type {DocumentKind, DocumentSource} from './task';

export type DocumentState='missing'|'uploading'|'uploaded'|'quarantined'|'validation_pending'|'verification_pending'|'verified'|'rejected'|'replacement_required'|'superseded';
export type CustomerDocumentProgress='not_started'|'collecting'|'review_pending'|'correction_required'|'complete'|'adjustment_review';
export const documentReviewReasons={
  verify:['fixture_checks_completed'],reject:['wrong_document','unreadable','wrong_page','face_not_visible','invalid_capture'],
  replace:['wrong_document','unreadable','wrong_page','face_not_visible','invalid_capture','correction_requested'],
  escalate:['security_concern','consistency_uncertain','repeated_failure'],
} as const;
export type DocumentDecision=keyof typeof documentReviewReasons;
export type DocumentReadPurpose='own_submission'|'document_review';
export type DocumentErrorCode='invalid_input'|'forbidden'|'not_found'|'conflict'|'revision_conflict'|'capture_expired'|'invalid_transition'|'access_expired';
export class DocumentError extends Error {constructor(readonly code:DocumentErrorCode){super(code);}}
export function documentCheck(condition:unknown,code:DocumentErrorCode='invalid_input'):asserts condition{if(!condition)throw new DocumentError(code);}
export interface DocumentSlot {
  kind:DocumentKind;revision:number;status:DocumentState;reason:string|null;uploadedAt:string|null;evidenceRef:string|null;
  source?:DocumentSource;
  checks?:{width?:number;height?:number;pages?:number;qualityFlags:string[];scan:'local_rules_only'};
}
export interface DocumentTaskView {
  orderId:string;offerId:string;taskId:string;state:Exclude<CustomerDocumentProgress,'not_started'>|'unavailable';
  dueAt:string|null;payableRef:string|null;slots:DocumentSlot[];overdue:boolean;
}
