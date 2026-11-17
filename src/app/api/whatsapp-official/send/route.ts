import {requireConversationRead} from '@/lib/live-chat/conversation-access';
import { AccessError, accessFailure, requirePermission } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { readJson, recordId, textField } from '@/lib/security/http';

export async function POST(request: Request) {
  let deliveryStarted=false;
  try {
    const context = await requirePermission('portal.management',request);
    const body = await readJson(request);
    const conversationId = recordId(body.conversation_id);
    const message = textField(body.message_text, 1900);
    const requestId = recordId(body.request_id);
    if (!/^[a-f0-9-]{36}$/.test(conversationId) || !/^[a-f0-9-]{36}$/.test(requestId)) throw new AccessError(400,'INVALID_MESSAGE');
    // Recipient, channel and sender identity are resolved by the verified backend.
    const config=await authConfiguration();
    if(config.preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
    await requireConversationRead(request,conversationId);
    const {data:{session}}=await context.supabase.auth.getSession();
    if(!session||session.user.id!==context.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
    deliveryStarted=true;
    const result=await fetch(`${config.url}/functions/v1/ai-channel/chat`,{method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({conversation_id:conversationId,request_id:requestId,message_text:message}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(40000)});
    const data=await result.json();
    if(!result.ok)throw new AccessError(result.status,['RESPONSE_WINDOW_CLOSED','SEND_NEEDS_REVIEW','NOT_AUTHORIZED','RATE_LIMITED'].includes(data.error)?data.error:'CHAT_SEND_FAILED');
    if(data.success!==true)throw new AccessError(409,'SEND_NEEDS_REVIEW');
    return Response.json(data,{headers:{'Cache-Control':'private, no-store','Vary':'Cookie'}});
  } catch (error) {
    return accessFailure(deliveryStarted&&!(error instanceof AccessError)?new AccessError(409,'SEND_NEEDS_REVIEW'):error);
  }
}
