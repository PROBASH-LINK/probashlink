import texts from './wa-template-text.json' with {type:'json'};

type Env=(k:string)=>string|undefined;
type Handler=(req:Request)=>Promise<Response>;
type Purpose=keyof typeof texts;
type Locale='bn'|'en_US';
type ConfigRow={key:string;value:string};
type CatalogRow={id?:string;name?:string;language?:string;status?:string;category?:string;components?:{type:string;text?:string}[]};
const origin='https://qxuxaymcsrjpzjserwzd.supabase.co', graph='https://graph.facebook.com/v26.0';
const phone='1316430438228100', waba='1388377416316756';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const choices:Record<string,Record<Locale,string[]>>={
 document_request:{bn:['প্রশিক্ষণ সনদের অনুলিপি','শিক্ষাগত সনদের অনুলিপি','অভিজ্ঞতার সনদ','স্বাক্ষরিত আবেদনপত্র'],en_US:['a copy of your training certificate','a copy of your educational certificate','your experience certificate','your signed application form']},
 application_status:{bn:['আবেদন গৃহীত','নথি পর্যালোচনাধীন','তথ্য সংশোধন প্রয়োজন','পর্যালোচনা সম্পন্ন'],en_US:['Application received','Documents under review','Correction required','Review complete']},
 processing_update:{bn:['নথির তালিকা যাচাই','নথি পর্যালোচনা','আবেদন পর্যালোচনা','সাক্ষাতের সময় নির্ধারণ'],en_US:['document checklist','document review','application review','appointment scheduling']},
};
function parameters(p:Purpose,lang:Locale,id:number,input:unknown){
 const fields=Array.isArray(input)?input:null;
 const count=p==='inquiry_ack'?0:p==='appointment_reminder'||p==='processing_update'?2:1;
 if(!fields||fields.length!==count||!fields.every(x=>typeof x==='string'&&x.length>0&&x.length<=130))return null;
 const values:string[]=fields.slice();
 if(choices[p] && !values.every(x=>choices[p][lang].includes(x)))return null;
 if(p==='processing_update' && values[0]===values[1])return null;
 if(p==='appointment_reminder'||p==='requested_followup'){
   if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:00Z$/.test(values[0]))return null;
   const date=new Date(values[0]),epoch=date.getTime();
   if(!Number.isFinite(epoch)||date.toISOString().slice(0,16)!==values[0].slice(0,16)||epoch<=Date.now()||epoch>Date.now()+366*86_400_000)return null;
   values[0]=new Intl.DateTimeFormat(lang==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'}).format(date)+(lang==='bn'?' (বাংলাদেশ সময়)':' (Bangladesh time)');
   if(p==='appointment_reminder'&&!/^[\p{L}\p{M}\p{N} ,।()-]{2,80}$/u.test(values[1]))return null;
 }
 return ['PL-'+id,...values];
}
async function boundedJson(req:Request){
 const reader=req.body?.getReader();if(!reader)throw Error('input');
 let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>2048)throw Error('input');chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length;}
 return JSON.parse(new TextDecoder().decode(bytes));
}
export function withInquiryTemplates(env:Env,previous:Handler,transport:typeof fetch=fetch):Handler {
 return async req=>{
  if(new URL(req.url).pathname.split('/').at(-1)!=='staff-wa-template')return previous(req);
  if(req.method!=='POST')return reply({error:'METHOD_NOT_ALLOWED'},405);
  if(env('SUPABASE_URL')!==origin||env('PROBASHLINK_WA_TEMPLATE_MODE')!=='enabled'||
    (env('PROBASHLINK_WA_ROUTING_BRIDGE')??'broker-v1')!=='broker-v1')return reply({error:'TEMPLATE_PATH_PAUSED'},409);
  const bearer=req.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if(!bearer)return reply({error:'SIGN_IN_REQUIRED'},401);
  const service=env('SUPABASE_SERVICE_ROLE_KEY'),anon=env('SUPABASE_ANON_KEY');
  if(!service||!anon||bearer===service)return reply({error:'STAFF_SESSION_REQUIRED'},403);
  let input;try{input=await boundedJson(req);}catch{return reply({error:'INVALID_REQUEST'},400);}
  if(!input||typeof input!=='object'||!Number.isSafeInteger(input.id)||input.id<1||
    !['inspect','send'].includes(input.action)||!['en_US','bn'].includes(input.language)||typeof input.agency!=='string'||
    typeof input.purpose!=='string'||!Object.hasOwn(texts,input.purpose)||
    Object.keys(input).some(k=>!['action','id','agency','purpose','language','requestId','values'].includes(k)))
    return reply({error:'INVALID_REQUEST'},400);
  const purpose=input.purpose as Purpose,language=input.language as Locale;
  const call=async(url:string,init:RequestInit)=>{
   const r=await transport(url,{...init,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)});
   if(!r.ok){void r.body?.cancel();throw Error('UPSTREAM');}return r.json();
  };
  const rpc=(name:string,args:Record<string,unknown>,user=false)=>call(origin+'/rest/v1/rpc/'+name,{
   method:'POST',headers:{apikey:user?anon:service,Authorization:'Bearer '+(user?bearer:service),'Content-Type':'application/json'},body:JSON.stringify(args)});
  const identity=()=>rpc('app_marketplace_reply_identity',{p_id:input.id},true);
  let reserved=false;
  try{
   const owner=await identity();
   if(!owner||!uuid.test(owner.subject)||owner.agency!==input.agency||owner.channel!=='whatsapp'||!owner.staff)return reply({error:'ASSIGNED_STAFF_REQUIRED'},403);
   const base={p_id:input.id,p_subject:owner.subject,p_agency:owner.agency,p_version:owner.version,p_purpose:purpose,p_lang:language};
   const consent=await rpc('app_official_wa_template',{...base,p_action:'inspect'});
   if(input.action==='inspect')return reply({consent_text:consent.consent_text,withdrawal_text:consent.withdrawal_text,available:consent.available===true,choices:choices[purpose]?.[language]??[]});
   const values=parameters(purpose,language,input.id,input.values);
   if(typeof input.requestId!=='string'||!uuid.test(input.requestId)||!values)return reply({error:'INVALID_TEMPLATE_VALUES'},400);
   const name='probashlink_'+purpose+'_v1',text=texts[purpose][language];
   const rows:ConfigRow[]=await call(origin+'/rest/v1/ai_settings?select=key,value&key=in.(wa_phone_id,wa_business_account_id,wa_token,wa_sender_changed_at,wa_previous_phone_id,training_mode)',
    {headers:{apikey:service,Authorization:'Bearer '+service}});
   const cfg=Object.fromEntries(rows.map(r=>[r.key,r.value]));
   const token=cfg.wa_sender_changed_at&&cfg.wa_previous_phone_id&&cfg.wa_token?cfg.wa_token:env('WHATSAPP_ACCESS_TOKEN')||cfg.wa_token;
   if(cfg.training_mode==='true'||cfg.wa_phone_id!==phone||(cfg.wa_business_account_id||env('WHATSAPP_BUSINESS_ACCOUNT_ID'))!==waba||!token)
     return reply({error:'OFFICIAL_SENDER_UNAVAILABLE'},409);
   const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
   const inventory=await call(graph+'/'+waba+'/message_templates?name='+name+'&fields=id,name,language,status,category,components&limit=100',{headers});
   if(!Array.isArray(inventory.data)||inventory.paging?.next)return reply({error:'CATALOG_UNCONFIRMED'},409);
   const matches=inventory.data.filter((t:CatalogRow)=>t.name===name&&t.language===language);
   const t:CatalogRow|undefined=matches[0];
   if(matches.length!==1||t?.status!=='APPROVED'||t.category!=='UTILITY'||!t.id||!/^\d{5,30}$/.test(t.id)||
     t.components?.length!==1||t.components[0].type!=='BODY'||t.components[0].text!==text)
     return reply({error:'EXACT_APPROVED_TEMPLATE_REQUIRED'},409);
   const body=text.replace(/\{\{(\d+)\}\}/g,(_,i)=>values[Number(i)-1]);
   const act=(action:string)=>rpc('app_official_wa_template',{...base,p_action:action,p_key:input.requestId,p_template:t.id,p_values:values,p_body:body});
   const begin=await act('reserve');
   if(begin.state==='accepted')return reply({state:'accepted'});
   if(begin.state!=='reserved')return reply({state:begin.state==='denied'?'permission_required':'review'},409);
   reserved=true;
   const current=await identity();
   if(!current||current.subject!==owner.subject||current.agency!==owner.agency||current.staff!==owner.staff||current.version!==owner.version||current.channel!=='whatsapp')throw Error('OWNER_CHANGED');
   const allowed=await act('authorize');
   if(allowed.state!=='authorized'||typeof allowed.recipient!=='string'||!/^\d{5,30}$/.test(allowed.recipient))throw Error('AUTHORIZATION_CHANGED');
   const sent=await call(graph+'/'+phone+'/messages',{method:'POST',headers,body:JSON.stringify({messaging_product:'whatsapp',to:allowed.recipient,type:'template',biz_opaque_callback_data:input.requestId,
    template:{name,language:{code:language},components:[{type:'body',parameters:values.map(value=>({type:'text',text:value}))}]}})});
   const message=sent.messages?.[0],provider=message?.id;
   if(sent.messaging_product!=='whatsapp'||sent.contacts?.length!==1||sent.contacts[0].wa_id!==allowed.recipient||sent.messages?.length!==1||
     typeof provider!=='string'||!provider.startsWith('wamid.')||provider.length>500)throw Error('UNCONFIRMED');
   if(await rpc('app_routing_finish_reply',{p_key:input.requestId,p_provider:provider})!==true)throw Error('UNCONFIRMED');
   return reply({state:'accepted',quality_hold:message?.message_status==='held_for_quality_assessment'});
  }catch{
   if(reserved)await rpc('app_routing_finish_reply',{p_key:input.requestId,p_provider:null}).catch(()=>{});
   return reply(reserved?{state:'review'}:{error:'TEMPLATE_UNAVAILABLE'},reserved?409:503);
  }
 };
}
