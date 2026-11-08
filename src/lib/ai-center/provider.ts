import 'server-only';
import { AccessError } from '@/lib/security/access';
import {responsesRequest,OPENAI_MODEL} from './openai-wire';

const origin = 'https://generativelanguage.googleapis.com/v1beta';
export async function availableOpenAiModels(key:string){
  if(!/^sk-[A-Za-z0-9_-]{20,512}$/.test(key))throw new AccessError(409,'AI_KEY_REQUIRED');
  try {
    const response=await fetch('https://api.openai.com/v1/models/gpt-6.1-sol',{headers:{Authorization:`Bearer ${key}`},cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(15_000)});
    if(!response.ok)throw new AccessError(response.status===429?429:502,response.status===429?'AI_RATE_LIMITED':'AI_CREDENTIAL_OR_MODEL_REJECTED');
    const text=await response.text();if(text.length>50_000||JSON.parse(text)?.id!==OPENAI_MODEL)throw new AccessError(502,'AI_MODEL_REQUEST_REJECTED');
    return [{id:OPENAI_MODEL,name:'GPT-6.1 Sol'}];
  }catch(error){if(error instanceof AccessError)throw error;throw new AccessError(502,'AI_PROVIDER_UNAVAILABLE');}
}
export async function googleRequest(path: string, key: string, body?: unknown) {
  if(path===`/models/${OPENAI_MODEL}:generateContent`&&body){try{return await responsesRequest(key,body);}catch(error){const code=error instanceof Error&&/^AI_[A-Z_]+$/.test(error.message)?error.message:'AI_PROVIDER_UNAVAILABLE';throw new AccessError(code==='AI_RATE_LIMITED'?429:502,code);}}
  if (!key) throw new AccessError(409, 'AI_KEY_REQUIRED');
  if (!/^\/(?:models(?:\?pageSize=100(?:&pageToken=[\w%.-]+)?)?|models\/[a-zA-Z0-9._-]+:generateContent)$/.test(path)) throw new AccessError(400, 'INVALID_MODEL');
  const response = await fetch(origin + path, { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new AccessError(response.status === 429 ? 429 : 502, response.status === 429 ? 'AI_RATE_LIMITED' : response.status === 400 || response.status === 401 || response.status === 403 ? 'AI_CREDENTIAL_OR_MODEL_REJECTED' : 'AI_PROVIDER_UNAVAILABLE');
  // Only bounded public model metadata or generated text is consumed.
  const text = await response.text();
  if (text.length > 1_000_000) throw new AccessError(502, 'AI_RESPONSE_TOO_LARGE');
  return JSON.parse(text);
}
export async function availableModels(key: string) {
  const data = await googleRequest('/models?pageSize=100', key);
  return (Array.isArray(data.models) ? data.models : []).filter((model: {name?: string; supportedGenerationMethods?: string[]}) => /^models\/gemini-[a-zA-Z0-9._-]+$/.test(model.name || '') && model.supportedGenerationMethods?.includes('generateContent')).map((model: {name: string; displayName?: string}) => ({ id: model.name.replace('models/', ''), name: model.displayName || model.name.replace('models/', '') }));
}
