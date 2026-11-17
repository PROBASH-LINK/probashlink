import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {receiptAccountsRpc,requireReceiptAccountsActor,uuid} from '@/lib/receipt-accounts/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{
 const actor=await requireReceiptAccountsActor('alislah',request);
 const receipt=await receiptAccountsRpc(actor,'app_receipt_accounts_receipt_result',{p_request_id:uuid(new URL(request.url).searchParams.get('requestId'))});
 return Response.json({receipt},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
export async function POST(request:Request){try{
 const v=await readJson(request,12000);
 if(Object.keys(v).some(k=>!['company','accountId','requestId','receipt'].includes(k))||!v.receipt||Array.isArray(v.receipt)||typeof v.receipt!=='object')throw new AccessError(400,'INVALID_RECEIPT');
 const actor=await requireReceiptAccountsActor(v.company,request);
 if(!actor.snapshot.enabled)throw new AccessError(409,'RECEIPT_ACCOUNTS_NOT_ENABLED');
 const receipt=await receiptAccountsRpc(actor,'app_receipt_accounts_create',{p_account_id:uuid(v.accountId),p_request_id:uuid(v.requestId),p_receipt:v.receipt});
 return Response.json({receipt},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
