import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {requireConversationRead} from '@/lib/live-chat/conversation-access';
import {assistanceActor,claimAssistance,speakAssistance} from '@/lib/live-chat/assistance-server';
import {assistanceText} from '@/lib/live-chat/assistance-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=120;
export async function GET(request:Request){try{await assistanceActor(request);return Response.json({enabled:true},{headers:privateHeaders});}catch(e){return accessFailure(e);}}
export async function POST(request:Request){try{
 const actor=await assistanceActor(request);
 if(!request.headers.get('content-type')?.startsWith('application/json'))throw new AccessError(400,'ASSISTANCE_INPUT_INVALID');
 const body=await readJson(request,12000);
 if(Object.keys(body).some(k=>!['conversationId','requestId','action','messageId'].includes(k))||!isUuid(body.conversationId)||!isUuid(body.requestId)||body.action!=='message')throw new AccessError(400,'ASSISTANCE_INPUT_INVALID');
 await requireConversationRead(request,body.conversationId as string);
 if(!isUuid(body.messageId))throw new AccessError(400,'ASSISTANCE_INPUT_INVALID');
 const {data,error}=await actor.supabase.from('whatsapp_messages').select('content,message_type').eq('id',body.messageId).eq('conversation_id',body.conversationId).maybeSingle();
 if(error||!data||data.message_type!=null&&data.message_type!=='text')throw new AccessError(404,'ASSISTANCE_MESSAGE_UNAVAILABLE');
 const text=data.content;
 if(!assistanceText(text))throw new AccessError(400,'ASSISTANCE_TEXT_INVALID');
 await claimAssistance(actor,body.requestId as string,body.action as string);const audio=await speakAssistance(text,request.signal);
 await assistanceActor(request);await requireConversationRead(request,body.conversationId as string);
 return new Response(new Uint8Array(audio.bytes),{headers:{...privateHeaders,'Content-Type':'audio/ogg','X-Assistance-Text-Match':audio.matchesText?'exact':'different','Content-Disposition':'inline; filename="private-playback.ogg"','X-Content-Type-Options':'nosniff'}});
}catch(e){return accessFailure(e);}}
