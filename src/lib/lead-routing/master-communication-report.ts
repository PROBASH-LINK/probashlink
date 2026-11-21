import {inboxViewLabels, inquiryTimeZone, type WorkStatus} from './inbox-work';

export const reportPath='/api/admin/communication/report';
export const metricLabels={
  inquiries:'নতুন অনুসন্ধান', assigned:'বরাদ্দপ্রাপ্ত Lead', awaiting:'Staff-এর উত্তরের অপেক্ষায়',
  pending:'বরাদ্দের অপেক্ষায়', firstReplies:'প্রথম মানব উত্তর', followups:'নির্ধারিত Follow-up',
  completed:'সমাপ্ত অনুসন্ধান', ai:'AI পরিচালনা করছে', requested:'মানব সহায়তার অপেক্ষায়',
  taken:'Staff দায়িত্ব নিয়েছেন', open:'খোলা Chat', today:inboxViewLabels.today.bn,
  overdue:inboxViewLabels.overdue.bn, waitingFirst:'প্রথম মানব উত্তরের অপেক্ষায়', timedFirst:'সময় জানা প্রথম মানব উত্তর',
};
export type Metric=keyof typeof metricLabels;
export type Counts=Record<Metric,number>;
export type AgencyRow={id:string;name:string;counts:Counts};
export type StaffRow={id:string;name:string|null;agency:string;counts:Counts;avgFirstReplySeconds:number|null;longestWaitSeconds:number|null};
export type Report={coverage?:'recorded';asOf:string;revision:string;totals:Counts;agencies:AgencyRow[];staff:StaffRow[];dataGaps:{
  completionTime:number;assignmentTime:number;firstReplyTime:number;receiptTime:number;
}};
export type Drill={metric:Metric;agency?:string;staff?:string;label:string;count:number};
type IngressRetry={
  state:'scheduled'|'failed'|'conflict'|'recovered'|'unknown';receivedAt:string|null;nextAt:string|null;
  failedAt:string|null;conflictAt:string|null;attempts:number;totalAttempts:number;
};
export type InquiryRow={
  id:string;customer:string|null;channel:string;country:string|null;work:string|null;topic:string|null;service:string|null;
  requestedAgency:string|null;routingPreference:string|null;agency:string|null;staff:string|null;staffName:string|null;receivedAt:string|null;
  assignedAt:string|null;lastInboundAt:string|null;firstReplyAt:string|null;requestedAt:string|null;takenAt:string|null;
  takenBy:string|null;priorTakenAt?:string|null;customerRequestedAt?:string|null;
  dueAt:string|null;completedAt:string|null;handover:string|null;waitReason:string|null;firstReplySeconds:number|null;
  lastWaitReason?:string|null;routingBlocker?:string|null;routingOptions?:{agency:string;reason:string}[];
  workStatus:WorkStatus|null;chatOpen:boolean;hasStaffReply:boolean;firstReplyTimeUnknown:boolean;
  firstWaitSeconds:number|null;waitingSeconds:number|null;
  fallbackConsent?:'recorded_change'|'unknown';fallbackConsentAt?:string|null;
  transfer?:{state:'pending'|'approved'|'declined';fromAgency:string;toAgency:string;requestedAt:string;reviewedAt:string|null}|null;
  ingressRetry?:IngressRetry|null;
};
export const activityMetrics:Metric[]=['inquiries','assigned','awaiting','pending','firstReplies','followups','completed'];
export const workloadMetrics:Metric[]=['open','awaiting','today','overdue'];
export const handoverMetrics:Metric[]=['ai','requested','taken'];
export const channelNames:Record<string,string>={website:'Website',messenger:'Facebook Messenger',whatsapp:'WhatsApp'};

const dhakaDay = new Intl.DateTimeFormat('sv-SE',{timeZone:inquiryTimeZone,year:'numeric',month:'2-digit',day:'2-digit'});
const dhakaClock=new Intl.DateTimeFormat('bn-BD',{timeZone:inquiryTimeZone,year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
export const dateInDhaka=(date=new Date())=>dhakaDay.format(date);
export function stamp(value?:string|null) {return value?dhakaClock.format(new Date(value)):'—';}
export function duration(seconds:number|null) {
  if (seconds===null || !Number.isFinite(seconds)) return '—';
  const minutes=Math.floor(seconds/60);
  if (!minutes) return '১ মিনিটের কম';
  const hours=Math.floor(minutes/60), days=Math.floor(hours/24);
  if (days) return days+' দিন '+hours%24+' ঘণ্টা';
  return hours?hours+' ঘণ্টা '+minutes%60+' মিনিট':minutes+' মিনিট';
}

const messages:Record<string,string>={
  INVALID_REPORT_FILTER:'সময়, এজেন্সি বা চ্যানেলের ফিল্টার গ্রহণ করা যায়নি।',
  REPORT_CHANGED:'রিপোর্টের তথ্য বদলেছে। হালনাগাদ করে আবার খুলুন।',
  CHANNEL_FAILURES_SCHEMA_UNAVAILABLE:'চ্যানেলের ব্যর্থ বার্তার তালিকা পড়ার ডেটাবেস ফাংশনটি এখনও চালু হয়নি।',
  REPORT_SCHEMA_UNAVAILABLE:'রিপোর্টের প্রয়োজনীয় ডেটাবেস migration এই পরিবেশে পাওয়া যায়নি।',
  REPORT_QUERY_TIMEOUT:'নির্ধারিত সময়ের মধ্যে ডেটাবেস উত্তর দেয়নি।',
  REPORT_DATA_UNAVAILABLE:'ডেটাবেস থেকে রিপোর্ট পড়া যায়নি।',
  REPORT_AGENCY_DIRECTORY_INCOMPLETE:'কেন্দ্রীয় ডিরেক্টরিতে পাঁচটি এজেন্সির সম্পূর্ণ তথ্য পাওয়া যায়নি।',
  CENTRAL_PROJECT_REQUIRED:'কেন্দ্রীয় ডেটাবেস সংযোগ পাওয়া যায়নি।',
};
export async function getReportResponse(path:string,signal?:AbortSignal) {
  let response:Response;
  try {response=await fetch(path,{cache:'no-store',credentials:'same-origin',signal});}
  catch {throw Error('সার্ভারের সঙ্গে সংযোগ করা যায়নি।');}
  if (!response.ok) {
    const body=await response.json().catch(()=>null);
    const reason=typeof body?.error==='string'?messages[body.error]:null;
    throw Error(reason || (response.status===403?'এই রিপোর্ট দেখতে Master অনুমতি প্রয়োজন।':
      response.status===401?'Master সেশনে আবার সাইন ইন করুন।':
      response.status===404?'এই পরিবেশে কেন্দ্রীয় রিপোর্ট চালু নেই।':
      'সার্ভার রিপোর্ট দিতে পারেনি (HTTP '+response.status+')।'));
  }
  return response;
}
