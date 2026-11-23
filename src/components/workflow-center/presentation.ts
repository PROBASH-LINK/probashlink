import type {TargetRole} from '@/lib/access-control/registry';
import {roleLabels,businessTime} from '@/components/audit-center/presentation';
import {text,type Copy,type Language} from '@/components/central-dashboard/central-ui';
export {businessTime,roleLabels,text};
export type {Copy,Language};
export type ScopeChoice={role:TargetRole;agencyId:string|null;permissions:readonly string[]};

const labels:Record<string,Copy>={
  current:['Current version','বর্তমান সংস্করণ'],changed:['Source changed','মূল রেকর্ড পরিবর্তিত'],missing:['Missing','অনুপস্থিত'],due_soon:['Due soon','সময়সীমা আসন্ন'],
  approval_pending:['Approval pending','অনুমোদন অপেক্ষমাণ'],approval_escalation:['Approval escalation','অনুমোদনের জন্য ঊর্ধ্বতন অবগতি'],document_missing:['Missing document','অনুপস্থিত নথি'],
  processing_delayed:['Processing delayed','প্রক্রিয়াকরণে বিলম্ব'],dependency_blocked:['Source dependency changed','নির্ভরশীল তথ্যসূত্র পরিবর্তিত'],
  repeated_provider_failure:['Repeated provider delivery failures','সেবাদাতার একাধিক ডেলিভারি ব্যর্থতা'],
  consent_unavailable:['Consent unavailable','সম্মতি যাচাই করা যায়নি'],opted_out:['Contact opted out','যোগাযোগে অসম্মতি'],recipient_unverified:['Recipient unverified','প্রাপক অযাচাইকৃত'],
  takeover_required:['Staff takeover required','কর্মীর নিয়ন্ত্রণ প্রয়োজন'],sender_unavailable:['Agency sender unavailable','এজেন্সির প্রেরক অনুপলব্ধ'],
  template_confirmation_required:['Approved template confirmation required','অনুমোদিত টেমপ্লেট নিশ্চিত করা প্রয়োজন'],
  verified:['Verified','যাচাইকৃত'],follow_up:['Follow-up','ফলোআপ'],review:['Review','পর্যালোচনা'],verify_documents:['Verify documents','নথি যাচাই'],prepare_handover:['Prepare handover','দায়িত্ব হস্তান্তর প্রস্তুত'],
  self:['Personal reminder','নিজস্ব স্মারক'],escalation:['Escalation','ঊর্ধ্বতন অবগতি'],upcoming:['Upcoming due date','আসন্ন সময়সীমা'],pending_approval:['Pending approval','অপেক্ষমাণ অনুমোদন'],

  overview:['Overview','সারসংক্ষেপ'],mine:['My tasks','আমার কাজ'],team:['Team tasks','দলের কাজ'],tasks:['Tasks','কাজ'],approvals:['Pending approvals','অপেক্ষমাণ অনুমোদন'],
  submitted:['Submitted requests','জমা দেওয়া অনুরোধ'],overdue:['Overdue work','সময় পেরোনো কাজ'],corrections:['Correction requests','সংশোধনের অনুরোধ'],
  history:['Workflow history','কাজের ইতিহাস'],workload:['Team workload','দলের কাজের পরিমাণ'],reminders:['Reminders','স্মারক'],
  pending:['Pending','অপেক্ষমাণ'],assigned:['Assigned','অর্পিত'],in_progress:['In progress','চলমান'],accepted:['Accepted','গৃহীত'],
  submitted_for_review:['Submitted for review','পর্যালোচনার জন্য জমা'],awaiting_approval:['Awaiting approval','অনুমোদনের অপেক্ষায়'],
  needs_correction:['Needs correction','সংশোধন প্রয়োজন'],approved:['Approved','অনুমোদিত'],rejected:['Rejected','প্রত্যাখ্যাত'],
  completed:['Completed','সম্পন্ন'],cancelled:['Cancelled','বাতিল'],withdrawn:['Withdrawn','প্রত্যাহৃত'],expired:['Expired','মেয়াদ শেষ'],
  low:['Low','কম'],normal:['Normal','স্বাভাবিক'],medium:['Medium','মাঝারি'],high:['High','বেশি'],urgent:['Urgent','জরুরি'],
  lead:['Lead','লিড'],leads:['Leads','লিড'],inquiry:['Inquiry','ইনকোয়ারি'],inquiries:['Inquiries','ইনকোয়ারি'],interview:['Interview','সাক্ষাৎকার'],interviews:['Interviews','সাক্ষাৎকার'],
  passport:['Passport','পাসপোর্ট'],passports:['Passports','পাসপোর্ট'],visa:['Visa','ভিসা'],medical:['Medical','মেডিকেল'],bmet:['BMET','বিএমইটি'],
  flight:['Flight','ফ্লাইট'],iqama:['Iqama','ইকামা'],document:['Document','নথি'],documents:['Documents','নথিপত্র'],finance:['Finance','ফাইন্যান্স'],
  receipt:['Receipt','রসিদ'],receipts:['Receipts','রসিদ'],recruitment:['Recruitment','নিয়োগ'],operations:['Operations','অপারেশনস'],
  marketing:['Marketing','মার্কেটিং'],internal:['Internal','অভ্যন্তরীণ'],general:['General','সাধারণ'],task:['Task','কাজ'],
  draft:['Draft','খসড়া'],queued:['Queued','সারিবদ্ধ'],delivered:['Delivered','পৌঁছেছে'],uncertain:['Uncertain','অনিশ্চিত'],
  failed:['Failed','ব্যর্থ'],available:['Available','তথ্য পাওয়া গেছে'],empty:['Verified empty','যাচাইকৃত শূন্য'],denied:['Access denied','প্রবেশাধিকার নেই'],
  partial:['Partial coverage','আংশিক তথ্য'],unavailable:['Source unavailable','তথ্যসূত্র অনুপলব্ধ'],
};
export function name(value:string,language:Language){
  if(Object.hasOwn(roleLabels,value))return text(language,roleLabels[value as TargetRole]);
  return Object.hasOwn(labels,value)?text(language,labels[value]):value;
}
export function formatDate(value:string|null,language:Language){
  return value?businessTime(value,language)+' · '+text(language,['Dhaka','ঢাকা']):text(language,['Not recorded','নথিভুক্ত নেই']);
}
/** datetime-local represents the selected Dhaka business time on every device. */
export function dhakaInstant(value:string):string|null{
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return null;
  const stamp=Date.parse(value+':00+06:00');
  if(!Number.isFinite(stamp)||new Date(stamp+21600000).toISOString().slice(0,16)!==value)return null;
  return new Date(stamp).toISOString();
}
