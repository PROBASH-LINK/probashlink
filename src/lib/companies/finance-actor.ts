import 'server-only';
import {AccessError} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {requireCompanyAccess} from './access';
import {signedCompanyRequest} from './primary-business';
import {companyBusinessData} from './business-data';

export async function companyFinanceActor(company: 'mahmuda' | 'ayman', request: Request) {
  const actor = await requireCompanyAccess(company, request);
  const delegated=process.env.PROBASHLINK_DATABASE_MODE===undefined && process.env[company.toUpperCase()+'_FINANCE_AUTH_MODE']==='central-gateway';
  const gatewayRpc=delegated ? async(name:string,input:Record<string,unknown>)=>{
    const prefix='app_'+company+'_finance_';
    if(!name.startsWith(prefix)) throw new AccessError(400,'INVALID_FINANCE_OPERATION');
    const operation=name.slice(prefix.length);
    const write=!['read','document_read','checkout_binding'].includes(operation);
    const response=await signedCompanyRequest(actor,write,JSON.stringify({action:'finance',operation,input}),true);
    const value=await response.json().catch(()=>null);
    if(!response.ok) throw new AccessError(response.status===401?401:response.status===403?403:response.status===409?409:response.status===400?400:503,
      typeof value?.error==='string' && /^[A-Z][A-Z0-9_]{2,90}$/.test(value.error)?value.error:'FINANCE_GATEWAY_UNAVAILABLE');
    if(value===null) throw new AccessError(503,'FINANCE_RESPONSE_NOT_VERIFIED');
    return {data:value,error:null};
  } : undefined;
  const client=gatewayRpc ? {rpc:gatewayRpc} : (await companyBusinessData(actor,request)).client;
  let master;
  try { master = await requireMasterOwner(request); }
  catch (error) { if (!(error instanceof AccessError) || error.status !== 403) throw error; }
  if (!master) return {user:actor.user, company, client, gatewayRpc, request, isMaster:false, payerName:actor.profile.name};
  if (actor.user.id !== master.user.id || (actor.profile.identityScope === 'management' && actor.profile.organizationId !== master.organizationId)) {
    throw new AccessError(403, 'COMPANY_ACCESS_DENIED');
  }
  const {data:staff,error} = await master.supabase.from('staff_list').select('name').eq('id', master.masterStaffId).maybeSingle();
  if (error || typeof staff?.name !== 'string' || !staff.name.trim()) throw new AccessError(503, 'MASTER_PROFILE_NOT_READY');
  return {user:actor.user, company, client, gatewayRpc, request, isMaster:true, payerName:staff.name as string};
}
