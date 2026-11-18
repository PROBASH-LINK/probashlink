import 'server-only';
import {createOwnerReader,type VerifiedOwnerRequest} from '@/lib/security/preview-reader';
import {readPortalCompanyReport} from '@/lib/companies/report-gateway';
import {dhakaDay} from '@/lib/dashboard/overview';
import {companies, isIsolatedCompanyId, type CompanyId} from '@/lib/companies/catalog';
import type {CompanyMetrics, CompanySnapshot, MasterSnapshot} from './model';

async function readAlIslah(request:Request,verifiedOwner?:VerifiedOwnerRequest):Promise<CompanyMetrics> {
  const read=await createOwnerReader(request,verifiedOwner), today=dhakaDay(new Date());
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

export async function loadMasterSnapshot(request:Request,verifiedOwner:VerifiedOwnerRequest):Promise<MasterSnapshot> {
  // Each company's adapter keeps its own authorization and query boundaries.
  const readers:Record<CompanyId,()=>Promise<CompanyMetrics>>={
    alislah:()=>readAlIslah(request,verifiedOwner),
    ...Object.fromEntries(Object.keys(companies).filter(isIsolatedCompanyId).map(company=>[company,async()=>{
      const data=await readPortalCompanyReport(request,company,verifiedOwner.actor);
      return {leads:data.leads,newLeads:data.leadsByStatus.find(s=>s.label==='New')?.count??0,
        passports:data.passports,staff:data.staff,conversations:data.conversations,
        followupsToday:data.followupsToday,followupsOverdue:data.followupsOverdue};
    }])) as Record<Exclude<CompanyId,'alislah'>,()=>Promise<CompanyMetrics>>,
  };
  const results=await Promise.all(Object.keys(companies).map(async key=>{
    const id=key as CompanyId;
    try{return {id,metrics:await readers[id](),status:'available',checkedAt:new Date().toISOString()} as CompanySnapshot;}
    catch{return {id,metrics:null,status:'unavailable',checkedAt:new Date().toISOString()} as CompanySnapshot;}
  }));
  return {checkedAt:new Date().toISOString(),companies:results};
}
