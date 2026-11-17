import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readBody} from '@/lib/security/http';
import {RECEIPT_PROOF_MAX_BYTES,requireReceiptAccountsActor,storeReceiptProof,uuid} from '@/lib/receipt-accounts/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(request:Request){try{
 const actor=await requireReceiptAccountsActor('alislah',request);
 const body=await readBody(request,RECEIPT_PROOF_MAX_BYTES+20000);
 const form=await new Response(new Uint8Array(body).buffer,{headers:{'content-type':request.headers.get('content-type')??''}}).formData();
 const keys=[...form.keys()];
 if(keys.length!==new Set(keys).size||['file','company','requestId','index','purpose'].some(k=>!form.has(k)))throw new AccessError(400,'INVALID_REQUEST');
 if(keys.some(k=>!['file','company','requestId','index','purpose','passportId'].includes(k))||form.get('company')!=='alislah')throw new AccessError(400,'INVALID_REQUEST');
 const file=form.get('file'),purpose=form.get('purpose'),index=Number(form.get('index')),rawPassport=form.get('passportId');
 const passportId=rawPassport===null||rawPassport===''?null:Number(rawPassport);
 if(!(file instanceof File)||!Number.isSafeInteger(index)||index<1||index>9||!['receipt','transfer'].includes(String(purpose))||(purpose==='receipt'&&(!Number.isSafeInteger(passportId)||Number(passportId)<1||index!==1))||(purpose==='transfer'&&passportId!==null))throw new AccessError(400,'INVALID_PAYMENT_PROOF');
 const proof=await storeReceiptProof(actor,{file,purpose:purpose as 'receipt'|'transfer',index,passportId,requestId:uuid(form.get('requestId'))},request);
 return Response.json({proof},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
