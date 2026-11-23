import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHmac,randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {sessions} from './sprint12-master.mjs';
import {signInCentral} from './sprint13-central.mjs';

const require=createRequire(import.meta.url);

export async function until(predicate,timeout=20000) {
  const end=Date.now()+timeout;
  while(Date.now()<end) {
    if(await predicate()) return;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('Local fixture check timed out');
}

/** Only synthetic sessions issued here can reach the explicitly listed local database functions. */
export async function withDashboardBrowser({seed,methods,playwright,chrome,appPort,apiPort,readTable,sessionIds=sessions,signInAs=signInCentral},run) {
  // Next inlines the public Supabase URL at build time. Multiple suites can verify that same
  // artifact sequentially by using the loopback ports from its build.
  appPort=Number(process.env.DASHBOARD_TEST_APP_PORT||appPort);
  apiPort=Number(process.env.DASHBOARD_TEST_API_PORT||apiPort);
  assert.ok([appPort,apiPort].every(p=>Number.isInteger(p)&&p>1023&&p<=65535)&&appPort!==apiPort);
  const db=new PGlite();
  const origin='http://localhost:'+appPort, apiOrigin='http://127.0.0.1:'+apiPort;
  const key=randomBytes(32), tokens=new Map();
  function sessionCookie(id) {
    assert.ok(sessionIds.has(id));
    const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
    const now=Math.floor(Date.now()/1000);
    const jwt=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:id,aud:'authenticated',role:'authenticated',aal:'aal2',session_id:sessionIds.get(id),iat:now,exp:now+3600});
    const access=jwt+'.'+createHmac('sha256',key).update(jwt).digest('base64url');
    const user={id,aud:'authenticated',role:'authenticated',email:'fixture@example.invalid',email_confirmed_at:new Date().toISOString(),
      created_at:new Date().toISOString(),updated_at:new Date().toISOString(),app_metadata:{provider:'email'},user_metadata:{},identities:[]};
    tokens.set(access,user);
    return {name:'sb-127-auth-token',url:origin,value:'base64-'+encode({access_token:access,refresh_token:randomBytes(32).toString('hex'),
      expires_at:now+3600,expires_in:3600,token_type:'bearer',user})};
  }
  const api=createServer(async(req,res)=>{
    const send=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
    try{
      const user=tokens.get(req.headers.authorization?.slice(7));
      if(!user)return send(401,{code:'AUTH_REQUIRED'});
      const path=new URL(req.url,apiOrigin).pathname;
      if(path==='/auth/v1/user')return send(200,user);
      if(readTable&&req.method==='GET'&&['/rest/v1/app_memberships','/rest/v1/app_organizations'].includes(path)){
        const result=await readTable(db,user.id,new URL(req.url,apiOrigin),req.headers.accept);
        return send(200,result);
      }
      if(path==='/rest/v1/app_memberships')return send(200,[]);
      if(path==='/rest/v1/rpc/app_employee_onboarding_status')return send(200,'ready');
      if(path==='/rest/v1/rpc/app_my_isolated_company_access')return send(403,{code:'42501'});
      const name=path.split('/').at(-1);
      if(path!=='/rest/v1/rpc/'+name||!Object.hasOwn(methods,name))return send(404,{code:'PGRST202'});
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const body=JSON.parse(Buffer.concat(chunks).toString()||'{}');
      const args=methods[name];assert.deepEqual(Object.keys(body).sort(),[...args].sort());
      const sql='select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as value';
      const out=await db.transaction(async tx=>{await signInAs(tx,user.id);return (await tx.query(sql,args.map(a=>body[a]))).rows[0].value;});
      send(200,out);
    }catch(error){send(error.code==='42501'?403:400,{code:error.code||'FIXTURE_FAILURE',message:error.message});}
  });
  let next,browser,page,log='';
  try{
    await seed(db);
    api.listen(apiPort,'127.0.0.1');await once(api,'listening');
    const build=JSON.parse(readFileSync('.next/required-server-files.json','utf8'));
    assert.equal(resolve(build.appDir),process.cwd(),'Build the app in this worktree first');
    next=spawn(process.execPath,['--require',require.resolve('./central-loopback.cjs'),require.resolve('next/dist/bin/next'),
      'start','--hostname','127.0.0.1','--port',String(appPort)],{
      env:{PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',APP_ORIGIN:origin,
        NEXT_PUBLIC_SUPABASE_URL:apiOrigin,NEXT_PUBLIC_SUPABASE_ANON_KEY:'sb_publishable_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        PROBASHLINK_COMMUNICATION_MODE:'central',PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'true'},stdio:['ignore','pipe','pipe']});
    next.stdout.on('data',chunk=>log+=chunk);next.stderr.on('data',chunk=>log+=chunk);
    await until(()=>{if(next.exitCode!==null)throw Error('Next server exited');return log.includes('Ready in');});
    browser=await require(playwright||'playwright').chromium.launch({headless:true,executablePath:chrome,
      args:['--disable-background-networking','--disable-component-update']});
    async function newContext(){
      const ctx=await browser.newContext({viewport:{width:1366,height:840},serviceWorkers:'block',reducedMotion:'reduce'});
      await ctx.route('**/*',route=>{
        const u=new URL(route.request().url());
        return ['localhost','127.0.0.1','[::1]'].includes(u.hostname)||['data:','blob:'].includes(u.protocol)?route.continue():route.abort();
      });
      return ctx;
    }
    const ctx=await newContext();page=await ctx.newPage();
    await run({db,origin,sessionCookie,browser,ctx,page,newContext});
  }catch(error){
    if(page)console.error('Synthetic browser state',page.url(),(await page.locator('main').innerText({timeout:1000}).catch(()=>'' )).slice(0,1600));
    console.error(log.slice(-1300));throw error;
  }finally{
    await browser?.close();
    if(next&&next.exitCode===null){next.kill('SIGTERM');await once(next,'exit').catch(()=>{});}
    api.closeAllConnections();if(api.listening)await new Promise(resolve=>api.close(resolve));
    await db.close();
  }
}
