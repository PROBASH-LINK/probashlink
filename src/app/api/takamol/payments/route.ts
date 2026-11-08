import {AccessError,accessFailure} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 if(process.env.TAKAMOL_WORKFLOW_API_ENABLED!=='true')throw new AccessError(503,'TAKAMOL_NOT_ENABLED');
 const params=new URL(request.url).searchParams,after=params.get('after');
 if([...params.keys()].some(k=>k!=='after')||params.getAll('after').length>1||(after!==null&&!isUuid(after)))throw new AccessError(400,'INVALID_CURSOR');
 const actor=await requireMasterOwner(request),{data,error}=await actor.supabase.rpc('app_takamol_payment_review',{p_after:after});
 if(error)throw new AccessError(error.code==='42501'?403:503,'TAKAMOL_REVIEW_UNAVAILABLE');
 if(!Array.isArray(data)||data.length>51||data.some(p=>!isUuid(p.id)||!isUuid(p.proofId)||!Number.isSafeInteger(p.passportId)||p.passportId<1||!Number.isSafeInteger(p.revision)||p.revision<1||p.amountMinor!==2500000||p.currency!=='BDT'||typeof p.name!=='string'||typeof p.passportNo!=='string'))throw new AccessError(503,'INVALID_PAYMENT_RESPONSE');
 return Response.json({payments:data.slice(0,50),nextCursor:data.length>50?data[49].id:null},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
