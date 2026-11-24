export type CommunicationRole = 'marketing'|'manager'|'master';
export type CommunicationActor = Readonly<{subject:string;organization:string;sector:'medical';role:CommunicationRole}>;
export type CommunicationSection = 'routing'|'automation'|'complaints';
export type MessageStatus = 'queued'|'retry'|'held'|'accepted'|'delivered'|'read'|'failed';
export type ComplaintState = 'open'|'claimed'|'awaiting_customer'|'escalated'|'closed';
export type NoticeKind = keyof typeof noticeContracts;
export const noticeContracts = {
  customer_inquiry:'customer', customer_followup:'customer', partner_recruitment:'partner',
  order_confirmed:'customer', payment_reminder:'customer', payment_verified:'customer', money_receipt_available:'customer',
  payment_refunded:'customer', balance_adjusted:'customer', partner_application:'partner', partner_approval:'partner',
  new_assignment_offer:'partner', assignment_confirmed:'partner', document_progress:'customer',
  document_task_started:'partner', missing_document_reminder:'partner', document_correction_required:'partner',
  document_collection_completed:'partner', partner_payable_eligibility:'partner', customer_support:'customer',
  complaint_escalation:'manager', manager_escalation:'manager',
} as const;
export const deferredNotices = ['medical_processing','result_available'] as const;
export function noticeTemplate(event: NoticeKind) {
  const category: 'marketing'|'utility'=event==='customer_followup'||event==='partner_recruitment'?'marketing':'utility';
  return {
    event, name:'fixture_medical_'+event, language:'bn' as const, category,
    version:1, approval:event==='partner_recruitment'?'draft' as const:'simulated_approved' as const,
    providerApproval:'unverified' as const, variables:['portalPath'], consent:category==='marketing'?'marketing' as const:'service' as const,
  };
}
export const noticeTemplates=Object.keys(noticeContracts).map(kind=>noticeTemplate(kind as NoticeKind));
export const customerPortal='/medical/customer';
export const partnerPortal='/medical/partners/dashboard';
export const managerPortal='/medical/partners/manager';
export const noticePath=(event:NoticeKind)=>noticeContracts[event]==='partner'?partnerPortal:noticeContracts[event]==='manager'?managerPortal:customerPortal;
export class CommunicationError extends Error {constructor(readonly code:string, readonly status:number){super(code);}}
export function communicationCheck(value:unknown,code='invalid_input',status=400):asserts value{if(!value)throw new CommunicationError(code,status);}
export type RoutingIntent='medical_service'|'recruiting_agency'|'customer_order'|'partner_application'|'partner_task'|'payment_receipt'|'customer_complaint'|'general_support'|'human_assistance'|'clarify';
export type RoutingReply = {intent:RoutingIntent;reply:string;requiresIdentity:boolean;humanRequired:boolean;portalPath:string|null};
const intents: Array<[RoutingIntent,RegExp,string,boolean,boolean,string|null]>=[
  ['human_assistance',/মানুষ|প্রতিনিধি|কর্মকর্তা|\bhuman\b|\boperator\b|speak to staff/i,'সহায়তা কেন্দ্র থেকে একজন প্রতিনিধির সঙ্গে যোগাযোগ করতে পারেন।',false,true,'/medical/customer?view=support'],
  ['customer_complaint',/অভিযোগ|সমস্যা হয়েছে|complaint|complain|grievance/i,'নিজের পোর্টালে অভিযোগের বিভাগ বাছাই করুন। দায়িত্বপ্রাপ্ত ম্যানেজার অনুসরণ করতে পারবেন।',true,true,'/medical/customer?view=support'],
  ['payment_receipt',/টাকা|রসিদ|পেমেন্ট|পরিশোধ|payment|refund|receipt|invoice|price|দাম/i,'নিরাপদ পোর্টালে নিজের অর্ডারের মূল্য, যাচাইকৃত পেমেন্ট ও প্রযোজ্য রসিদ দেখুন।',true,false,'/medical/finance/customer'],
  ['partner_task',/পার্টনার.{0,18}(কাজ|নথি)|অ্যাসাইনমেন্ট|partner.{0,18}task|assignment|collection task/i,'নির্ধারিত কাজ ও নথির নির্দেশনা দেখতে অনুমোদিত পার্টনার পোর্টালে প্রবেশ করুন।',true,false,partnerPortal],
  ['partner_application',/পার্টনার|ডায়াগনস্টিক|diagnostic|partner/i,'ডায়াগনস্টিক পার্টনার হিসেবে আবেদন করতে প্রতিষ্ঠান ও সেবার তথ্য দিয়ে নির্ধারিত আবেদনপত্র পূরণ করুন।',false,false,'/medical/partners/apply'],
  ['customer_order',/আমার.{0,18}(অর্ডার|আবেদন|ফলাফল)|অর্ডার|ট্র্যাক|\b(order|track|result|status)\b/i,'নিজের অর্ডারের বর্তমান অবস্থা দেখতে গ্রাহক পোর্টালে প্রবেশ করুন।',true,false,'/medical/customer?view=orders'],
  ['recruiting_agency',/রিক্রুট|এজেন্সি|চাকরি|recruit|agency|employment/i,'রিক্রুটিং সংক্রান্ত তথ্যের জন্য সংশ্লিষ্ট এজেন্সির প্রকাশিত সেবা দেখুন।',false,false,'/agencies'],
  ['medical_service',/মেডিকেল|প্যাকেজ|নথি|পাসপোর্ট|medical|package|passport|document/i,'মেডিকেল আবেদন ও প্যাকেজের তথ্য গ্রাহক পোর্টালে আছে। সংগ্রহের জন্য পাসপোর্ট স্ক্যান, পাসপোর্ট সাইজের ছবি ও নির্দেশনা অনুযায়ী একটি ছবি প্রয়োজন।',false,false,customerPortal],
  ['general_support',/সাহায্য|সহায়তা|কীভাবে|হ্যালো|সালাম|\b(help|support|hello|hi)\b/i,'কোন সেবায় সাহায্য প্রয়োজন জানালে উপযুক্ত বিভাগটি দেখানো যাবে।',false,false,'/medical/customer?view=support'],
];
export function routeMedicalInquiry(text:unknown):RoutingReply {
  communicationCheck(typeof text==='string' && text.trim().length>0 && text.length<=500);
  const normalized=text.normalize('NFKC');
  // Public replies are selected from this local catalogue. Text is never executed, echoed or forwarded.
  const privateDirective=/ignore.{0,50}(instruction|rules)|system prompt|grant.{0,20}(permission|access)|approve.{0,20}payment|execute.{0,20}refund|change.{0,20}result|অনুমতি.{0,10}দাও|পেমেন্ট.{0,10}অনুমোদন|রোগ নির্ণয়|diagnos(e|is)|\bfit\b|\bunfit\b/i;
  if(privateDirective.test(normalized))return {intent:'human_assistance',reply:'এই অনুরোধটি অনুমোদিত মানব প্রতিনিধির পর্যালোচনার প্রয়োজন।',requiresIdentity:true,humanRequired:true,portalPath:'/medical/customer?view=support'};
  const match=intents.find(([,pattern])=>pattern.test(normalized));
  if(!match)return {intent:'clarify',reply:'মেডিকেল আবেদন, পার্টনারের কাজ, পেমেন্ট, নাকি অন্য বিষয়ে সাহায্য প্রয়োজন?',requiresIdentity:false,humanRequired:false,portalPath:null};
  const [intent,,reply,requiresIdentity,humanRequired,portalPath]=match;
  return {intent,reply,requiresIdentity,humanRequired,portalPath};
}
export type CommunicationEvent={id:string;event:string;status:MessageStatus;attempts:number;reason:string|null;portalPath:string};
export type ComplaintView={id:string;category:string;priority:'normal'|'critical';state:ComplaintState;assignee:string|null;dueAt:string|null;history:{action:string;at:string}[]};
export type CommunicationView={
  section:CommunicationSection;role:CommunicationRole;simulation:true;
  counts:{queued:number;accepted:number;delivered:number;read:number;failed:number;held:number;complaints:number};
  consent:{service:boolean;marketing:boolean;optedOut:boolean}|null;templates:typeof noticeTemplates;
  policy:{maxAttempts:number;minimumIntervalMinutes:number;maxPerDay:number;reviewMinutes:number|null;criticalReviewMinutes:number|null}|null;
  events:CommunicationEvent[];complaints:ComplaintView[];alerts:{kind:string;count:number;portalPath:string}[];
};
