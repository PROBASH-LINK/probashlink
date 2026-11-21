/* eslint-disable @typescript-eslint/no-explicit-any -- validated wire objects from two provider protocols */
/** Portable Responses API adapter. Calls remain untrusted proposals; existing
 * callers retain their tool allowlists, tenant checks and approval boundaries. */
type Obj = Record<string, any>;
const obj = (v: unknown): Obj => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('AI_RESPONSE_INVALID'); return v as Obj; };
export const OPENAI_MODEL = 'gpt-6.1-sol';
export const INQUIRY_MODEL = 'gpt-6-luna';
export function isInquiryModel(model: unknown): model is typeof OPENAI_MODEL | typeof INQUIRY_MODEL {
 return model === OPENAI_MODEL || model === INQUIRY_MODEL;
}
function schema(v: unknown): unknown {
 if (Array.isArray(v)) return v.map(schema);
 if (!v || typeof v !== 'object') return v;
 return Object.fromEntries(Object.entries(v).filter(([k])=>!['propertyOrdering'].includes(k)).map(([k,x])=>[k,k==='type'&&typeof x==='string'?x.toLowerCase():schema(x)]));
}
export function responsesBody(raw: unknown, model: string = OPENAI_MODEL) {
 if (!isInquiryModel(model)) throw Error('AI_MODEL_REQUIRED');
 const b=obj(raw), input: Obj[]=[], names=new Set<string>();
 const tools=(b.tools||[]).flatMap((t:Obj)=>(t.functionDeclarations||[]).map((d:Obj)=>{
  if (!/^[a-zA-Z_][\w]{0,63}$/.test(d.name)||names.has(d.name)) throw Error('AI_TOOL_DENIED');
  names.add(d.name); return {type:'function',name:d.name,description:d.description||'',parameters:schema(d.parameters||{type:'OBJECT',properties:{}}),strict:false};
 }));
 const calls=new Map<string,string>(), answered=new Set<string>();
 for(const turn of b.contents||[]) {
  if(!['user','model'].includes(turn.role)||!Array.isArray(turn.parts)) throw Error('AI_INPUT_INVALID');
  const content: Obj[]=[];
  const flush=()=>{if(content.length){input.push({role:turn.role==='model'?'assistant':'user',content:content.splice(0)});}};
  for(const p of turn.parts) {
   if(p.functionCall){flush();const c=obj(p.functionCall);if(!names.has(c.name)||typeof c.id!=='string'||!/^call_[\w-]{1,200}$/.test(c.id)||calls.has(c.id))throw Error('AI_TOOL_DENIED');calls.set(c.id,c.name);input.push({type:'function_call',call_id:c.id,name:c.name,arguments:JSON.stringify(c.args||{})});}
   else if(p.functionResponse){flush();const c=obj(p.functionResponse);if(typeof c.id!=='string'||calls.get(c.id)!==c.name||answered.has(c.id))throw Error('AI_TOOL_DENIED');answered.add(c.id);input.push({type:'function_call_output',call_id:c.id,output:JSON.stringify(c.response)});}
   else if(typeof p.text==='string')content.push({type:turn.role==='model'?'output_text':'input_text',text:p.text});
   else if(p.inlineData&&turn.role==='user'){
    const d=obj(p.inlineData);if(typeof d.data!=='string'||d.data.length>16_000_000||!['application/pdf','image/png','image/jpeg','image/webp'].includes(d.mimeType))throw Error('AI_INPUT_INVALID');
    content.push(d.mimeType==='application/pdf'?{type:'input_file',filename:'reference.pdf',file_data:`data:${d.mimeType};base64,${d.data}`}:{type:'input_image',image_url:`data:${d.mimeType};base64,${d.data}`});
   }else throw Error('AI_INPUT_INVALID');
  }flush();
 }
 if([...calls.keys()].some(id=>!answered.has(id)))throw Error('AI_TOOL_DENIED');
 const instructions=(b.systemInstruction?.parts||[]).map((p:Obj)=>p.text||'').join('\n');
 const budget=b.generationConfig?.maxOutputTokens||1600;
 if(!instructions.trim()||instructions.length>120_000||!input.length||JSON.stringify(input).length>20_000_000||!Number.isSafeInteger(budget)||budget<64||budget>8000)throw Error('AI_INPUT_INVALID');
 const allowed=b.toolConfig?.functionCallingConfig?.allowedFunctionNames;
 const required=b.toolConfig?.functionCallingConfig?.mode==='ANY';
 if(allowed&&(!Array.isArray(allowed)||!allowed.length||allowed.some(n=>!names.has(n))))throw Error('AI_TOOL_DENIED');
 return {model,store:false,instructions,input,reasoning:{effort:'low'},text:{verbosity:'low',...(b.generationConfig?.responseMimeType==='application/json'?{format:{type:'json_object'}}:{})},max_output_tokens:budget,...(tools.length?{tools:allowed?tools.filter((t:Obj)=>allowed.includes(t.name)):tools,parallel_tool_calls:false,tool_choice:required?(allowed?.length===1?{type:'function',name:allowed[0]}:'required'):'auto'}:{})};
}
export function responsesResult(raw:unknown,body:ReturnType<typeof responsesBody>) {
 const r=obj(raw), parts:Obj[]=[], calls=new Set<string>();
 if(r.status!=='completed'||r.error!=null||r.incomplete_details!=null||typeof r.model!=='string'||r.model.replace(/-\d{4}-\d{2}-\d{2}$/,'')!==body.model||!Array.isArray(r.output)||!r.output.length||r.output.length>16)throw Error('AI_REPLY_REVIEW_REQUIRED');
 const names=new Set((body.tools||[]).map((t:Obj)=>t.name));
 for(const rawItem of r.output){const i=obj(rawItem);
  if(i.type==='reasoning')continue;
  if(i.type==='function_call'){
   if(i.status!=='completed'||!names.has(i.name)||typeof i.call_id!=='string'||!/^call_[\w-]{1,200}$/.test(i.call_id)||calls.has(i.call_id)||typeof i.arguments!=='string'||i.arguments.length>50_000)throw Error('AI_TOOL_DENIED');
   calls.add(i.call_id);parts.push({functionCall:{name:i.name,args:obj(JSON.parse(i.arguments)),id:i.call_id}});
  }else if(i.type==='message'&&i.role==='assistant'&&i.status==='completed'&&Array.isArray(i.content)){
   for(const p of i.content){if(p.type!=='output_text'||typeof p.text!=='string'||!p.text.trim()||p.text.length>45_000)throw Error('AI_REPLY_REVIEW_REQUIRED');parts.push({text:p.text});}
  }else throw Error('AI_REPLY_REVIEW_REQUIRED');
 }
 if(!parts.length||parts.length>16||(calls.size&&parts.some(p=>p.text)))throw Error('AI_REPLY_REVIEW_REQUIRED');
 if(body.text.format){if(calls.size)throw Error('AI_TOOL_DENIED');obj(JSON.parse(parts.map(p=>p.text).join('')));}
 return {candidates:[{finishReason:'STOP',content:{role:'model',parts}}]};
}
type OpenAiHttpDiagnostic =
 | 'AI_CREDIT_BALANCE_EXHAUSTED' | 'AI_INSUFFICIENT_QUOTA' | 'AI_RATE_LIMITED'
 | 'AI_HTTP_429' | 'AI_CREDENTIAL_OR_MODEL_REJECTED' | 'AI_PROVIDER_UNAVAILABLE';

class OpenAiHttpError extends Error {
 readonly diagnostic: OpenAiHttpDiagnostic;
 constructor(message: string, diagnostic: OpenAiHttpDiagnostic) {
  super(message);
  this.diagnostic = diagnostic;
 }
}

export function openAiProviderDiagnostic(error: unknown): OpenAiHttpDiagnostic | null {
 return error instanceof OpenAiHttpError ? error.diagnostic : null;
}

async function classify429(response: Response): Promise<OpenAiHttpDiagnostic> {
 const limit = 4096;
 if (!response.body) return 'AI_HTTP_429';
 if (Number(response.headers.get('content-length')) > limit) {
  void response.body.cancel().catch(() => {});
  return 'AI_HTTP_429';
 }
 const reader = response.body.getReader();
 const buffer = new Uint8Array(limit);
 let used = 0;
 let expired = false;
 const timer = setTimeout(() => {
  expired = true;
  void reader.cancel().catch(() => {});
 }, 1500);
 try {
  for (;;) {
   const { done, value } = await reader.read();
   if (expired) return 'AI_HTTP_429';
   if (done) break;
   if (value.byteLength > limit - used) return 'AI_HTTP_429';
   buffer.set(value, used);
   used += value.byteLength;
  }
  const detail = JSON.parse(new TextDecoder().decode(buffer.subarray(0, used)))?.error;
  switch (detail?.code ?? detail?.type) {
   case 'credit_balance_exhausted': return 'AI_CREDIT_BALANCE_EXHAUSTED';
   case 'insufficient_quota': return 'AI_INSUFFICIENT_QUOTA';
   case 'rate_limit_exceeded':
   case 'rate_limit_error': return 'AI_RATE_LIMITED';
   default: return 'AI_HTTP_429';
  }
 } catch {
  return 'AI_HTTP_429';
 } finally {
  clearTimeout(timer);
  void reader.cancel().catch(() => {});
  reader.releaseLock();
 }
}

export async function responsesRequest(key:string,raw:unknown,transport:typeof fetch=fetch,model: string = OPENAI_MODEL){
 if(!/^sk-[A-Za-z0-9_-]{20,512}$/.test(key))throw Error('AI_KEY_REQUIRED');
 const body=responsesBody(raw, model);
 const response=await transport('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(30_000)});
 if (!response.ok) {
  if (response.status === 429) throw new OpenAiHttpError('AI_RATE_LIMITED', await classify429(response));
  void response.body?.cancel().catch(() => {});
  const code = response.status === 401 || response.status === 403 ? 'AI_CREDENTIAL_OR_MODEL_REJECTED' : 'AI_PROVIDER_UNAVAILABLE';
  throw new OpenAiHttpError(code, code);
 }
 if(!response.body)throw Error('AI_RESPONSE_INVALID');const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const v=await reader.read();if(v.done)break;size+=v.value.byteLength;if(size>1_000_000){await reader.cancel();throw Error('AI_RESPONSE_TOO_LARGE');}chunks.push(v.value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.byteLength;}
 return responsesResult(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),body);
}



