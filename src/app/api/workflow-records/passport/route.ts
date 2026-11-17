import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {isSupportedCountry} from '@/lib/finance/country-scope';
import {normalizeTakamolPassport,validTakamolPassport,takamolPassportMatch} from '@/lib/takamol/passport-lookup';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const actor=await requireMedicalPaymentActor('alislah',request),q=new URL(request.url).searchParams;
 if([...q.keys()].some(k=>!['country','passportNo'].includes(k)||q.getAll(k).length!==1)||!isSupportedCountry(q.get('country')))throw new AccessError(400,'INVALID_WORKFLOW_INPUT');
 const country=q.get('country')!,passportNo=normalizeTakamolPassport(q.get('passportNo')??'');
 if(!validTakamolPassport(passportNo))throw new AccessError(400,'INVALID_PASSPORT_NUMBER');
 const {data,error}=await actor.supabase.rpc('app_workflow_passport_lookup',{p_country:country,p_passport_no:passportNo});
 if(error){const allowed=['WORKFLOW_WRITE_DENIED','MEDICAL_PAYMENT_ACCESS_DENIED','PASSPORT_AMBIGUOUS'];throw new AccessError(error.code==='42501'?403:error.code==='PT409'?409:503,allowed.includes(error.message)?error.message:'WORKFLOW_UNAVAILABLE');}
 return Response.json({passport:takamolPassportMatch(data,country,passportNo)},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError(403,'ORIGIN_DENIED');
 const actor=await requireMedicalPaymentActor('alislah',request),body=await readJson(request,1024);
 if(Object.keys(body).some(k=>!['country','passportNo','passportId'].includes(k))||!isSupportedCountry(body.country)||typeof body.passportNo!=='string'||!Number.isSafeInteger(body.passportId)||Number(body.passportId)<1)throw new AccessError(400,'INVALID_WORKFLOW_INPUT');
 const passportNo=normalizeTakamolPassport(body.passportNo);
 if(!validTakamolPassport(passportNo))throw new AccessError(400,'INVALID_PASSPORT_NUMBER');
 const {data,error}=await actor.supabase.rpc('app_workflow_takamol_add',{p_country:body.country,p_passport_no:passportNo,p_passport_id:body.passportId});
 if(error){const allowed=['WORKFLOW_WRITE_DENIED','MEDICAL_PAYMENT_ACCESS_DENIED','PASSPORT_NOT_FOUND','PASSPORT_CHANGED','PASSPORT_AMBIGUOUS','TAKAMOL_ALREADY_ADDED'];throw new AccessError(error.code==='42501'?403:error.code==='PT409'?409:error.code==='PT404'?404:503,allowed.includes(error.message)?error.message:'WORKFLOW_UNAVAILABLE');}
 if(!data||!Number.isSafeInteger(data.id)||data.id<1||!Number.isSafeInteger(data.revision)||data.revision<1)throw new AccessError(503,'INVALID_WORKFLOW_RESPONSE');
 return Response.json({result:data},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
