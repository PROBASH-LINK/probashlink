/** Official WhatsApp reactions use the existing account transport and delivery ledger. */
const uuid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const emojis=['👍','❤️','😂','😮','😢','🙏','✅',''];
export async function chatReaction(body:Record<string,unknown>,ports:{authorize:(id:string)=>Promise<Record<string,unknown>>;rpc:(action:string,data:Record<string,unknown>)=>Promise<Record<string,unknown>>;send:(account:string,payload:Record<string,unknown>)=>Promise<{messages?:{id:string}[]}>}){
 if(!uuid(body.conversation_id)||!uuid(body.message_id)||!uuid(body.request_id)||!emojis.includes(String(body.emoji??'')))return {ok:false,code:'INVALID_REACTION'};
 const actor=await ports.authorize(body.conversation_id as string);
 const job=await ports.rpc('prepare',{...body,requested_by:actor.user_id,session_id:actor.session_id});
 if(!job.ok||job.duplicate)return job;
 let stage='check';
 try{
  const check=await ports.rpc('check',{id:job.id,lease:job.lease});
  if(!check.ok){await ports.rpc('result',{id:job.id,lease:job.lease,code:check.code});return check;}
  stage='send';
  const result=await ports.send(String(job.account_id),{messaging_product:'whatsapp',recipient_type:'individual',to:job.peer,type:'reaction',reaction:{message_id:job.target_wamid,emoji:body.emoji??''},biz_opaque_callback_data:job.id});
  const wamid=result.messages?.[0]?.id;
  if(!wamid?.startsWith('wamid.')||wamid.length>500)throw Error('UNCERTAIN');
  stage='persist';
  await ports.rpc('result',{id:job.id,lease:job.lease,wamid});
  return {ok:true,status:'accepted',job_id:job.id};
 }catch(error){
  const provider=(error as {code?:string})?.code;
  const code=stage==='send'&&/^META_ERROR_\d+$/.test(provider||'')?provider!:'SEND_OUTCOME_UNKNOWN';
  await ports.rpc('result',{id:job.id,lease:job.lease,code});
  return {ok:false,code,status:code==='SEND_OUTCOME_UNKNOWN'?'needs_review':'failed',job_id:job.id};
 }
}




