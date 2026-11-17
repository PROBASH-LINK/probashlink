import {createDashboardReader} from '@/lib/security/dashboard-reader';
import {AccessError,accessFailure} from '@/lib/security/access';
import {readJson,recordId,textField} from '@/lib/security/http';
import {normalizePhone} from '@/lib/phone';
import {POST as sendOfficial} from '@/app/api/whatsapp-official/send/route';
export async function POST(request:Request){try{
 const input=await readJson(request,8000);
 if(Object.keys(input).some(k=>!['lead_id','message_text','request_id'].includes(k)))throw new AccessError(400,'INVALID_MESSAGE');
 const leadId=recordId(input.lead_id),message=textField(input.message_text,1900),requestId=recordId(input.request_id);
 if(!/^[1-9]\d*$/.test(leadId))throw new AccessError(400,'INVALID_LEAD');
 const read=await createDashboardReader(request);
 const result=await read('leads',new URLSearchParams({select:'id,mobile,assigned_to',id:`eq.${leadId}`,limit:'1'}));
 const [lead]=await result.json();if(!lead)throw new AccessError(403,'NOT_AUTHORIZED');
 const phone=normalizePhone(String(lead.mobile||''));if(!/^[1-9]\d{7,14}$/.test(phone))throw new AccessError(400,'INVALID_PHONE');
 const variants=[phone,`+${phone}`];if(phone.startsWith('880'))variants.push(phone.slice(2));
 const c=await read('whatsapp_conversations',new URLSearchParams({select:'id,assigned_staff',phone_number:`in.(${variants.map(v=>JSON.stringify(v)).join(',')})`,limit:'2'}));
 const rows=await c.json();
 if(!rows.length)throw new AccessError(409,'TEMPLATE_REQUIRED');
 if(rows.length!==1||!lead.assigned_to||String(rows[0].assigned_staff||'').trim().toLowerCase()!==String(lead.assigned_to).trim().toLowerCase())throw new AccessError(409,'CONVERSATION_CONFLICT');
 // Reuse the existing authorized send path, including Meta window and retry checks.
 return sendOfficial(new Request(new URL('/api/whatsapp-official/send',request.url),{method:'POST',headers:request.headers,body:JSON.stringify({conversation_id:rows[0].id,message_text:message,request_id:requestId})}));
}catch(error){return accessFailure(error);}}
