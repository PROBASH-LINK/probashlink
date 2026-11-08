import {createHash} from 'node:crypto';
import {AccessError,accessFailure} from '@/lib/security/access';
import {readBody,privateHeaders} from '@/lib/security/http';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import {WEBSITE_VOICE_MAX,websiteVoiceActor,websiteVoiceCompany,websiteVoiceServer,websiteVoiceResponse,voiceUuid,websiteVoiceMetadata} from '@/lib/live-chat/website-voice-server';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=120;
function input(request:Request){const q=new URL(request.url).searchParams;if([...q.keys()].some(k=>!['company','conversation','message','request_id','attempt'].includes(k)))throw new AccessError(400,'INVALID_INPUT');const company=websiteVoiceCompany(q.get('company')),conversation=q.get('conversation');if(!voiceUuid(conversation))throw new AccessError(400,'INVALID_INPUT');return {q,company,conversation};}
export async function GET(request:Request){
 try{
  const {q,company,conversation}=input(request),actor=await websiteVoiceActor(request,company);
  if(process.env.WEBSITE_CHAT_VOICE_ENABLED!=='true')return Response.json({composerVoiceEnabled:false},{headers:privateHeaders});
  const server=await websiteVoiceServer();
  if(q.has('message')){const message=q.get('message');if(!voiceUuid(message))throw new AccessError(400,'INVALID_INPUT');const value=await server.rpc(company,'staff-read',{...actor,conversation_id:conversation,message_id:message});return websiteVoiceResponse(await server.read(value.storage_path),request.headers.get('range'));}
  await server.rpc(company,'authorize',{...actor,conversation_id:conversation});return Response.json({composerVoiceEnabled:true},{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  const {q,company,conversation}=input(request),actor=await websiteVoiceActor(request,company);
  if(process.env.WEBSITE_CHAT_VOICE_ENABLED!=='true')throw new AccessError(409,'MEDIA_RELEASE_REQUIRED');
  const requestId=q.get('request_id');if(!voiceUuid(requestId))throw new AccessError(400,'INVALID_INPUT');
  const server=await websiteVoiceServer();await server.rpc(company,'authorize',{...actor,conversation_id:conversation,request_id:requestId});
  const bytes=await readBody(request,WEBSITE_VOICE_MAX),mime=(request.headers.get('content-type')||'').split(';')[0];
  const voice=websiteVoiceMetadata(bytes,mime);if(!voice)throw new AccessError(400,'INVALID_MEDIA');
  const sha256=createHash('sha256').update(bytes).digest('hex');
  const data={...actor,conversation_id:conversation,request_id:requestId,sha256,bytes:bytes.length,duration_ms:voice.durationMs};
  const reserved=await server.rpc(company,'reserve',data);
  if(reserved.state==='sent')return Response.json({ok:true,status:'sent',messageId:reserved.message_id},{headers:privateHeaders});
  await server.store(reserved.storage_path,bytes,sha256);
  const sent=await server.rpc(company,'complete',data);
  return Response.json({ok:true,status:'sent',messageId:sent.message_id},{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
