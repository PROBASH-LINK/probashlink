import 'server-only';
import {companies,isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {companyBusinessData} from '@/lib/companies/business-data';
import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {isUuid} from '@/lib/security/policy';
import {validatePayment} from './server';
import type {MedicalPayment} from './model';

type Cursor = Pick<MedicalPayment,'company'|'createdAt'|'id'>;
const limit = 200;

export function medicalListCursor(raw: string | null): Cursor | null {
  if (raw === null) return null;
  try {
    const v=JSON.parse(raw);
    if(v&&Object.keys(v).length===2&&Object.hasOwn(v,'id')&&Object.hasOwn(v,'createdAt'))v.company='alislah';
    if (raw.length<=200 && v && Object.keys(v).length===3 && isCompanyId(v.company) && isUuid(v.id) &&
        typeof v.createdAt==='string' && v.createdAt.length<=40 && Number.isFinite(Date.parse(v.createdAt))) return v;
  } catch { /* Malformed cursors are explicitly rejected. */ }
  throw new AccessError(400,'INVALID_PAYMENT_INPUT');
}

function subMillisecond(iso: string) {
  return Number((iso.match(/\.(\d+)/)?.[1] ?? '').padEnd(6,'0').slice(3,6));
}
function compare(left: Cursor, right: Cursor) {
  const time=Date.parse(right.createdAt)-Date.parse(left.createdAt) || subMillisecond(right.createdAt)-subMillisecond(left.createdAt);
  return time || (left.id<right.id?1:left.id>right.id?-1:left.company<right.company?1:left.company>right.company?-1:0);
}

export async function masterMedicalList(request: Request, state: string | null, cursor: Cursor | null) {
  const master=await requireMasterOwner(request);
  const ids=Object.keys(companies) as CompanyId[];
  const sources=await Promise.all(ids.map(async company=>{
    try {
      let rpc=master.supabase;
      if(company!=='alislah'){
        const actor=await requireCompanyAccess(company,request);
        if(actor.user.id!==master.user.id || (actor.profile.identityScope==='management' && actor.profile.organizationId!==master.organizationId)) throw new AccessError(403,'COMPANY_ACCESS_DENIED');
        rpc=(await companyBusinessData(actor,request)).client;
      }
      const {data,error}=await rpc.rpc('app_medical_payment_company_list',{p_company:company,p_state:state,p_cursor:cursor});
      if(error||data?.company!==company||!Array.isArray(data.payments)||data.payments.length>limit+1) throw new Error('INVALID_PAYMENT_RESPONSE');
      const payments:MedicalPayment[]=data.payments.map((row:unknown)=>validatePayment(row,company));
      if(payments.some(p=>!Number.isFinite(Date.parse(p.createdAt)) || (state && p.state!==state) || (cursor && compare(p,cursor)<=0))) throw new Error('INVALID_PAYMENT_RESPONSE');
      if(new Set(payments.map(p=>p.id)).size!==payments.length)throw new Error('INVALID_PAYMENT_RESPONSE');
      return {company,payments,available:true};
    } catch { return {company,payments:[] as MedicalPayment[],available:false}; }
  }));
  const unavailable=sources.filter(s=>!s.available).map(s=>s.company);
  if(unavailable.length===ids.length)throw new AccessError(503,'MEDICAL_PAYMENT_UNAVAILABLE');
  const merged=sources.flatMap(s=>s.payments).sort(compare);
  const payments=merged.slice(0,limit);
  const last=payments.at(-1);
  const nextCursor=last && !unavailable.length && merged.length>limit?{company:last.company,createdAt:last.createdAt,id:last.id}:null;
  return {payments,nextCursor,unavailable};
}
