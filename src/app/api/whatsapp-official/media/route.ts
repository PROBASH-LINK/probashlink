import { AccessError, accessFailure } from '@/lib/security/access';
import {requireManualMedia} from '@/lib/live-chat/manual-media-server';
import { requireAiOwner } from '@/lib/ai-center/server';
import { readBody, privateHeaders } from '@/lib/security/http';
export async function POST(request:Request){
 try{
  const conversation=new URL(request.url).searchParams.get('conversation_id');
  const manual=conversation?await requireManualMedia(request):null;
  if(manual)await manual.authorize(conversation);
  const context=manual?null:await requireAiOwner(request);
  const mime=request.headers.get('content-type')?.split(';')[0];
  if(!['image/png','image/jpeg','application/pdf','video/mp4','audio/ogg','audio/mp4'].includes(mime||''))throw new AccessError(400,'INVALID_MEDIA');
  if((mime==='video/mp4'||mime?.startsWith('audio/'))&&process.env.CHAT_COMPOSER_MEDIA_ENABLED!=='true')throw new AccessError(409,'MEDIA_RELEASE_REQUIRED');
  const bytes=await readBody(request,5_000_000);
  const values={type:mime==='application/pdf'?'document':mime==='video/mp4'?'video':mime?.startsWith('audio/')?'audio':'image',mime,data:Buffer.from(bytes).toString('base64')};
  const result=manual?await manual.send({...values,action:'upload',conversation_id:conversation}):await context!.channel('upload-whatsapp-media',values);
  return Response.json(result,{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
