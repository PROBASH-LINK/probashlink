import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {AccessError,requirePermission} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {assistancePilotActor,assistanceText} from './assistance-policy';
import {synthesizeVoice} from './assistance-voice';

export async function assistanceActor(request:Request){
 const actor=await requirePermission('portal.management',request);
 const {data,error}=await actor.supabase.rpc('app_passport_reader_actor',{p_company:'alislah'});
 if(error)throw new AccessError(403,'ASSISTANCE_ACCESS_DENIED');
 if(!assistancePilotActor(data))throw new AccessError(403,'ASSISTANCE_ACCESS_DENIED');
 return actor;
}
export async function claimAssistance(actor:Awaited<ReturnType<typeof assistanceActor>>,id:string,action:string){
 if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
 const {data,error}=await actor.supabase.rpc('app_chat_assistance_claim',{p_request:id,p_action:action});
 if(error||data!==true)throw new AccessError(error?.code==='P0429'?429:error?.code==='42501'?403:503,error?.code==='P0429'?'ASSISTANCE_RATE_LIMIT':'ASSISTANCE_UNAVAILABLE');
}
async function key(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(url!==ownerPilotOrigin||!secret)throw new AccessError(503,'ASSISTANCE_NOT_CONFIGURED');
 const client=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})}});
 const {data,error}=await client.rpc('ai_openai_config');
 if(error||typeof data?.key!=='string'||!/^sk-\S{20,}$/.test(data.key))throw new AccessError(503,'ASSISTANCE_NOT_CONFIGURED');
 return data.key as string;
}
/** Reuse the dashboard's existing audio models and managed credential. No customer sending. */
export async function speakAssistance(text:string,signal:AbortSignal){
 if(!assistanceText(text))throw new AccessError(400,'ASSISTANCE_TEXT_INVALID');
 try{const value=await synthesizeVoice(await key(),text,'alislah',(input,init)=>fetch(input,{...init,signal:AbortSignal.any([signal,init?.signal??AbortSignal.timeout(60000)])}));return {bytes:value.bytes,matchesText:value.matchesText};}
 catch(e){if(e instanceof AccessError)throw e;throw new AccessError(502,'ASSISTANCE_PROVIDER_UNAVAILABLE');}
}
