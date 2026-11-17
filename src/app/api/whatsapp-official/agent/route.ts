import { AccessError, accessFailure } from '@/lib/security/access';
import {requireManualMedia} from '@/lib/live-chat/manual-media-server';
import { requireAiOwner } from '@/lib/ai-center/server';
import { readJson, privateHeaders } from '@/lib/security/http';

/** Explicit, authenticated tool invocation; no Graph credentials in this server or browser. */
export async function POST(request:Request){
  try{
    const body=await readJson(request,16_384);
    if(body.source==='manual'){
      const manual=await requireManualMedia(request);
      const input=body.input as {conversation_id?:unknown}|undefined;
      if(typeof input?.conversation_id!=='string')throw new AccessError(400,'INVALID_MESSAGE');
      await manual.authorize(input.conversation_id);
      return Response.json(await manual.send({action:'send',request_id:body.request_id,input:body.input}),{headers:privateHeaders});
    }
    const context=await requireAiOwner(request);
    // Enable only with the matching Edge bundle and staff-identity migration.
    if(body.source==='manual'&&process.env.CHAT_COMPOSER_MEDIA_ENABLED!=='true')throw new AccessError(409,'MEDIA_RELEASE_REQUIRED');
    const result=await context.channel('send-whatsapp-message',{request_id:body.request_id,input:body.input,source:body.source==='manual'?'manual':'ai'});
    return Response.json(result,{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
