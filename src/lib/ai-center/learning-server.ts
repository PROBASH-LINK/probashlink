import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {isUnsafePublicText} from './public-agent-policy';
import {learningContext} from './learning-context';
import {learningWorkerPrompts} from './learning-prompts';
import {comparisonCases,type ComparisonCase} from './learning-model';
import {evaluationReferences,comparisonIssues} from './learning-evaluation';
export async function learningAccess(company:unknown,request:Request){
 if(!isCompanyId(company))throw new AccessError(400,'INVALID_COMPANY');
 const actor=await requireMasterOwner(request),config=await authConfiguration();
 if(config.url!==ownerPilotOrigin)throw new AccessError(403,'MASTER_ACCESS_DENIED');
 const {data:{session}}=await actor.supabase.auth.getSession();
 if(!session||session.user.id!==actor.user.id)throw new AccessError(401,'SIGN_IN_REQUIRED');
 async function rpc(name:'app_ai_learning_read'|'app_ai_learning_write',input:Record<string,unknown>={}){
  if(name==='app_ai_learning_write'&&previewRuntime(process.env))throw new AccessError(403,'PREVIEW_READ_ONLY');
  const response=await fetch(`${config.url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:config.key,Authorization:`Bearer ${session!.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({p_company:company,...input}),cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)});
  const value=await response.json();
  if(!response.ok)throw new AccessError(value.code==='42501'?403:value.code==='22023'?400:value.code==='PT409'?409:503,/^[A-Z_]{4,80}$/.test(value.message||'')?value.message:'LEARNING_UNAVAILABLE');
  if(value.company!==company)throw new AccessError(503,'LEARNING_COMPANY_MISMATCH');
  return value;
 }
 // Database independently verifies active session, protected owner mapping and company membership.
 return {company,actor,rpc,read:(view='state',filters:Record<string,unknown>={})=>rpc('app_ai_learning_read',{p_view:view,p_filters:filters}),write:(requestId:string,operation:string,data:Record<string,unknown>)=>rpc('app_ai_learning_write',{p_request:requestId,p_operation:operation,p_data:data})};
}
function evaluator(){const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!key)throw new AccessError(503,'LEARNING_SERVER_NOT_READY');return createClient(ownerPilotOrigin,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(url,init)=>fetch(url,{...init,cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)})}});}
type EvalContext=Awaited<ReturnType<typeof learningAccess>>;
type Claim={claim:string;snapshot:{facts:unknown;rules:string;model:string;provider:string;version:string};draft:{id:string;lesson:string};activeLessons:unknown;question:string};
async function answer(key:string,instructions:string,question:string){
 if(new TextEncoder().encode(instructions+question).length>7800)throw Error('EVALUATION_CONTEXT_TOO_LARGE');
 const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({model:'gpt-6.1-sol',store:false,service_tier:'default',instructions,input:[{role:'user',content:question}],reasoning:{effort:'low'},text:{verbosity:'low'},max_output_tokens:1600}),cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(15000)});
 if(!response.ok){void response.body?.cancel();throw Error(response.status===429?'AI_RATE_LIMITED':'AI_PROVIDER_REJECTED');}
 const raw=await response.text();if(raw.length>100000)throw Error('AI_RESPONSE_TOO_LARGE');
 const v=JSON.parse(raw);if(v.status!=='completed'||v.error||v.incomplete_details||!/^gpt-6\.1-sol(?:-\d{4}-\d{2}-\d{2})?$/.test(v.model||'')||!Array.isArray(v.output))throw Error('AI_COMPARISON_INCOMPLETE');
 const parts:string[]=[];
 for(const item of v.output){if(item.type==='reasoning')continue;if(item.type!=='message'||item.role!=='assistant'||item.status!=='completed'||!Array.isArray(item.content))throw Error('AI_COMPARISON_INCOMPLETE');for(const p of item.content){if(p.type!=='output_text'||typeof p.text!=='string')throw Error('AI_COMPARISON_INCOMPLETE');parts.push(p.text);}}
 const text=parts.join('').trim();if(!text||text.length>2400||isUnsafePublicText(text))throw Error('AI_COMPARISON_REVIEW_REQUIRED');
 return {text,input:Number(v.usage?.input_tokens)||0,output:Number(v.usage?.output_tokens)||0};
}
export async function runLearningComparison(context:EvalContext,id:string){
 if(previewRuntime(process.env))throw new AccessError(403,'PREVIEW_READ_ONLY');
 const key=process.env.OPENAI_API_KEY;if(!key||!/^sk-[\w-]{20,512}$/.test(key))throw new AccessError(503,'AI_KEY_REQUIRED');
 await context.read(); // Recheck actual owner/session before service claim.
 const service=evaluator();
 const {data,error}=await service.rpc('app_ai_learning_evaluation_claim',{p_company:context.company,p_evaluation:id,p_actor:context.actor.user.id});
 if(error||!data?.claim)throw new AccessError(409,'EVALUATION_ALREADY_STARTED');
 const claim=data as Claim;const started=Date.now();let requests=0,inputTokens=0,outputTokens=0;
 try{
  if(claim.snapshot.model!=='gpt-6.1-sol'||claim.snapshot.provider!=='openai'||isUnsafePublicText(claim.question))throw Error('EVALUATION_INPUT_REVIEW_REQUIRED');
  const baselineStyle=learningContext(claim.activeLessons);const active=Array.isArray(claim.activeLessons)?claim.activeLessons.filter(x=>x.id!==claim.draft.id):[];const style=learningContext([...active,{text:claim.draft.lesson}]);if(!style)throw Error('LESSON_REVIEW_REQUIRED');
  const results:ComparisonCase[]=[];
  for(const item of comparisonCases){
   if(Date.now()-started>180000)throw Error('EVALUATION_TIME_LIMIT');
   const question=item.id==='requested_fee'?claim.question:item.question;
   const references=evaluationReferences(claim.snapshot.facts,question+' '+claim.question);
   // Both versions use identical selected approved public facts. Private Master guidance is hashed
   // for stale detection, but is not copied into new evaluation calls. Existing live workers keep it.
   const instructions=learningWorkerPrompts[context.company]+'\nSelected approved public references:\n'+JSON.stringify(references);
   if(isUnsafePublicText(instructions)||new TextEncoder().encode(instructions+style+question).length>7800)throw Error('EVALUATION_CONTEXT_REVIEW_REQUIRED');
   await context.read();
   requests++;const current=await answer(key,instructions+baselineStyle,question);inputTokens+=current.input;outputTokens+=current.output;
   requests++;const candidate=await answer(key,instructions+style,question);inputTokens+=candidate.input;outputTokens+=candidate.output;
   const issues=comparisonIssues(candidate.text,references.join('\n'),item.id,question);
   results.push({id:item.id,title:item.title,question,current:current.text,candidate:candidate.text,criticalPass:issues.length===0,issues});
  }
  const {data:saved,error:saveError}=await service.rpc('app_ai_learning_evaluation_record',{p_company:context.company,p_evaluation:id,p_claim:claim.claim,p_results:{cases:results,requests,inputTokens,outputTokens,estimatedUsd:(inputTokens*2+outputTokens*10)/1e6,pricingDate:'2026-10-26',context:'selected_approved_references_v2'},p_error:null});
  if(saveError||saved!==true)throw Error('EVALUATION_RESULT_NOT_CONFIRMED');
  return {company:context.company,evaluationId:id,complete:true};
 }catch(error){
  const code=error instanceof Error&&/^[A-Z_]{4,80}$/.test(error.message)?error.message:'EVALUATION_NOT_CONFIRMED';
  await service.rpc('app_ai_learning_evaluation_record',{p_company:context.company,p_evaluation:id,p_claim:claim.claim,p_results:{requests,inputTokens,outputTokens},p_error:code});
  throw new AccessError(503,code);
 }
}
export function learningCompany(value:unknown):CompanyId {if(!isCompanyId(value))throw new AccessError(400,'INVALID_COMPANY');return value;}
