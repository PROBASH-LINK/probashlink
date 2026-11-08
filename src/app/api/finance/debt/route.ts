import {debtContext} from '@/lib/finance/debt-server';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson,textField,recordId} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
export const dynamic='force-dynamic';
function dbError(error:{message:string;code?:string}):never{
 const known=['EXCEEDS_DEBT','INSUFFICIENT_SAVINGS','FUTURE_DATE','PASSPORT_NOT_READY'];
 throw new AccessError(error.code==='42501'?403:known.includes(error.message)?409:503,known.includes(error.message)?error.message:'DEBT_SAVE_UNAVAILABLE');
}
export async function GET(request:Request){try{
 const db=await debtContext(request);const page=Number(new URL(request.url).searchParams.get('page')||0);
 if(!Number.isInteger(page)||page<0||page>10000)throw new AccessError(400,'INVALID_PAGE');
 const [summary,history]=await Promise.all([db.rpc('app_debt_summary'),db.from('debt_repayments').select('id,amount,paid_on,source,note,created_at',{count:'exact'}).order('paid_on',{ascending:false}).order('created_at',{ascending:false}).range(page*50,page*50+49)]);
 if(summary.error)dbError(summary.error);if(history.error)dbError(history.error);
 return Response.json({summary:summary.data,payments:history.data,count:history.count},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
export async function POST(request:Request){try{
 const db=await debtContext(request);const body=await readJson(request,4096);
 if(body.action==='deposit'){
  const id=recordId(body.passportId);if(!/^\d+$/.test(id))throw new AccessError(400,'INVALID_PASSPORT');
  const {data,error}=await db.rpc('app_record_debt_saving',{p_passport_id:id});if(error)dbError(error);
  return Response.json(data,{headers:privateHeaders});
 }
 const id=request.headers.get('idempotency-key');if(!isUuid(id))throw new AccessError(400,'IDEMPOTENCY_KEY_REQUIRED');
 const amountText=textField(body.amount,20);if(!/^\d+(\.\d{1,2})?$/.test(amountText))throw new AccessError(400,'INVALID_AMOUNT');
 const amount=Number(amountText);if(!Number.isFinite(amount)||amount<=0||amount>11800000)throw new AccessError(400,'INVALID_AMOUNT');
 const paid_on=textField(body.paidOn,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(paid_on)||!Number.isFinite(Date.parse(paid_on))||new Date(paid_on).toISOString().slice(0,10)!==paid_on)throw new AccessError(400,'INVALID_DATE');
 const source=body.source;if(source!=='savings'&&source!=='other')throw new AccessError(400,'INVALID_SOURCE');
 const note=textField(body.note??'',500,false);
 const {error}=await db.from('debt_repayments').insert({id,amount,paid_on,source,note});
 if(error&&error.code!=='23505')dbError(error);
 const saved=await db.from('debt_repayments').select('id,amount,paid_on,source,note').eq('id',id).single();
 if(saved.error)dbError(saved.error);
 if(Number(saved.data.amount)!==amount||saved.data.paid_on!==paid_on||saved.data.source!==source||saved.data.note!==note)throw new AccessError(409,'IDEMPOTENCY_CONFLICT');
 return Response.json({success:true,payment:saved.data},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
