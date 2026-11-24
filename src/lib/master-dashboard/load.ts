import 'server-only';
import {AccessError} from '@/lib/security/access';
import {createOwnerReader,type VerifiedOwnerRequest} from '@/lib/security/preview-reader';
import {readScopedPortalCompanyReport} from '@/lib/companies/report-gateway';
import {dhakaDay} from '@/lib/dashboard/overview';
import {companies,type CompanyId} from '@/lib/companies/catalog';
import {masterOverviewSource,readCentralMasterReport} from './company-report';
import type {CompanyMetrics,CompanyReadFailure,CompanySnapshot,MasterSnapshot} from './model';

type OwnerReader = Awaited<ReturnType<typeof createOwnerReader>>;

async function readAlIslah(read:OwnerReader):Promise<CompanyMetrics> {
  const today=dhakaDay(new Date());
  const specs:[keyof CompanyMetrics,string,Record<string,string>][]=[
    ['leads','leads',{}],['newLeads','leads',{status:'eq.New'}],['passports','passport_list',{}],
    ['staff','staff_list',{}],['conversations','whatsapp_conversations',{}],
    ['followupsToday','leads',{next_followup_date:`eq.${today}`,status:'not.in.(Not Interested,Recycled)'}],
    ['followupsOverdue','leads',{next_followup_date:`lt.${today}`,status:'in.(New,Contacted,Interested,Will Visit Office)'}],
  ];
  const result={} as CompanyMetrics;
  let next=0;
  await Promise.all(Array.from({length:3},async()=>{
    while(next<specs.length){
      const [key,table,filters]=specs[next++];
      const response=await read(table,new URLSearchParams({...filters,select:'id',limit:'1'}),new Headers({Prefer:'count=exact'}),'HEAD');
      const raw=response.headers.get('content-range')?.split('/')[1];
      if(!raw||!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))throw Error('COUNT_UNAVAILABLE');
      result[key]=Number(raw);
    }
  }));
  return result;
}

async function readOptionalCount(read:OwnerReader,table:'money_receipts'|'interview_list'):Promise<number|undefined>{
  const result=await read(table,new URLSearchParams({select:'id',limit:'1'}),new Headers({Prefer:'count=exact'}),'HEAD');
  const total=result.headers.get('content-range')?.split('/')[1];
  // The ordinary authenticated role also sees zero under the legacy table's default-deny RLS.
  if (table === 'interview_list' && total === '0') return undefined;
  return total&&/^\d+$/.test(total)&&Number.isSafeInteger(Number(total))?Number(total):undefined;
}

export async function loadMasterSnapshot(request:Request,verifiedOwner:VerifiedOwnerRequest,executive=false):Promise<MasterSnapshot> {
  if(verifiedOwner.request!==request) throw new AccessError(403,'INVALID_AUTH_CONTEXT');
  const ids=Object.keys(companies) as CompanyId[];
  async function readCompany(id:CompanyId):Promise<CompanySnapshot> {
    let source:CompanySnapshot['source'];
    try {
      let metrics:CompanyMetrics;
      let moneyReceipts:number|undefined;
      let interviews:number|undefined;
      if(id==='alislah') {
        const read=await createOwnerReader(request,verifiedOwner);
        [metrics,moneyReceipts,interviews]=await Promise.all([
          readAlIslah(read),
          readOptionalCount(read,'money_receipts').catch(()=>undefined),
          executive?readOptionalCount(read,'interview_list').catch(()=>undefined):undefined,
        ]);
      } else {
        const selected=masterOverviewSource(id,process.env);
        if(selected==='central-company-gateway') source=selected;
        const {report:data,role}=source ? await readCentralMasterReport(request,id,verifiedOwner)
          : await readScopedPortalCompanyReport(request,id,verifiedOwner.actor);
        if(executive)interviews=data.interviews;
        const counts=data.receiptsByStatus.map(row=>row?.count);
        // The report RPC also returns [] when receipt access is restricted.
        const receiptScope=role==='owner'||role==='admin'||(role==='hr'&&
          (counts.length>0||(source==='central-company-gateway'&&(id==='mahmuda'||id==='ayman'))));
        if(receiptScope&&counts.every(count=>Number.isSafeInteger(count)&&count>=0)){
          const total=counts.reduce((sum,count)=>sum+count,0);
          if(Number.isSafeInteger(total))moneyReceipts=total;
        }
        metrics={leads:data.leads,newLeads:data.leadsByStatus.find(s=>s.label==='New')?.count??0,
          passports:data.passports,staff:data.staff,conversations:data.conversations,
          followupsToday:data.followupsToday,followupsOverdue:data.followupsOverdue};
      }
      return {id,metrics,moneyReceipts,interviews,status:'available',source,checkedAt:new Date().toISOString()};
    } catch(error) {
      return {id,metrics:null,status:'unavailable',source,reason:readFailure(error),checkedAt:new Date().toISOString()};
    }
  }
  const results:CompanySnapshot[]=new Array(ids.length);
  let next=0;
  // The existing portfolio read needs every configured result. Limit upstream
  // fan-out and preserve directory order regardless of response order.
  await Promise.all(Array.from({length:Math.min(4,ids.length)},async()=>{
    while(next<ids.length){
      const index=next++;
      results[index]=await readCompany(ids[index]);
    }
  }));
  return {checkedAt:new Date().toISOString(),companies:results};
}

function readFailure(error:unknown):CompanyReadFailure {
  if(error instanceof AccessError) {
    if(error.status===401) return 'session';
    if(error.status===403) return 'access';
    if(['COMPANY_DATA_NOT_CONFIGURED','COMPANY_DESTINATION_ISSUER_NOT_VERIFIED','MASTER_OVERVIEW_SOURCE_NOT_CONFIGURED'].includes(error.code)) {
      return 'configuration';
    }
  }
  return 'unavailable';
}
