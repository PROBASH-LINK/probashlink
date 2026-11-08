import type {SupabaseClient} from '@supabase/supabase-js';
import {derivePassportBalance} from '@/lib/finance/passport-balance';
import {isSupportedCountry} from '@/lib/finance/country-scope';
import {readCompleteReportRows} from '@/lib/reports/paged-read';
import {visaAge, visaAgeNeedsReview} from './visa-age';

export const WORKFLOW_PAGE_SIZE = 21;
export const WORKFLOW_COLUMNS = 'id,date,name,passport_no,staff,category,amount,paid,due,status,visa_issued_date,medical_status,takamol_ticket_status,takamol_status,takamol_type,takamol_fee,police_status,visa_status,bmet_training_status,bmet_status,ticket_status,tasheer_status,fit_card_status,flight_date,mobile,ksa_status_note,ksa_status,in_room_date,in_work_date,iqama_no,country';
export type WorkflowRow = {id:number|string;name?:string|null;passport_no?:string|null;staff?:string|null;country?:string|null;status?:string|null;visa_status?:string|null;visa_issued_date?:string|null;ksa_status?:string|null;amount?:unknown;paid?:unknown;due?:unknown;[key:string]:unknown};
export type WorkflowScope = {country:string;selectedStaff?:string;actor:{role:string;name:string}};

/** The caller supplies a server-verified profile; these filters narrow, never replace, database RLS. */
export async function readCompleteWorkflow(client:Pick<SupabaseClient,'from'>,scope:WorkflowScope,signal?:AbortSignal):Promise<WorkflowRow[]> {
  if(!isSupportedCountry(scope.country))throw new Error('তালিকা থেকে একটি বৈধ দেশ নির্বাচন করুন।');
  const manager=['Admin','HR'].includes(scope.actor.role);
  if(!manager&&(!scope.actor.name||scope.actor.role!=='Staff'))throw new Error('পাসপোর্ট পড়ার অনুমতি যাচাই করা যায়নি। আবার লগইন করুন।');
  const staff=manager?scope.selectedStaff||null:scope.actor.name;
  const base=(head=false)=>{
    let query=client.from('passport_list').select(head?'id':WORKFLOW_COLUMNS,{count:'exact',head}).eq('country',scope.country);
    if(staff)query=query.eq('staff',staff);
    return query;
  };
  const rows=await readCompleteReportRows<WorkflowRow>({
    label:'ওয়ার্কফ্লোর পাসপোর্ট তালিকা',signal,
    readPage(afterId,pageSize,requestSignal){
      let query=base();if(afterId!==null)query=query.gt('id',afterId);
      return query.order('id',{ascending:true}).range(0,pageSize-1).abortSignal(requestSignal).overrideTypes<WorkflowRow[],{merge:false}>();
    },
    readCount:requestSignal=>base(true).abortSignal(requestSignal),
  });
  if(rows.some(row=>row.country!==scope.country||(staff!==null&&row.staff!==staff)))throw new Error('পাসপোর্ট তালিকার দেশ বা স্টাফ মেলেনি। আবার চেষ্টা করুন।');
  // Read ascending for stable cursors, display newest first as before.
  return rows.reverse();
}

export function filterWorkflowRows<T extends WorkflowRow>(rows:T[],filter:string,search:string,now=Date.now()):T[] {
  const term=search.toLowerCase();
  return rows.filter(item=>{
    if(item.ksa_status==='Kafela Done'||item.ksa_status==='Settlement')return false;
    if(term&&!String(item.name??'').toLowerCase().includes(term)&&!String(item.passport_no??'').toLowerCase().includes(term))return false;
    if(filter==='ALL_PASSPORT')return true;
    const activeVisa=item.visa_status==='DONE'&&item.status!=='Delivered';
    if(filter==='ALL_VISAS')return activeVisa;
    if(filter==='COMPLETE')return item.status==='Delivered';
    if(filter==='EXPIRE')return activeVisa&&visaAgeNeedsReview(visaAge(item.visa_issued_date,now));
    if(filter==='DUE'){const paid=derivePassportBalance(item).paid;return activeVisa&&paid!==null&&paid<50000;}
    return false;
  });
}

export function workflowPage<T extends WorkflowRow>(rows:T[],page:number) {
  const totalCount=rows.length;
  const lastPage=Math.max(0,Math.ceil(totalCount/WORKFLOW_PAGE_SIZE)-1);
  const currentPage=Math.max(0,Math.min(Number.isSafeInteger(page)?page:0,lastPage));
  return {page:currentPage,totalCount,rows:rows.slice(currentPage*WORKFLOW_PAGE_SIZE,(currentPage+1)*WORKFLOW_PAGE_SIZE)};
}
