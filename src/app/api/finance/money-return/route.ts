import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {moneyReturnRequest,moneyReturnReceipt} from '@/lib/finance/money-return';

export async function POST(request:Request) {
  try {
    if(previewRuntime(process.env))throw new AccessError(403,'PREVIEW_READ_ONLY');
    const actor=await requirePermission('finance.approve',request);
    let input;
    try{input=moneyReturnRequest(await readJson(request,32_768));}
    catch(error){if(error instanceof AccessError)throw error;throw new AccessError(400,'INVALID_MONEY_RETURN_REQUEST');}
    const {requestId,country,...command}=input;
    const {data,error}=await actor.supabase.rpc('app_record_money_return',{p_organization_id:actor.organizationId,p_request_id:requestId,p_country:country,p_command:command});
    if(error){
      const sqlFailure=typeof error.code==='string'&&/^[0-9A-Z]{5}$/.test(error.code)&&!error.code.startsWith('PGRST');
      const safeCode=typeof error.message==='string'&&/^RETURN_[A-Z_]+$/.test(error.message)?error.message:'RETURN_NOT_CONFIRMED';
      return Response.json({success:false,committed:sqlFailure?false:null,error:safeCode},{status:error.code==='42501'?403:sqlFailure?409:503,headers:privateHeaders});
    }
    const receipt=moneyReturnReceipt(data,input);
    if(!receipt)return Response.json({success:false,committed:null,error:'RETURN_NOT_CONFIRMED'},{status:503,headers:privateHeaders});
    return Response.json({success:true,committed:true,...receipt},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
