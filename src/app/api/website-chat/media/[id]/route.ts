import {cookies} from 'next/headers';
import {AccessError,accessFailure} from '@/lib/security/access';
import {publicChatCompany} from '@/lib/companies/public-chat-company';
import {websiteVoiceCookie,websiteVoiceTokenHash,websiteVoiceServer,websiteVoiceResponse,voiceUuid} from '@/lib/live-chat/website-voice-server';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=60;
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  if(process.env.WEBSITE_CHAT_VOICE_ENABLED!=='true')throw new AccessError(404,'MEDIA_UNAVAILABLE');
  const q=new URL(request.url).searchParams;if([...q.keys()].some(k=>k!=='company'))throw new AccessError(400,'INVALID_INPUT');
  const company=publicChatCompany(request.headers.get('host')||new URL(request.url).host,q.get('company')||undefined),{id}=await params;
  if(!company||!voiceUuid(id))throw new AccessError(404,'MEDIA_UNAVAILABLE');
  const token=(await cookies()).get(websiteVoiceCookie(company))?.value;
  if(!token||!/^[a-f0-9]{64}$/.test(token))throw new AccessError(401,'SESSION_EXPIRED');
  const server=await websiteVoiceServer(),value=await server.rpc(company,'guest-read',{token:websiteVoiceTokenHash(token),message_id:id});
  return websiteVoiceResponse(await server.read(value.storage_path),request.headers.get('range'));
 }catch(error){return accessFailure(error);}
}
