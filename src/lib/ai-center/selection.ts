import 'server-only';
import {AccessError} from '@/lib/security/access';
import type {AiContext} from './server';
import {credentials} from './credentials';
import {OPENAI_MODEL} from './openai-wire';
export async function selectedAi(context:AiContext){
 const [secrets,result]=await Promise.all([credentials(context),context.db.from('ai_settings').select('key,value').in('key',['ai_provider','openai_model','gemini_model'])]);
 if(result.error)throw new AccessError(503,'AI_SETTINGS_UNAVAILABLE');
 const settings=Object.fromEntries((result.data||[]).map(r=>[r.key,r.value]));
 const provider=settings.ai_provider||'gemini';
 if(!['gemini','openai'].includes(provider))throw new AccessError(409,'AI_MODEL_REQUIRED');
 const model=provider==='openai'?settings.openai_model:settings.gemini_model;
 if(provider==='openai'?model!==OPENAI_MODEL:!/^gemini-[\w.-]{1,100}$/.test(model||''))throw new AccessError(409,'AI_MODEL_REQUIRED');
 const key=provider==='openai'?process.env.OPENAI_API_KEY||'':secrets.gemini_api_key;
 if(!key)throw new AccessError(409,'AI_KEY_REQUIRED');
 return {provider,model: model as string,key};
}
