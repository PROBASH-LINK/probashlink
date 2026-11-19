/** LOCAL candidate. Tenant names are substituted at packaging, never accepted from a caller. */
type Config={centralUrl:string;centralPublicKey:string;databaseUrl:string;serviceKey:string;allowWrites:boolean;allowInternalReactions?:boolean};
type Overview=(request:Request,config:Config,transport:typeof fetch)=>Promise<Response>;
const COMPANY='thawabet',PREFIX='company';
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const control=/[\u0000-\u001f\u007f]/;
const views=['chat-inbox','chat-receipts','chat-context','conversation-reactions'];
export function isChatParityView(view:string|null){return views.includes(view||'');}
function ids(value:string|null,max:number,empty=false){const result=value?value.split(','):[];if((!empty&&!result.length)||result.length>max||result.some(id=>!uuid(id))||new Set(result).size!==result.length)throw Error('INVALID_FILTER');return result;}
function queryOnly(q:URLSearchParams,allowed:string[]){for(const key of q.keys())if(!allowed.includes(key)||q.getAll(key).length!==1)throw Error('INVALID_FILTER');}
export function pageQuery(q:URLSearchParams){
 queryOnly(q,['view','q','channel','inbox','staff','stage','cursor','limit','conversation']);
 const phrase=(q.get('q')||'').trim(),channel=q.get('channel')||'all',inbox=q.get('inbox')||'all',staff=q.get('staff')||'all',stage=q.get('stage')||'all',limit=q.get('limit')||'100';
 if(phrase.length>1900||control.test(phrase)||!['all','whatsapp','messenger','website','instagram'].includes(channel)||!['all','unread','mine','unassigned','followup','closed'].includes(inbox)||staff.length>200||control.test(staff)||!['all','New','Active','Waiting','Follow-up','Closed'].includes(stage)||!/^[1-9]\d{0,2}$/.test(limit)||Number(limit)>100)throw Error('INVALID_FILTER');
 const id=q.get('conversation');if(id!==null&&!uuid(id))throw Error('INVALID_FILTER');
 const raw=q.get('cursor');let cursor:unknown;
 if(raw!==null){if(raw.length>700)throw Error('INVALID_FILTER');try{cursor=JSON.parse(raw);}catch{throw Error('INVALID_FILTER');}if(!cursor||typeof cursor!=='object'||Array.isArray(cursor))throw Error('INVALID_FILTER');}
 return {paged:true,q:phrase,channel,inbox,staff,stage,limit:Number(limit),...(id?{id}:{}),...(raw!==null?{cursor}:{})};
}
export async function handleCompanyChatParity(request:Request,config:Config,overview:Overview,transport:typeof fetch=fetch){
 const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Vary':'Authorization'}});
 const q=new URL(request.url).searchParams,view=q.get('view');
 if(!isChatParityView(view))return reply({error:'INVALID_FILTER'},400);
 if(!['GET','POST'].includes(request.method)||(request.method==='POST'&&view!=='conversation-reactions'))return reply({error:'METHOD_NOT_ALLOWED'},405);
 if(view==='conversation-reactions'&&config.allowInternalReactions!==true)return reply({company:COMPANY,error:'INTERNAL_REACTIONS_NOT_ENABLED'},409);
 if(request.method==='POST'&&!config.allowWrites)return reply({error:'WRITES_NOT_ENABLED'},403);
 try{
  // Existing overview verifies the user, confirmation, membership and company summary.
  // THAWABET's existing profile deliberately does not expose authUserId. Bind only to
  // the successful Auth response already read by that unchanged overview, with no
  // extra request and no fallback to a profile/staff ID or caller-provided value.
  let verifiedUserId:string|null=null;
  const authorization=request.headers.get('authorization')||'';
  const verifiedTransport:typeof fetch=async(input,init)=>{
   const response=await transport(input,init);
   const target=input instanceof Request?input.url:String(input);
   const requestMethod = init && 'method' in init ? init.method : undefined;
   const method = String(requestMethod || (input instanceof Request ? input.method : 'GET')).toUpperCase();
   const requestHeaders = init && 'headers' in init ? init.headers : undefined;
   const headers = new Headers(requestHeaders || (input instanceof Request ? input.headers : undefined));
   if(target===`${config.centralUrl}/auth/v1/user`&&method==='GET'&&headers.get('authorization')===authorization&&response.ok){
    try{const auth=await response.clone().json();if(uuid(auth?.id)&&auth.email_confirmed_at)verifiedUserId=auth.id;}catch{/* The unchanged overview handles its original response. */}
   }
   return response;
  };
  const access=await overview(new Request(request.url,{headers:{Authorization:authorization}}),config,verifiedTransport);if(!access.ok)return access;
  const identity=await access.json();
  if(identity.company!==COMPANY||!uuid(verifiedUserId))return reply({error:'COMPANY_ACCESS_DENIED'},403);
  const args:Record<string,unknown>={p_auth_user_id:verifiedUserId};let rpc='';
  if(view==='chat-inbox'){rpc=PREFIX+'_chat_inbox_page';args.p_data=pageQuery(q);}
  else if(view==='chat-receipts'){
   queryOnly(q,['view','conversation','ids']);if(!uuid(q.get('conversation')))throw Error('INVALID_FILTER');
   rpc=PREFIX+'_chat_receipts';Object.assign(args,{p_conversation_id:q.get('conversation'),p_ids:ids(q.get('ids'),100)});
  }else if(view==='chat-context'){
   queryOnly(q,['view','conversation']);if(!uuid(q.get('conversation')))throw Error('INVALID_FILTER');
   rpc=PREFIX+'_chat_context_extras';args.p_conversation_id=q.get('conversation');
  }else{
   rpc=PREFIX+'_chat_internal_reactions';
   if(request.method==='GET'){
    queryOnly(q,['view','conversation','ids']);if(!uuid(q.get('conversation')))throw Error('INVALID_FILTER');
    Object.assign(args,{p_conversation_id:q.get('conversation'),p_action:'read',p_ids:ids(q.get('ids'),200,true)});
   }else{
    queryOnly(q,['view']);if(request.headers.get('content-type')?.split(';')[0]!=='application/json')throw Error('INVALID_FILTER');
    const raw=await request.text();if(raw.length>1000)throw Error('INVALID_FILTER');let data;
    try{data=JSON.parse(raw);}catch{throw Error('INVALID_FILTER');}
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!['conversation','id','emoji'].includes(k))||!uuid(data.conversation)||!uuid(data.id)||!Object.hasOwn(data,'emoji')||(data.emoji!==null&&!['👍','❤️','😂','😮','😢','🙏','✅'].includes(data.emoji)))throw Error('INVALID_FILTER');
    Object.assign(args,{p_conversation_id:data.conversation,p_action:'react',p_message_id:data.id,p_emoji:data.emoji});
   }
  }
  const response=await transport(`${config.databaseUrl}/rest/v1/rpc/${rpc}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)});
  const value=await response.json();
  if(!response.ok){const denied=value.code==='42501',invalid=['22023','22007','22008','22P02'].includes(value.code);return reply({error:denied?'COMPANY_ACCESS_DENIED':invalid?'INVALID_FILTER':'COMPANY_CHAT_UNAVAILABLE'},denied?403:invalid?400:503);}
  if(value?.company!==COMPANY||(args.p_conversation_id&&value.conversationId!==args.p_conversation_id))return reply({error:'INVALID_COMPANY_RESPONSE'},503);
  return reply(value);
 }catch(error){return reply({error:error instanceof Error&&error.message==='INVALID_FILTER'?'INVALID_FILTER':'COMPANY_CHAT_UNAVAILABLE'},error instanceof Error&&error.message==='INVALID_FILTER'?400:503);}
}

