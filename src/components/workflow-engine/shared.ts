'use client';
import {useMasterLanguage} from '@/components/master-dashboard/MasterDashboardPreferences';
import type {StageKind} from '@/lib/workflow-engine/contracts';

export function useBoardText(){
 const {language}=useMasterLanguage();
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const label=(pair:readonly [string,string])=>pair[language==='bn'?0:1];
 const n=(value:number|null|undefined)=>value==null?'—':value.toLocaleString(language==='bn'?'bn-BD':'en-GB');
 const date=(value:string|null|undefined)=>value?new Date(value.length===10?value+'T00:00:00+06:00':value).toLocaleDateString(language==='bn'?'bn-BD':'en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Dhaka'}):'—';
 const stage=(entry:{labelBn:string;labelEn:string})=>language==='bn'?entry.labelBn:entry.labelEn;
 return {language,t,label,n,date,stage};
}

export const sampleNotice:readonly [string,string]=[
 'Preview (sample data) · এই সংখ্যাগুলো নমুনা, কোনো আসল ব্যক্তি বা রেকর্ড নয়। Engine migration Central-এ apply হলে এই পাতাই আসল তথ্য দেখাবে।',
 'Preview (sample data) · these figures are synthetic, not real people or records. Once the engine migration is applied to Central this same page shows live data.',
];
export const kindLabels:Record<StageKind,readonly [string,string]>={paid_service:['ফি সহ','Paid'],processing:['প্রসেসিং','Processing']};
export const sourceLabels:Record<string,readonly [string,string]>={intake:['নিবন্ধন','Intake'],board:['বোর্ড','Board'],order:['সার্ভিস অর্ডার','Service order'],legacy:['পুরোনো পেজ','Legacy page'],backfill:['ব্যাকফিল','Backfill'],provision:['প্রভিশন','Provision']};

export class EngineRequestError extends Error {
 constructor(public readonly status:number,public readonly code:string){super(code);}
}
export async function postEngine(body:Record<string,unknown>):Promise<unknown> {
 const response=await fetch('/api/admin/workflow-engine',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'same-origin'});
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  const code=data&&typeof data==='object'&&typeof (data as {error?:unknown}).error==='string'?(data as {error:string}).error:'SERVICE_UNAVAILABLE';
  throw new EngineRequestError(response.status,code);
 }
 return data;
}
export async function getEngine(params:Record<string,string>):Promise<unknown> {
 const response=await fetch('/api/admin/workflow-engine?'+new URLSearchParams(params),{credentials:'same-origin'});
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  const code=data&&typeof data==='object'&&typeof (data as {error?:unknown}).error==='string'?(data as {error:string}).error:'SERVICE_UNAVAILABLE';
  throw new EngineRequestError(response.status,code);
 }
 return data;
}

const errorText:Record<string,readonly [string,string]>={
 REGISTRY_WRITES_DISABLED:['Registry লেখা এখন বন্ধ। Master governance পেজ থেকে registry writes চালু করুন, তারপর আবার চেষ্টা করুন।','Registry writes are off. Turn them on from the Master governance page, then try again.'],
 PREVIEW_READ_ONLY:['এই পরিবেশে লেখা বন্ধ: লোকাল ও preview read-only। Deploy হওয়া Master dashboard থেকে করুন।','Writes are off here: local and preview are read-only. Do this from the deployed Master dashboard.'],
 MASTER_ONLY:['শুধু Master এটা করতে পারেন।','Only the Master can do this.'],
 INVALID_AGENCY_SLUG:['ID-তে শুধু ছোট হাতের অক্ষর, সংখ্যা ও হাইফেন; all, new, demo ব্যবহার করা যাবে না।','Use lowercase letters, digits and hyphens; all, new and demo are reserved.'],
 INVALID_AGENCY_KIND:['প্রতিষ্ঠানের ধরন recruiting বা travel।','The kind must be recruiting or travel.'],
 AGENCY_NAME_REQUIRED:['প্রতিষ্ঠানের নাম দিন।','A name is required.'],
 WORKFLOW_ENGINE_NOT_INSTALLED:['Engine migration Central-এ এখনো apply হয়নি; এটা এখন শুধু নমুনা প্রিভিউ।','The engine migration is not applied to Central yet; this is a sample preview only.'],
 STAGE_CHANGED:['এই row ইতিমধ্যে বদলেছে। পাতাটি আবার লোড করুন।','This row changed meanwhile. Reload the page.'],
 NOTE_REQUIRED:['এই পরিবর্তনের কারণ লিখুন।','Write why for this change.'],
 SCHEDULE_DATE_REQUIRED:['তারিখ দিন।','A date is required.'],
 INVALID_STAGE_TRANSITION:['এই অবস্থা থেকে ওখানে যাওয়া যায় না।','That move is not allowed from this status.'],
 PAID_STAGE_USES_SERVICE_COMMAND:['ফি-র stage service page থেকে এগোয়।','Paid stages move from the service page.'],
 WORKFLOW_WRITE_DENIED:['এখানে লেখার অনুমতি নেই।','You cannot edit here.'],
 COMPANY_ACCESS_DENIED:['এই প্রতিষ্ঠানে প্রবেশাধিকার নেই।','No access to this organization.'],
 COMPANY_SUSPENDED:['প্রতিষ্ঠানটি স্থগিত।','This organization is suspended.'],
 ORIGIN_DENIED:['অনুরোধ গ্রহণ হয়নি।','The request was not accepted.'],
 SIGN_IN_REQUIRED:['আবার সাইন ইন করুন।','Sign in again.'],
 INVALID_PASSPORT_NO:['পাসপোর্ট নম্বর: ৪–২৪টি বড় হাতের অক্ষর, সংখ্যা বা হাইফেন।','Passport number: 4–24 capital letters, digits or hyphens.'],
 REQUEST_CONFLICT:['একই অনুরোধ অন্য তথ্যে পাঠানো হয়েছে।','The same request was sent with different data.'],
};
export function describeError(code:string,t:(bn:string,en:string)=>string):string {
 const pair=errorText[code];
 return pair?t(pair[0],pair[1]):t(`সংরক্ষণ করা যায়নি (${code})`,`Could not save (${code})`);
}
export function requestId():string {
 return typeof crypto!=='undefined'&&'randomUUID' in crypto?crypto.randomUUID():'00000000-0000-4000-8000-'+Math.floor(Math.random()*1e12).toString(16).padStart(12,'0');
}
