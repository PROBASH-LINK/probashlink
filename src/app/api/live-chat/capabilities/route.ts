import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {requireManualMedia} from '@/lib/live-chat/manual-media-server';
import {requireAiOwner} from '@/lib/ai-center/server';
import {privateHeaders} from '@/lib/security/http';
import {requireConversationRead} from '@/lib/live-chat/conversation-access';
import {authConfiguration} from '@/lib/security/auth-config';

export async function GET(request:Request){
 try{
  await requirePermission('portal.management',request);
  const id=new URL(request.url).searchParams.get('conversation');
  const conversation=id?await requireConversationRead(request,id):null;
  let manualMedia=false;
  try{if(!conversation||/^(?:[1-9][0-9]{7,14}|fb:[0-9]{5,30}:[0-9]{5,30})$/.test(conversation.phone_number)){const manual=await requireManualMedia(request);await manual.authorize(id);manualMedia=true;}}catch(error){if(!(error instanceof AccessError&&error.status===403))throw error;}
  const {preview}=await authConfiguration();
  // Preview permits local capture/review after the real entitlement check.
  // The manual media POST boundary still rejects every preview send.
  const messenger=conversation?.phone_number.startsWith('fb:')===true;
  const composerMediaEnabled=manualMedia&&(preview||(process.env.CHAT_COMPOSER_MEDIA_ENABLED==='true'&&(!messenger||process.env.CHAT_MESSENGER_MEDIA_ENABLED==='true')));
  const attachmentReason=composerMediaEnabled?null:manualMedia?'CHANNEL_NOT_ENABLED':conversation&&/^(?:[1-9][0-9]{7,14}|fb:[0-9]{5,30}:[0-9]{5,30})$/.test(conversation.phone_number)?'NOT_AUTHORIZED':'CHANNEL_NOT_ENABLED';
  const permissions={read:!!conversation,reply:!!conversation,attachments:!!conversation&&composerMediaEnabled};
  try{await requireAiOwner(request);return Response.json({aiMedia:true,adminSettings:true,permissions,attachmentReason,preview,manualMedia,composerMediaEnabled},{headers:privateHeaders});}
  catch(error){if(error instanceof AccessError&&error.status===403)return Response.json({aiMedia:false,adminSettings:false,permissions,attachmentReason,preview,manualMedia,composerMediaEnabled},{headers:privateHeaders});throw error;}
 }catch(error){return accessFailure(error);}
}
