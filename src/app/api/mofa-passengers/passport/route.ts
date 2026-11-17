import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {requireMedicalPaymentActor} from '@/lib/medical-payments/server';
import {mofaCall,mofaCountry} from '@/lib/mofa-passengers/server';
import {requireManualMofa,normalizeMofaPassport,validMofaPassport,checkedMofaPassport} from '@/lib/mofa-passengers/manual';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 requireManualMofa();const actor=await requireMedicalPaymentActor('alislah',request),q=new URL(request.url).searchParams;
 if([...q.keys()].some(k=>!['country','passportNo'].includes(k)||q.getAll(k).length!==1))throw new AccessError(400,'INVALID_MOFA_INPUT');
 const country=mofaCountry(q.get('country')),passportNo=normalizeMofaPassport(q.get('passportNo')??'');if(!validMofaPassport(passportNo))throw new AccessError(400,'INVALID_PASSPORT_NUMBER');
 const value=await mofaCall(actor,'app_mofa_manual_passport_lookup',{p_country:country,p_passport_no:passportNo});
 return Response.json({passport:checkedMofaPassport(value,country,passportNo)},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){try{
 if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError(403,'ORIGIN_DENIED');requireManualMofa();
 const actor=await requireMedicalPaymentActor('alislah',request),body=await readJson(request,1024);
 if(Object.keys(body).some(k=>!['country','passportNo','passportId'].includes(k))||typeof body.passportNo!=='string'||!Number.isSafeInteger(body.passportId)||Number(body.passportId)<1)throw new AccessError(400,'INVALID_MOFA_INPUT');
 const country=mofaCountry(body.country),passportNo=normalizeMofaPassport(body.passportNo);if(!validMofaPassport(passportNo))throw new AccessError(400,'INVALID_PASSPORT_NUMBER');
 const result=await mofaCall(actor,'app_mofa_manual_passport_add',{p_country:country,p_passport_no:passportNo,p_passport_id:body.passportId});
 if(!result||!Number.isSafeInteger(result.id)||result.id<1||!Number.isSafeInteger(result.revision)||result.revision<1||typeof result.alreadyAdded!=='boolean'||typeof result.manualMofa!=='boolean')throw new AccessError(503,'INVALID_MOFA_RESPONSE');
 return Response.json({result},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
