import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {receiptAccountsRpc,requireReceiptAccountsActor,snapshotWithProofLinks,uuid} from '@/lib/receipt-accounts/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const actions=['save_account','set_mother','set_active','activate','transfer','clear','return','resubmit'];
export async function GET(request:Request){try{
 const params=new URL(request.url).searchParams;
 const actor=await requireReceiptAccountsActor(params.get('company'),request);
 if(params.get('action')==='transfers'){
   const state=params.get('state'),before=params.get('before'),beforeId=params.get('beforeId');
   if(state&&!['open','pending','returned','cleared'].includes(state))throw new AccessError(400,'INVALID_REQUEST');
   if(Boolean(before)!==Boolean(beforeId)||(before&&!Number.isFinite(Date.parse(before))))throw new AccessError(400,'INVALID_REQUEST');
   const page=await receiptAccountsRpc(actor,'app_receipt_accounts_transfers_page',{p_state:state,p_before:before,p_before_id:beforeId?uuid(beforeId):null,p_limit:50});
   return Response.json(snapshotWithProofLinks(page),{headers:privateHeaders});
 }
 if(params.has('action'))throw new AccessError(400,'INVALID_REQUEST');
 return Response.json(snapshotWithProofLinks(actor.snapshot),{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
export async function POST(request:Request){try{
 const v=await readJson(request,16000);
 if(Object.keys(v).some(k=>!['company','action','requestId','payload'].includes(k))||typeof v.action!=='string'||!actions.includes(v.action)||!v.payload||Array.isArray(v.payload)||typeof v.payload!=='object')throw new AccessError(400,'INVALID_REQUEST');
 const actor=await requireReceiptAccountsActor(v.company,request);
 if(['save_account','set_mother','set_active','activate','clear','return'].includes(v.action)&&!actor.snapshot.canManage)throw new AccessError(403,'MASTER_ACCESS_DENIED');
 const result=await receiptAccountsRpc(actor,'app_receipt_accounts_command',{p_action:v.action,p_request_id:uuid(v.requestId),p_payload:v.payload});
 try{const fresh=await requireReceiptAccountsActor('alislah',request);
 return Response.json({result,snapshot:snapshotWithProofLinks(fresh.snapshot)},{headers:privateHeaders});}
 catch{throw new AccessError(503,'COMMAND_RESULT_UNCONFIRMED');}
}catch(error){return accessFailure(error);}}
