import {handleCompanyOverview} from './handler.ts';
type Config=Parameters<typeof handleCompanyOverview>[1];
export async function handleGroupReactions(request:Request,config:Config,transport:typeof fetch=fetch){
 const fail=(error:string,status:number)=>Response.json({error},{status,headers:{'Cache-Control':'private, no-store'}});
 if(!['GET','POST'].includes(request.method))return fail('METHOD_NOT_ALLOWED',405);
 try{
 const authorization=request.headers.get('authorization')||'';
 const access=await handleCompanyOverview(new Request(request.url,{headers:{Authorization:authorization}}),config,transport);if(!access.ok)return access;
 await access.json();
 const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 let args:Record<string,unknown>;
 if(request.method==='GET'){const ids=(new URL(request.url).searchParams.get('ids')||'').split(',').filter(Boolean);if(ids.length>200||!ids.every(uuid))return fail('INVALID_INPUT',400);args={p_action:'read',p_ids:ids};}
 else{const raw=await request.text();if(raw.length>1000)return fail('INVALID_INPUT',400);const data=JSON.parse(raw);if(!uuid(data.id)||!(data.emoji===null||['👍','❤️','😂','😮','😢','🙏','✅'].includes(data.emoji)))return fail('INVALID_INPUT',400);args={p_action:'react',p_message_id:data.id,p_emoji:data.emoji};}
 const identity=await transport(`${config.centralUrl}/auth/v1/user`,{headers:{apikey:config.centralPublicKey,Authorization:authorization},redirect:'error',signal:AbortSignal.timeout(8000)});if(!identity.ok)return fail('SIGN_IN_REQUIRED',401);const user=await identity.json();
 const result=await transport(`${config.databaseUrl}/rest/v1/rpc/company_group_reactions`,{method:'POST',headers:{apikey:config.serviceKey,Authorization:`Bearer ${config.serviceKey}`,'Content-Type':'application/json'},body:JSON.stringify({...args,p_auth_user_id:user.id}),redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!result.ok)return fail('REACTION_UNAVAILABLE',503);return Response.json(await result.json(),{headers:{'Cache-Control':'private, no-store'}});
 }catch{return fail('REACTION_UNAVAILABLE',503);}
}

