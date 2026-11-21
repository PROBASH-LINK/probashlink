// Optional rehearsal for the four exact Studio Edge archives. Every PostgREST/provider call goes to this fixture.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHmac,randomUUID} from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
const central='https://qxuxaymcsrjpzjserwzd.supabase.co';
const secret='fixture-webhook-only', authorization='Bearer fixture-user-session',peer='15550101928';
const environment={SUPABASE_URL:central,SUPABASE_ANON_KEY:'fixture_public',SUPABASE_SERVICE_ROLE_KEY:'fixture_service'};

function edgeEntry(archive,entry,transport) {
  let dispatch;
  const deno={env:{get:key=>environment[key]},serve:fn=>{dispatch=fn;}};
  const cache=new Map();
  const load=member=>{
    if(cache.has(member))return cache.get(member);
    const source=execFileSync('unzip',['-p',archive,member],{encoding:'utf8'});
    const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    const exports={};cache.set(member,exports);
    vm.runInNewContext(compiled,{exports,require:relative=>load(path.posix.normalize(path.posix.join(path.posix.dirname(member),relative))),
      Deno:deno,fetch:transport,Request,Response,Headers,URL,URLSearchParams,AbortSignal,TextEncoder,TextDecoder,
      crypto:globalThis.crypto,Uint8Array,ArrayBuffer,atob,btoa,console},{filename:member});
    return exports;
  };
  load(entry);assert.equal(typeof dispatch,'function');return dispatch;
}

export async function verifyNativeEdgeZips(db,fixtures,sign,directory){
  for(const [company,row] of Object.entries(fixtures)){
    const slug=company==='thawabet'?'company-whatsapp':company+'-whatsapp';
    const prefix=company==='thawabet'?'company_whatsapp_':company+'_company_whatsapp_';
    let calls=0,checks=0,inbound=0,stopAfterClaim=false,entry,lastError;
    const sql=async(role,name,args)=>{
      await db.query('set role '+role);
      try{return Object.values((await db.query('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+')',args)).rows[0])[0];}
      finally{await db.query('reset role');}
    };
    const endpoint=central+'/functions/v1/'+slug;
    const start=Math.floor(Date.now()/1000)-60;
    let eventCounter=0;
    async function receive(text,{valid=true,from=peer,account=row.account}={}){
      const raw=JSON.stringify({object:'whatsapp_business_account',entry:[{id:'fixture-waba',changes:[{field:'messages',value:{
        metadata:{phone_number_id:account},messages:[{id:'wamid.fixture.'+randomUUID(),from,type:'text',text:{body:text},timestamp:String(start+(++eventCounter))}],
      }}]}]});
      const signature='sha256='+createHmac('sha256',valid?secret:'fixture-invalid').update(raw).digest('hex');
      return entry(new Request(endpoint,{method:'POST',headers:{'x-hub-signature-256':signature},body:raw}));
    }
    const transport=async(url,options)=>{
      const u=new URL(url),name=u.pathname.split('/').at(-1);
      if(u.origin==='https://graph.facebook.com'){
        assert.equal(u.pathname,'/v25.0/'+row.account+'/messages');
        const outgoing=JSON.parse(options.body);assert.equal(outgoing.type,'text');
        assert.equal(outgoing.to,peer);assert.equal(options.headers.Authorization,'Bearer fixture-provider');
        calls++;return Response.json({messages:[{id:'wamid.fixture.local-'+calls}]});
      }
      assert.equal(u.origin,central);const p=options.body?JSON.parse(options.body):{};
      if(name==='user')return Response.json({id:row.staff,email_confirmed_at:'2030-01-01T00:00:00Z'});
      if(name==='app_my_'+company+'_access')return Response.json({company,role:'staff'});
      if(name===(company==='thawabet'?'company':company+'_company')+'_workspace_overview')return Response.json({company,role:'staff',leads:1,newLeads:1});
      if(name===prefix+'config')return Response.json({enabled:true,account:row.account,waba:'fixture-waba',token:'fixture-provider',verify:'fixture_verify',secret});
      try{
        if(name===prefix+'claim'){
          const claim=await sql('service_role',name,[p.p_auth_user_id,p.p_request_id,p.p_conversation_id,p.p_body]);
          if(stopAfterClaim&&claim.send){stopAfterClaim=false;assert.equal((await receive('STOP')).status,200);}
          return Response.json(claim);
        }
        if(name===prefix+'inbound'){
          assert.equal(options.headers.Authorization,'Bearer fixture_service');inbound++;
          return Response.json(await sql('service_role',name,[p.p_account,JSON.stringify(p.p_event)]));
        }
        if(name===prefix+'complete')return Response.json(await sql('service_role',name,[p.p_request_id,p.p_state,p.p_provider_id,p.p_error]));
        if(name==='app_my_native_whatsapp_dispatch'){
          assert.equal(options.headers.Authorization,authorization);assert.notEqual(options.headers.apikey,'fixture_service');checks++;
          return Response.json(await sql('authenticated',name,[p.p_company,p.p_conversation,p.p_request,p.p_account,p.p_peer,p.p_body_sha256]));
        }
        throw Error('Unexpected fixture transport path: '+u.pathname);
      }catch(error){lastError=error;return Response.json({error:'FIXTURE_REJECTED'},403);}
    };
    entry=edgeEntry(path.join(directory,slug+'.zip'),company==='thawabet'?'src/index.ts':'index.ts',transport);
    const send=async(requestId)=>entry(new Request(endpoint+'/send',{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json'},
      body:JSON.stringify({conversationId:row.chat,requestId,body:'Fixture Edge reply'})}));
    await sign(db,row.staff);assert.equal((await receive('START')).status,200,company);
    assert.equal((await receive('STOP',{valid:false})).status,401);
    assert.equal((await receive('STOP',{account:'99991'})).status,200);assert.equal(inbound,1);
    const good=randomUUID();assert.equal((await send(good)).status,200,lastError?.message);assert.equal(calls,1);assert.equal(checks,1);
    assert.equal((await send(good)).status,200);assert.equal(calls,1);
    stopAfterClaim=true;
    const pending=randomUUID();assert.equal((await send(pending)).status,403,lastError?.message);assert.equal(inbound,2);
    assert.equal(calls,1);assert.equal(checks,2);assert.equal((await send(pending)).status,200);assert.equal(calls,1);
    const fresh=await send(randomUUID());assert.equal(fresh.ok,false);assert.equal(calls,1);
    const st=(await db.query('select state,provider_id from '+company+'_private.delivery_ledger where request_id=$1',[pending])).rows[0];
    assert.deepEqual(st,{state:'failed',provider_id:null});
  }
}
