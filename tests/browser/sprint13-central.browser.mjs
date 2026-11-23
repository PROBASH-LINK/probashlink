import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { masterId, outsiderId, centralId, sessions } from '../fixtures/sprint12-master.mjs';
import { seedSprint13, signInCentral } from '../fixtures/sprint13-central.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SPRINT13_PLAYWRIGHT || 'playwright');
const output = process.env.SPRINT13_EVIDENCE;
const appPort = 44772, apiPort = 44771;
const origin = 'http://localhost:' + appPort;
const supabaseOrigin = 'http://127.0.0.1:' + apiPort;
const mockKey = 'sb_publishable_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const db = new PGlite();
const secret = randomBytes(32);
const tokens = new Map();
const checks = [];

function pass(message) { checks.push(message); console.log(message); }
function sessionCookie(id) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = encode({alg:'HS256',typ:'JWT'}) + '.' + encode({
    sub:id, aud:'authenticated', role:'authenticated', aal:'aal2', session_id:sessions.get(id), iat:now, exp:now+3600,
  });
  const token = unsigned + '.' + createHmac('sha256',secret).update(unsigned).digest('base64url');
  const user = {id,aud:'authenticated',role:'authenticated',email:'fixture@example.invalid',
    email_confirmed_at:new Date().toISOString(),created_at:new Date().toISOString(),updated_at:new Date().toISOString(),
    app_metadata:{provider:'email'},user_metadata:{},identities:[]};
  tokens.set(token,user);
  return { name:'sb-127-auth-token', url:origin, value:'base64-' + encode({
    access_token:token,refresh_token:randomBytes(32).toString('hex'),expires_at:now+3600,expires_in:3600,token_type:'bearer',user,
  }) };
}

const methods = {
  s11_access_context:[], s13_central_agencies:[],
  s13_central_section:['p_agency','p_section','p_query','p_status','p_offset','p_limit'],
  s13_central_task_status:['p_agency','p_id','p_status','p_expected','p_version','p_confirmed'],
};
const api = createServer(async (request,response) => {
  function send(status,object) {
    response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
    response.end(JSON.stringify(object));
  }
  try {
    const user = tokens.get(request.headers.authorization?.slice(7));
    if (!user) return send(401,{code:'AUTH_REQUIRED'});
    const path = new URL(request.url,supabaseOrigin).pathname;
    if (path === '/auth/v1/user') return send(200,user);
    if (path === '/rest/v1/app_memberships') return send(200,[]);
    if (path === '/rest/v1/rpc/app_employee_onboarding_status') return send(200,'ready');
    const name = path.split('/').at(-1);
    if (!Object.hasOwn(methods,name) || path !== '/rest/v1/rpc/'+name) return send(404,{code:'PGRST202'});
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    const args = methods[name];
    assert.deepEqual(Object.keys(body).sort(),[...args].sort());
    const sql = 'select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as value';
    const result = await db.transaction(async tx => {
      await signInCentral(tx,user.id);
      return (await tx.query(sql,args.map(key=>body[key]))).rows[0].value;
    });
    send(200,result);
  } catch (error) {
    send(error.code === '42501' ? 403 : 400,{code:error.code || 'FIXTURE_FAILURE',message:error.message});
  }
});
async function asMasterGrant(agency,permissions,state='active') {
  await db.transaction(async tx => {
    await signInCentral(tx,masterId);
    const {rows} = await tx.query('select public.s11_set_agency_grant($1,$2,$3,$4,$5,null,true) as value',
      [centralId,'central_admin',agency,state,permissions]);
    assert.equal(rows[0].value.ok,true,JSON.stringify(rows[0].value));
  });
}
async function until(predicate, timeout=20000) {
  const end = Date.now()+timeout;
  while (Date.now()<end) {
    if (await predicate()) return;
    await new Promise(resolve => setTimeout(resolve,100));
  }
  throw Error('Local fixture check timed out');
}
let next, browser, page, nextLog='';
try {
  await seedSprint13(db);
  await asMasterGrant(null,[]);
  api.listen(apiPort,'127.0.0.1');
  await once(api,'listening');
  const build = JSON.parse(readFileSync('.next/required-server-files.json','utf8'));
  assert.equal(resolve(build.appDir),process.cwd(),'Run the production build in this worktree first');
  // Only public fixture settings are inherited by Next. No linked project, provider or live credentials.
  next = spawn(process.execPath,['--require',require.resolve('../fixtures/central-loopback.cjs'),require.resolve('next/dist/bin/next'),
    'start','--hostname','127.0.0.1','--port',String(appPort)],{
    env:{PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',APP_ORIGIN:origin,
      NEXT_PUBLIC_SUPABASE_URL:supabaseOrigin,NEXT_PUBLIC_SUPABASE_ANON_KEY:mockKey,PROBASHLINK_COMMUNICATION_MODE:'central',
      PROBASHLINK_COMMUNICATION_WRITES_ENABLED:'true'},
    stdio:['ignore','pipe','pipe'],
  });
  next.stdout.on('data',chunk=>nextLog+=chunk); next.stderr.on('data',chunk=>nextLog+=chunk);
  await until(()=>{if(next.exitCode!==null)throw Error('Local Next server exited');return nextLog.includes('Ready in');});
  browser=await chromium.launch({headless:true,executablePath:process.env.SPRINT13_CHROME,
    args:['--disable-background-networking','--disable-component-update']});
  const ctx=await browser.newContext({viewport:{width:1366,height:840},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('**/*',route=>{
    const url=new URL(route.request().url());
    return ['localhost','127.0.0.1','[::1]'].includes(url.hostname) || ['data:','blob:'].includes(url.protocol) ? route.continue() : route.abort();
  });
  page=await ctx.newPage();
  const get=path=>ctx.request.get(origin+path);
  const workspace=(agency,view,resource)=>'/api/central/workspace?'+new URLSearchParams({agency,view,...(resource?{resource}:{})});
  const read=async path=>{const r=await get(path);assert.equal(r.status(),200,await r.text());return r.json();};
  assert.equal((await get('/api/central/assignments')).status(),401);
  await ctx.addCookies([sessionCookie(outsiderId)]);
  assert.equal((await get('/api/central/assignments')).status(),403);
  pass('Signed-out and unrelated accounts denied at the Central API');
  await ctx.addCookies([sessionCookie(centralId)]);
  assert.equal((await read('/api/auth/session')).centralDashboard,true);
  await page.goto(origin+'/login');
  await page.waitForURL('**/central');
  await page.getByRole('heading',{name:'Central Admin',exact:true}).waitFor();
  assert.equal((await read('/api/central/assignments')).assignments.length,0);
  pass('Normal sign-in resumes the verified Central role with zero agencies');
  const keys=['agency.view','report.view','staff.view','staff.task.view','staff.task.edit','inquiry.view','passport.view','finance.report.view','finance.receipt.view','audit.view'];
  await asMasterGrant('alislah',keys);
  await asMasterGrant('mahmuda',['agency.view','report.view','staff.view']);
  await asMasterGrant('ayman',['agency.view','report.view']);
  await page.goto(origin+'/central?agency=alislah');
  const picker=page.getByLabel('Assigned agency',{exact:true});
  await picker.waitFor();
  assert.deepEqual((await picker.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value))).sort(),['alislah','ayman','mahmuda']);
  assert.equal((await get(workspace('srp','overview'))).status(),403);
  assert.equal((await get('/api/master/administration?view=users')).status(),403);
  pass('Exactly three assigned agencies shown; other agency and Master directory refused');
  await page.getByRole('button',{name:'Finance',exact:true}).click();
  await page.getByRole('heading',{name:'Finance',exact:true}).waitFor();
  const finance=await read(workspace('alislah','finance','finance'));
  assert.equal(finance.state,'available');assert.ok(finance.rows.length);
  assert.equal((await get(workspace('mahmuda','finance','finance'))).status(),403);
  await page.getByText(new RegExp('#'+finance.rows[0].id+'$')).first().waitFor();
  if(output)await page.screenshot({path:resolve(output,'desktop-central.png'),animations:'disabled'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  pass('Desktop Finance uses only the explicitly authorized agency');
  await page.getByRole('searchbox',{name:'Search records'}).fill('no-such-fixture-receipt');
  await page.getByRole('button',{name:'Apply filters',exact:true}).click();
  await page.getByText('No matching records.',{exact:true}).waitFor();
  assert.equal((await read(workspace('alislah','finance','finance')+'&q=no-such-fixture-receipt')).state,'empty');
  pass('A verified empty search is distinguished from an unavailable source');
  await picker.selectOption('mahmuda');
  await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Finance',exact:true}).count(),0);
  assert.equal(await page.getByText(new RegExp('#'+finance.rows[0].id+'$')).count(),0);
  pass('Switch clears financial rows and applies the new agency permissions');
  await page.setViewportSize({width:390,height:844});
  await picker.selectOption('alislah');
  await page.getByRole('button',{name:'Tasks',exact:true}).click();
  await page.getByRole('heading',{name:'Tasks',exact:true}).waitFor();
  const tasks=await read(workspace('alislah','tasks'));
  const own=tasks.rows.find(row=>row.id==='1301');
  assert.ok(own?.action);
  assert.equal(tasks.rows.find(row=>row.id==='1302')?.action,undefined);
  await page.getByText(new RegExp('#'+own.id+'$')).first().waitFor();
  if(output)await page.screenshot({path:resolve(output,'mobile-central.png'),animations:'disabled'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  pass('Mobile task oversight shows editable and read-only records separately');
  const body={agency:'alislah',id:own.id,status:'completed',expected:own.action.revision,version:own.action.version,confirmed:true};
  const update=payload=>ctx.request.post(origin+'/api/central/tasks/status',{headers:{Origin:origin},data:payload});
  assert.equal((await update({...body,confirmed:false})).status(),400);
  const taskRow=page.getByRole('listitem').filter({has:page.getByText(new RegExp('#'+own.id+'$'))});
  await taskRow.getByRole('combobox').selectOption('completed');
  await taskRow.getByRole('button',{name:'Review change',exact:true}).click();
  assert.equal((await read(workspace('alislah','tasks'))).rows.find(row=>row.id===own.id).status,own.status);
  const [saved]=await Promise.all([
    page.waitForResponse(r=>r.url()===origin+'/api/central/tasks/status' && r.request().method()==='POST'),
    taskRow.getByRole('button',{name:'Confirm status change',exact:true}).click(),
  ]);
  assert.equal(saved.status(),200,await saved.text());
  assert.equal((await read(workspace('alislah','tasks'))).rows.some(row=>row.id===own.id),false);
  assert.equal((await read(workspace('alislah','recruitment','inquiries'))).rows.find(row=>row.id===own.id).status,'completed');
  pass('Review preserves task state; the confirmed UI change persists via the authoritative business RPC');
  await page.getByRole('button',{name:'Compare agencies',exact:true}).click();
  await page.getByRole('heading',{name:'Compare agencies',exact:true}).waitFor();
  assert.equal((await get(workspace('srp','overview')+'&compare=1')).status(),403);
  pass('Comparison is confined to assigned agencies');
  await asMasterGrant('alislah',[],'revoked');
  assert.equal((await get(workspace('alislah','tasks'))).status(),403);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await until(async()=>await page.locator('#central-agency option[value="alislah"]').count()===0 &&
    await page.getByText(new RegExp('#'+own.id+'$')).count()===0);
  const remaining=(await read('/api/central/assignments')).assignments;
  assert.deepEqual(remaining.map(x=>x.agencyId).sort(),['ayman','mahmuda']);
  await picker.waitFor();
  await until(async()=>JSON.stringify((await picker.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value).filter(Boolean))).sort())===
    JSON.stringify(['ayman','mahmuda']));
  pass('Master revocation blocks the next read and removes the open agency from view');
  await asMasterGrant(null,[],'revoked');
  assert.equal((await get('/api/central/assignments')).status(),403);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.waitForURL('**/login');
  pass('Revoking the Central role returns the open dashboard to sign-in');
  if(output)writeFileSync(resolve(output,'browser.json'),JSON.stringify({checks,desktop:[1366,840],mobile:[390,844],transport:'loopback',server:'next start'},null,2)+'\n');
} catch(error) {
  if(page)console.error('Viewport geometry',await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>innerWidth+1).slice(0,20).map(el=>[el.tagName,el.className,Math.round(el.getBoundingClientRect().width)])})).catch(()=>null));
  if(page)console.error('Synthetic fixture screen',page.url(),(await page.locator('main').innerText({timeout:1200}).catch(()=>'' )).slice(0,2200));
  console.error(nextLog.slice(-1500));throw error;
} finally {
  await browser?.close();
  if(next && next.exitCode===null)next.kill('SIGTERM');
  api.closeAllConnections(); if(api.listening) await new Promise(resolve=>api.close(resolve));
  await db.close();
}
