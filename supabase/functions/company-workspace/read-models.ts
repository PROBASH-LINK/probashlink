import {handleCompanyOverview} from './handler.ts';
type Config=Parameters<typeof handleCompanyOverview>[1];
export async function handleCompanyReadModel(request:Request,config:Config,transport:typeof fetch=fetch){
 const access=await handleCompanyOverview(request,config,transport);if(!access.ok)return access;
 const headers={'Content-Type':'application/json','Cache-Control':'private, no-store'};
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 await access.json();
 const q=new URL(request.url).searchParams,view=q.get('view');
 if(!['group','chat','readiness','passports','workflow','work-center','debt','lead-inbox','passport-document','operations'].includes(view||''))return reply({error:'INVALID_FILTER'},400);
 try{
  const identity=await transport(`${config.centralUrl}/auth/v1/user`,{headers:{apikey:config.centralPublicKey,Authorization:request.headers.get('authorization')||''},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!identity.ok)return reply({error:'SIGN_IN_REQUIRED'},401);
  const user=await identity.json();
  const args:Record<string,unknown>={p_auth_user_id:user.id};let rpc='';
  if(view==='group'){rpc='company_staff_group_read';if(q.has('before')){const before=q.get('before')||'';if(!/^[1-9][0-9]{0,14}$/.test(before))return reply({error:'INVALID_FILTER'},400);args.p_before=Number(before);}}
  else if(view==='chat'||view==='readiness'){
   rpc=view==='chat'?'company_chat_snapshot':'company_messaging_readiness';
   if(view==='chat'&&q.has('conversation')){const id=q.get('conversation')||'';if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reply({error:'INVALID_FILTER'},400);args.p_conversation_id=id;
   }
   if(view==='chat'){if(q.has('before')){if(Number.isNaN(Date.parse(q.get('before')||''))||!/^[0-9a-f-]{36}$/i.test(q.get('before_id')||''))return reply({error:'INVALID_FILTER'},400);args.p_before=q.get('before');args.p_before_id=q.get('before_id');}
   }
  }
  else if(view==='work-center'||view==='debt'){rpc=view==='debt'?'company_debt_read':'company_work_center_read';const page=q.get('page')??(view==='debt'?'0':'1');if(!/^\d{1,6}$/.test(page)||Number(page)>100000)return reply({error:'INVALID_FILTER'},400);args.p_page=Number(page);}
  else if(view==='lead-inbox'){rpc='company_lead_inbox';args.p_filters=Object.fromEntries(['page','status','search','country','lead_status','id'].filter(key=>q.has(key)).map(key=>[key,q.get(key)]));if(q.get('history')==='1')(args.p_filters as Record<string,unknown>).view='history';}
  else if(view==='passport-document'){
   const id=q.get('id')||'';if(!/^[1-9][0-9]{0,14}$/.test(id))return reply({error:'INVALID_FILTER'},400);
   rpc='company_passport_document';args.p_passport_id=Number(id);
  }else{
   const page=q.get('page')??(view==='passports'||view==='workflow'?'0':'1');
   if(!/^\d{1,6}$/.test(page)||Number(page)>100000)return reply({error:'INVALID_FILTER'},400);
   args.p_page=Number(page);args.p_search=q.get('search')||'';
   if(String(args.p_search).length>80)return reply({error:'INVALID_FILTER'},400);
   if(view==='passports'){rpc='company_passport_page';args.p_status=q.get('status')||'All';args.p_staff=q.get('staff')||'';}
   else if(view==='workflow'){rpc='company_workflow_page';args.p_filter=q.get('filter')||'ALL_PASSPORT';}
   else{rpc='company_operations_read';args.p_resource=q.get('resource')||'';}
  }
  const response=await transport(`${config.databaseUrl}/rest/v1/rpc/${rpc}`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  if(!response.ok)return reply({error:'DATA_UNAVAILABLE'},response.status===403?403:response.status===400?400:503);
  const data=await response.json();if(data?.company!=='thawabet')return reply({error:'DATA_UNAVAILABLE'},503);
  return reply(data);
 }catch{return reply({error:'SERVICE_UNAVAILABLE'},503);}
}

