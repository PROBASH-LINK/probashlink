import 'server-only';
import {AccessError} from '@/lib/security/access';
import {type ThawabetAiContext} from './thawabet-server';
import {parseCommandAction,commandPhone} from '@/lib/ai-center/command-action';
import {verifyCommandApproval} from '@/lib/ai-center/command-approval';
import {requireAiOwner} from '@/lib/ai-center/server';
import {credentials} from '@/lib/ai-center/credentials';
import {isUnsafePublicText} from '@/lib/ai-center/public-agent-policy';
import {companyApprovalOwner} from './company';
import {POST as updateLead} from '@/app/api/companies/thawabet/update/route';
import {POST as sendMessage} from '@/app/api/companies/thawabet/send/route';
import type {CommandResult} from '@/lib/ai-center/command-types';
export async function executeThawabetAction(context:ThawabetAiContext,request:Request,input:Record<string,unknown>):Promise<CommandResult>{
 if(Object.keys(input).some(k=>!['action','requestId','approvalToken'].includes(k)))throw new AccessError(400,'INVALID_COMMAND_ACTION');
 const company=context.company;
 const action=parseCommandAction(input.action),owner=await requireAiOwner(request),secret=await credentials(owner);
 verifyCommandApproval(input.approvalToken,input.requestId,action,companyApprovalOwner(owner.userId,company),secret.gemini_api_key);
 const headers=new Headers(request.headers);headers.set('Content-Type','application/json');headers.delete('content-length');
 if(action.kind==='followup'){
  const read=await context.read('leads',{id:action.leadId,status:'all'});const lead=read.rows?.length===1?read.rows[0]:null;
  if(!lead||lead.name!==action.leadName||(lead.assigned_to||'')!==action.assignedTo)throw new AccessError(409,'COMMAND_RECORD_CHANGED');
  const current=typeof lead.next_followup_date==='string'?lead.next_followup_date.slice(0,10):null;
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka'}).format(new Date());
  if(action.nextDate<today||(Date.parse(action.nextDate)-Date.parse(today))/86400000>366)throw new AccessError(400,'INVALID_FOLLOWUP_DATE');
  if(current===action.nextDate)return {success:true,status:'unchanged',message:'Company lead-এর follow-up তারিখ ইতোমধ্যে এই তারিখে আছে।'};
  if(current!==action.currentDate)throw new AccessError(409,'COMMAND_RECORD_CHANGED');
  const response=await updateLead(new Request(new URL(`/api/companies/${company}/update`,request.url),{method:'POST',headers,body:JSON.stringify({action:'lead.update',id:action.leadId,requestId:input.requestId,expected:{next_followup_date:lead.next_followup_date},patch:{next_followup_date:`${action.nextDate}T09:00:00+06:00`}})}));
  const result=await response.json();if(!response.ok||result.company!==company||result.saved!==true)throw new AccessError(409,'COMMAND_NOT_SAVED');
  return {success:true,status:'saved',message:`Company Lead #${action.leadId}-এর follow-up ${action.nextDate} সংরক্ষিত হয়েছে।`,reference:String(action.leadId)};
 }
 if(action.kind!=='whatsapp'||isUnsafePublicText(action.text))throw new AccessError(400,'INVALID_COMMAND_ACTION');
 const read=await context.read('chats',{field:'id',query:action.conversationId,channel:'whatsapp'});const chat=read.rows?.length===1?read.rows[0]:null;
 if(!chat||commandPhone(chat.phone_number)!==action.to||(chat.contact_name||'Customer')!==action.contactName)throw new AccessError(409,'COMMAND_RECORD_CHANGED');
 const response=await sendMessage(new Request(new URL(`/api/companies/${company}/send?channel=whatsapp`,request.url),{method:'POST',headers,body:JSON.stringify({requestId:input.requestId,conversationId:action.conversationId,body:action.text})}));
 const result=await response.json();
 if(result.company===company&&['accepted','sent','delivered','read','sending'].includes(result.state))return {success:true,status:result.state,message:result.state==='delivered'?'Company মেসেজ পৌঁছেছে।':result.state==='read'?'Company মেসেজ পড়া হয়েছে।':'Company message-এর অনুরোধ গ্রহণ করা হয়েছে। Chat-এ delivery অবস্থা দেখুন।',reference:result.provider_id};
 return {success:false,status:'unknown',message:'পাঠানোর ফল নিশ্চিত হয়নি। আবার পাঠানোর আগে Company Chat-এ অবস্থা যাচাই করুন।'};
}
