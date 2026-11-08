import {isSupportedCountry} from '@/lib/finance/country-scope';

export type DailyOperationsFilters={from:string;to:string;country:string|null};
export type DailyOperationsMetric={key:string;value:number;unit:'count'|'BDT_MINOR';basis:'period'|'snapshot'|'recorded_date'};
export type DailyOperationsSection={key:string;available:boolean;metrics:DailyOperationsMetric[];notes:string[]};
export type DailyOperationsReport={
 complete:true;company:'alislah';window:{from:string;to:string;start:string;end:string;asOf:string};
 timeZone:'Asia/Dhaka';country:string|null;sections:DailyOperationsSection[];
};
export const DAILY_OPERATIONS_CATALOG={
 generic_receipts:{approved_count:['count','recorded_date'],approved_amount_minor:['BDT_MINOR','recorded_date']},
 medical_payments:{approved_count:['count','period'],approved_amount_minor:['BDT_MINOR','period'],pending_count:['count','snapshot']},
 takamol_payments:{approved_count:['count','period'],approved_amount_minor:['BDT_MINOR','period'],pending_count:['count','snapshot']},
 passports:{registered_count:['count','recorded_date'],undated_count:['count','snapshot']},
 workflow:{records_added:['count','period'],recorded_changes:['count','period'],takamol_started:['count','period'],accounts_submitted:['count','period'],schedules_uploaded:['count','period'],results_passed:['count','period'],results_failed:['count','period'],certificates_uploaded:['count','period'],medical_current:['count','snapshot'],takamol_current:['count','snapshot'],mofa_current:['count','snapshot'],okala_current:['count','snapshot'],visa_current:['count','snapshot'],manpower_current:['count','snapshot']},
 messaging:{incoming:['count','period'],staff_sent:['count','period'],staff_failed:['count','period'],staff_pending:['count','period'],ai_sent:['count','period'],system_sent:['count','period'],whatsapp_incoming:['count','period'],messenger_incoming:['count','period'],website_incoming:['count','period'],other_incoming:['count','period']}
} as const;
export const DAILY_OPERATIONS_NOTES=[
 'financial_sections_may_overlap_do_not_add','receipt_business_date_not_approval_time',
 'medical_completed_timestamp','takamol_approved_timestamp','current_passport_country',
 'registration_business_date_not_creation_time','test_passports_excluded','undated_passports_not_in_period',
 'workflow_audit_changes_not_completed_cases','workflow_snapshots_are_current_not_historical',
 'known_takamol_events_only','messages_are_records_not_people','sent_is_provider_accepted_not_delivered',
 'staff_excludes_ai_and_system','country_uses_current_linked_lead_unlinked_excluded','unknown_channels_separate'
] as const;
function object(value:unknown):value is Record<string,unknown>{return value!==null&&typeof value==='object'&&!Array.isArray(value);}
function exactKeys(value:Record<string,unknown>,keys:string[]){return Object.keys(value).length===keys.length&&Object.keys(value).every(key=>keys.includes(key));}
function validDay(value:string){return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
export function parseDailyOperationsRequest(params:URLSearchParams):DailyOperationsFilters{
 const from=params.get('from')??'',to=params.get('to')??'',country=params.get('country')||null;
 if([...params.keys()].some(key=>!['from','to','country'].includes(key)||params.getAll(key).length!==1)||
 !validDay(from)||!validDay(to)||from<'2000-01-01'||to>'2100-12-31'||to<from||
 (Date.parse(to)-Date.parse(from))/86400000>366||(country!==null&&!isSupportedCountry(country)))throw Error('INVALID_REPORT_FILTER');
 return {from,to,country};
}
export function dailyOperationsBounds(filters:DailyOperationsFilters){
 return {start:new Date(Date.parse(filters.from+'T00:00:00+06:00')).toISOString(),end:new Date(Date.parse(filters.to+'T00:00:00+06:00')+86400000).toISOString()};
}
/** Strict, bounded contract: missing sections and malformed amounts never become zero. */
export function validateDailyOperationsReport(value:unknown,filters?:DailyOperationsFilters):value is DailyOperationsReport{
 if(!object(value)||!exactKeys(value,['complete','company','window','timeZone','country','sections'])||value.complete!==true||value.company!=='alislah'||value.timeZone!=='Asia/Dhaka'||!object(value.window)||
 !(value.country===null||isSupportedCountry(value.country))||!Array.isArray(value.sections))return false;
 const w=value.window;
 if(!exactKeys(w,['from','to','start','end','asOf'])||typeof w.from!=='string'||typeof w.to!=='string'||typeof w.start!=='string'||typeof w.end!=='string'||typeof w.asOf!=='string')return false;
 let parsed:DailyOperationsFilters;
 try{parsed=parseDailyOperationsRequest(new URLSearchParams({from:w.from,to:w.to,...(value.country?{country:String(value.country)}:{})}));}catch{return false;}
 const bounds=dailyOperationsBounds(parsed);
 if(Date.parse(w.start)!==Date.parse(bounds.start)||Date.parse(w.end)!==Date.parse(bounds.end)||!/^\d{4}-\d{2}-\d{2}T/.test(w.asOf)||!Number.isFinite(Date.parse(w.asOf))||
 Date.parse(w.asOf)<Date.parse('2000-01-01')||Date.parse(w.asOf)>Date.now()+60000)return false;
 if(filters&&(w.from!==filters.from||w.to!==filters.to||value.country!==filters.country))return false;
 const keys=Object.keys(DAILY_OPERATIONS_CATALOG);
 if(value.sections.length!==keys.length)return false;
 const seen=new Set<string>();
 for(const section of value.sections){
  if(!object(section)||!exactKeys(section,['key','available','metrics','notes'])||typeof section.key!=='string'||!keys.includes(section.key)||seen.has(section.key)||typeof section.available!=='boolean'||!Array.isArray(section.metrics)||!Array.isArray(section.notes)||
   section.notes.length>DAILY_OPERATIONS_NOTES.length||new Set(section.notes).size!==section.notes.length||section.notes.some(note=>typeof note!=='string'||!(DAILY_OPERATIONS_NOTES as readonly string[]).includes(note)))return false;
  seen.add(section.key);
  const catalog=DAILY_OPERATIONS_CATALOG[section.key as keyof typeof DAILY_OPERATIONS_CATALOG] as Record<string,readonly string[]>;
  if(!section.available){if(section.metrics.length!==0||section.notes.length===0)return false;continue;}
  if(section.metrics.length!==Object.keys(catalog).length)return false;
  const metrics=new Set<string>();
  for(const metric of section.metrics){
   if(!object(metric)||!exactKeys(metric,['key','value','unit','basis'])||typeof metric.key!=='string'||!Object.hasOwn(catalog,metric.key)||metrics.has(metric.key)||!Number.isSafeInteger(metric.value)||Number(metric.value)<0||
    metric.unit!==catalog[metric.key][0]||metric.basis!==catalog[metric.key][1])return false;
   metrics.add(metric.key);
  }
  if(section.key==='messaging'){
   const byKey=Object.fromEntries(section.metrics.map(metric=>[metric.key,metric.value]));
   if(byKey.incoming!==byKey.whatsapp_incoming+byKey.messenger_incoming+byKey.website_incoming+byKey.other_incoming)return false;
  }
 }
 return true;
}

