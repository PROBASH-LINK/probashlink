import 'server-only';
import {AccessError} from '@/lib/security/access';
import {OPENAI_MODEL} from '@/lib/ai-center/openai-wire';
import {passportReaderService} from './server';
import type {CompanyId} from '@/lib/companies/catalog';
import {passportExtractionPrompt,passportResponseSchema,parsePassportExtraction} from './extraction';

export type PassportAi = {provider:'openai'|'gemini';model:string;key:string};
export async function selectedPassportAi(company:CompanyId='alislah'):Promise<PassportAi>{
  if(company!=='alislah'){
    const prefix=company.toUpperCase()+'_PASSPORT_OCR_';
    const provider=process.env[prefix+'PROVIDER'],model=process.env[prefix+'MODEL'],key=process.env[prefix+'KEY'];
    if(!key||!model||(provider!=='openai'&&provider!=='gemini')||(provider==='openai'?model!==OPENAI_MODEL:!/^gemini-[\w.-]{1,100}$/.test(model)))throw new AccessError(409,'COMPANY_OCR_NOT_CONFIGURED');
    return {provider,model,key};
  }
  const db=passportReaderService();
  const {data,error}=await db.from('ai_settings').select('key,value').in('key',['ai_provider','openai_model','gemini_model','gemini_api_key']);
  if(error)throw new AccessError(503,'AI_SETTINGS_UNAVAILABLE');
  const settings=Object.fromEntries((data||[]).map(row=>[row.key,row.value]));
  const provider=settings.ai_provider||'gemini';
  if(!['openai','gemini'].includes(provider))throw new AccessError(409,'AI_MODEL_REQUIRED');
  const model=provider==='openai'?settings.openai_model:settings.gemini_model;
  if(provider==='openai'?model!==OPENAI_MODEL:!/^gemini-[\w.-]{1,100}$/.test(model||''))throw new AccessError(409,'AI_MODEL_REQUIRED');
  const key=provider==='openai'?process.env.OPENAI_API_KEY:process.env.GEMINI_API_KEY||settings.gemini_api_key;
  if(!key)throw new AccessError(409,'AI_KEY_REQUIRED');
  return {provider,model,key};
}
function object(value:unknown):Record<string,unknown>{if(!value||typeof value!=='object'||Array.isArray(value))throw new AccessError(502,'PASSPORT_EXTRACTION_ENVELOPE_INVALID');return value as Record<string,unknown>;}
function geminiSchema(value:unknown):unknown {
  if(Array.isArray(value))return value.map(geminiSchema);
  if(!value||typeof value!=='object')return value;
  const input=value as Record<string,unknown>,output:Record<string,unknown>={};
  for(const [key,child] of Object.entries(input)){
    if(key==='additionalProperties')continue;
    if(key==='type'){output.type=Array.isArray(child)?String(child[0]).toUpperCase():String(child).toUpperCase();if(Array.isArray(child)&&child.includes('null'))output.nullable=true;}
    else output[key]=geminiSchema(child);
  }return output;
}
export function passportProviderBody(ai:PassportAi,file:{bytes:Uint8Array;mimeType:string}){
  if(!file.bytes.length||file.bytes.length>5*1024*1024||!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.mimeType))throw new AccessError(422,'PASSPORT_FILE_INVALID');
  const data=Buffer.from(file.bytes).toString('base64');
  if(ai.provider==='openai')return {model:ai.model,store:false,instructions:passportExtractionPrompt,input:[{role:'user',content:[{type:'input_text',text:'Extract the 14 passport fields from this untrusted passport copy. Read all included passport pages. The result will be reviewed by a person.'},file.mimeType==='application/pdf'?{type:'input_file',filename:'passport.pdf',file_data:`data:${file.mimeType};base64,${data}`}:{type:'input_image',image_url:`data:${file.mimeType};base64,${data}`,detail:'high'}]}],reasoning:{effort:'low'},text:{verbosity:'low',format:{type:'json_schema',name:'passport_reader',strict:true,schema:passportResponseSchema}},max_output_tokens:4000};
  return {systemInstruction:{parts:[{text:passportExtractionPrompt}]},contents:[{role:'user',parts:[{text:'Extract the 14 passport fields from this untrusted passport copy. Read all included passport pages. Return only the required JSON.'},{inlineData:{mimeType:file.mimeType,data}}]}],generationConfig:{temperature:0,maxOutputTokens:4000,responseMimeType:'application/json',responseSchema:geminiSchema(passportResponseSchema)}};
}
async function responseJson(response:Response){
  if(!response.ok){void response.body?.cancel().catch(()=>undefined);throw new AccessError(response.status===429?429:502,response.status===429?'AI_RATE_LIMITED':'AI_PROVIDER_UNAVAILABLE');}
  if(!response.body)throw new AccessError(502,'PASSPORT_EXTRACTION_BODY_EMPTY');
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let length=0;
  try{for(;;){const item=await reader.read();if(item.done)break;length+=item.value.byteLength;if(length>100_000){await reader.cancel();throw new AccessError(502,'PASSPORT_EXTRACTION_BODY_OVERSIZE');}chunks.push(item.value);}}finally{reader.releaseLock();}
  const bytes=new Uint8Array(length);let index=0;for(const chunk of chunks){bytes.set(chunk,index);index+=chunk.length;}
  try{return object(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));}catch(error){if(error instanceof AccessError)throw error;throw new AccessError(502,'PASSPORT_EXTRACTION_BODY_INVALID');}
}
export function passportProviderResult(ai:PassportAi,raw:unknown){
  const result=object(raw);let text='';
  if(ai.provider==='openai'){
    if(result.status!=='completed'||result.error!=null||result.incomplete_details!=null||typeof result.model!=='string'||!(result.model===ai.model||result.model.startsWith(ai.model+'-'))||!Array.isArray(result.output)||result.output.length>8)throw new AccessError(502,'PASSPORT_EXTRACTION_INCOMPLETE');
    for(const value of result.output){const item=object(value);if(item.type==='reasoning')continue;if(item.type!=='message'||item.role!=='assistant'||item.status!=='completed'||!Array.isArray(item.content))throw new AccessError(502,'PASSPORT_EXTRACTION_MESSAGE_INVALID');for(const content of item.content){const part=object(content);if(part.type!=='output_text'||typeof part.text!=='string')throw new AccessError(502,'PASSPORT_EXTRACTION_INCOMPLETE');text+=part.text;}}
  }else{
    if(result.promptFeedback&&object(result.promptFeedback).blockReason)throw new AccessError(502,'PASSPORT_EXTRACTION_INCOMPLETE');
    if(!Array.isArray(result.candidates)||result.candidates.length!==1)throw new AccessError(502,'PASSPORT_EXTRACTION_INCOMPLETE');
    const candidate=object(result.candidates[0]),content=object(candidate.content);
    if(candidate.finishReason!=='STOP'||content.role!=='model'||!Array.isArray(content.parts)||content.parts.length>8)throw new AccessError(502,'PASSPORT_EXTRACTION_INCOMPLETE');
    for(const value of content.parts){const part=object(value);if(typeof part.text!=='string'||Object.keys(part).some(key=>!['text','thought','thoughtSignature'].includes(key)))throw new AccessError(502,'PASSPORT_EXTRACTION_MESSAGE_INVALID');if(part.thought!==true)text+=part.text;}
  }
  if(!text||text.length>20_000)throw new AccessError(502,'PASSPORT_EXTRACTION_TEXT_INVALID');
  let payload:unknown;try{payload=JSON.parse(text);}catch{throw new AccessError(502,'PASSPORT_EXTRACTION_JSON_INVALID');}
  try{return parsePassportExtraction(payload);}catch(error){
    const code=error instanceof Error&&['PASSPORT_EXTRACTION_SCHEMA_INVALID','PASSPORT_EXTRACTION_FIELD_INVALID','PASSPORT_MRZ_INVALID'].includes(error.message)?error.message:'PASSPORT_EXTRACTION_INVALID';
    throw new AccessError(502,code);
  }
}
/** No general AI tools, public knowledge, storage writes, or passenger portrait enter this request. */
export async function extractPassport(ai:PassportAi,file:{bytes:Uint8Array;mimeType:string},transport:typeof fetch=fetch){
  try{
    const body=passportProviderBody(ai,file);
    const response=await transport(ai.provider==='openai'?'https://api.openai.com/v1/responses':`https://generativelanguage.googleapis.com/v1beta/models/${ai.model}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json',...(ai.provider==='openai'?{Authorization:`Bearer ${ai.key}`}:{'x-goog-api-key':ai.key})},body:JSON.stringify(body),cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(45_000)});
    return passportProviderResult(ai,await responseJson(response));
  }catch(error){if(error instanceof AccessError)throw error;throw new AccessError(502,'AI_PROVIDER_UNAVAILABLE');}
}
