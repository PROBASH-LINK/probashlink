import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
import {seedSprint16,signInMarketing,marketingId,masterId,marketingKeys} from '../fixtures/sprint16-marketing.mjs';
import {seedMarketingChannels,channelMigration} from '../fixtures/sprint16-marketing-channels.mjs';

const src=fileURLToPath(new URL('../../src/',import.meta.url)),agency='alislah',role='marketing_staff';
const user=marketingId,stamp='2030-03-10T09:00:00Z',digest='e'.repeat(64);
const grant=(permissions=marketingKeys,agencyId=agency)=>({userId:user,role,agencyId,permissions,platformMaster:false});
const query=(section,extra={})=>({agency,section,...extra});
const methodArgs={s16_marketing_context:[],s16_marketing_workspace:['p_agency','p_section','p_query','p_status','p_offset','p_limit'],
  s16_marketing_channel:['p_agency','p_section','p_query','p_status','p_offset','p_limit'],s16_marketing_detail:['p_agency','p_section','p_id'],
  s16_marketing_update:['p_agency','p_section','p_id','p_action','p_value','p_expected','p_confirmed']};
class AccessError extends Error{constructor(status,code){super(code);this.code=code;this.status=status;}}
function handlers(){
  const state={grants:[grant()],origin:true,writes:true,preview:false,rpc:async()=>({data:null,error:null})};
  const client={rpc:(name,args)=>state.rpc(name,args??{})};
  const access={AccessError,accessFailure:e=>Response.json({error:e.code??'UNAVAILABLE'},{status:e.status??503})};
  const deps={'server-only':{},'@/lib/security/access':access,'@/lib/security/http':{privateHeaders:{'cache-control':'private, no-store'},readJson:r=>r.json()},
    '@/lib/security/workspace-origin':{workspaceReadOrigin:()=>state.origin,workspaceSameOrigin:r=>state.origin&&r.headers.get('origin')==='https://fixture.invalid'},
    '@/lib/lead-routing/communication-mode':{communicationWritesEnabled:()=>state.writes},
    '@/lib/security/preview-write-policy':{previewRuntime:()=>state.preview},
    '@/lib/access-control/server':{currentAccess:async()=>({client,choices:state.grants}),isMarketingAssignment:a=>a.role===role&&!a.platformMaster&&a.agencyId&&a.permissions.includes('marketing.dashboard.view')},
  };
  const cache=new Map();
  function load(path){
    const f=resolve(src,path);if(cache.has(f))return cache.get(f);
    const js=ts.transpileModule(readFileSync(f+'.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
    const m={exports:{}};Function('module','exports','require',js)(m,m.exports,id=>{
      const abs=id.startsWith('@/')?resolve(src,id.slice(2)):id.startsWith('.')?resolve(dirname(f),id):'';
      if(Object.hasOwn(deps,id))return deps[id];const alias='@/'+abs.slice(src.length);if(Object.hasOwn(deps,alias))return deps[alias];
      assert.ok(abs.startsWith(src),id);return load(abs);
    });cache.set(f,m.exports);return m.exports;
  }
  const routes=Object.fromEntries(['context','workspace','detail','update'].map(k=>[k,load('app/api/marketing-dashboard/'+k+'/route')]));
  const get=(name,params={},headers={})=>routes[name].GET(new Request('https://fixture.invalid/api/marketing-dashboard/'+name+'?'+new URLSearchParams(params),{headers}));
  const post=(body,origin='https://fixture.invalid')=>routes.update.POST(new Request('https://fixture.invalid/api/marketing-dashboard/update',{method:'POST',
    headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}));
  return {get,post,state};
}
function mock(s,data,error=null){s.rpc=async()=>({data,error});}
const emptyPage=(section,extra={})=>({agencyId:agency,role,section,state:'empty',total:0,asOf:stamp,rows:[],metrics:[],hasMore:false,...extra});
function local(db,state) {
  state.rpc=async(name,params)=>{
    const keys=methodArgs[name];assert.ok(keys,name);
    try{return {data:(await db.query('select public.'+name+'('+keys.map((_,i)=>'$'+(i+1)).join(',')+') v',keys.map(k=>params[k]))).rows[0].v,error:null};}
    catch(e){return {data:null,error:{code:e.code,message:e.message}};}
  };
}
async function body(response,status=200){
  const value=await response.json();assert.equal(response.status,status,JSON.stringify(value));
  assert.doesNotMatch(JSON.stringify(value),/SYNTHETIC-SECRET|private-comment|private-id|555000|wrong-sender|access_token|ultramsg/i);return value;
}

test('context binds 105 exact grants including opaque agency IDs, rejects foreign roles, duplicates, changed rights and request impersonation',async()=>{
  const {state,get}=handlers();state.grants=Array.from({length:105},(_,i)=>grant(['marketing.dashboard.view','lead.view'],'Agency_বাংলা/'+i));
  const raw={userId:user,asOf:stamp,assignments:state.grants.map(a=>({role,agencyId:a.agencyId,name:a.agencyId,permissions:a.permissions}))};
  mock(state,raw);const context=await body(await get('context'));assert.equal(context.assignments.length,105);assert.equal(JSON.parse(context.binding).length,105);
  raw.assignments.reverse();assert.equal((await body(await get('context'))).binding,context.binding);
  raw.assignments[0].permissions=['marketing.dashboard.view'];await body(await get('context'),409);
  raw.assignments[0]=raw.assignments[1];await body(await get('context'),403);
  raw.userId='a-different-user';await body(await get('context'),503);
  for(const roleName of ['master_admin','agency_admin','operations_staff','finance_staff','central_admin']){
    state.grants=[{...grant(),role:roleName}];await body(await get('workspace',query('leads')),403);
  }
  state.grants=[grant()];await body(await get('workspace',query('leads',{role})),400);
  await body(await get('workspace',query('leads'),{'x-organization-id':'foreign'}),400);
  await body(await get('workspace',query('leads',{agency:'other'})),403);await body(await get('context',{userId:user}),400);
});

test('workspace/detail projection fails closed on leaked channel data, ungranted campaign metrics, wrong agency/record and bad numeric IDs',async()=>{
  const {state,get,post}=handlers(),m=(key,n)=>({key,value:n,state:n===0?'empty':'available',label:key});
  state.grants=[grant(['marketing.dashboard.view','whatsapp.view','campaign.view','inquiry.view'])];
  const fake=emptyPage('inbox',{state:'available',total:1,rows:[{id:'inbound-'+digest,label:'Messenger · #1',status:'received',source:'messenger',
    replyWindow:'open',preference:'unknown',takeover:'unknown'}]});mock(state,fake);await body(await get('workspace',query('inbox')),503);
  fake.rows[0].source='whatsapp';fake.rows[0].label='WhatsApp · #1';fake.rows[0].body='SYNTHETIC-SECRET';assert.equal((await body(await get('workspace',query('inbox')))).rows[0].body,undefined);
  mock(state,emptyPage('campaigns',{metrics:[m('campaignAssignedInquiries',3)]}));await body(await get('workspace',query('campaigns')),503);
  mock(state,emptyPage('overview',{metrics:[m('revenue',11)]}));await body(await get('workspace',query('overview')),503);
  mock(state,emptyPage('inbox',{agencyId:'other'}));await body(await get('workspace',query('inbox')),503);
  await body(await get('workspace',query('reports')),403);await body(await get('workspace',query('overview',{page:'4'})),400);
  await body(await get('detail',query('inquiries',{id:'9223372036854775808'})),400);
  const input={...query('inquiries',{id:'1602'}),action:'note',value:'small',expected:digest,confirmed:true};
  await body(await post({...input,role}),400);await body(await post({...input,action:'assign'}),400);await body(await post(input),403);
  state.grants=[grant()];await body(await post(input,'https://invalid.origin'),403);await body(await post({...input,confirmed:false}),400);
  await body(await post({...input,section:'adLeads'}),403);await body(await post({...input,action:'followup',value:'2030-12-01'}),400);
  await body(await post({...input,section:'leads',action:'followup',value:'2029-02-30'}),400);
  await body(await post({...input,action:'note',value:'x'.repeat(2001)}),400);
  mock(state,{ok:true,agencyId:'other',role,section:'inquiries',id:'1602'});await body(await post(input),503);
});

test('real isolated SQL through marketing routes verifies owned CRM/Lead Ads records, native workflow edits, source-labeled analytics and revocation',async()=>{
  const db=new PGlite();
  try{
    await seedSprint16(db);await signInMarketing(db);const {state,get,post}=handlers();local(db,state);
    const context=await body(await get('context'));assert.equal(context.userId,user);assert.ok(context.assignments.find(a=>a.agencyId===agency));
    const overview=await body(await get('workspace',query('overview')));assert.ok(overview.metrics.some(m=>m.key==='campaigns'&&m.state==='unavailable'&&m.value===null));
    for(const section of ['leads','adLeads','inquiries','tasks','reports','activity']){
      const res=await body(await get('workspace',query(section)));assert.equal(res.section,section);assert.equal(res.role,role);
    }
    let lead=await body(await get('detail',query('leads',{id:'1601'})));
    state.writes=false;
    const change={agency,section:'leads',id:'1601',action:'status',value:'Interested',expected:lead.revision,confirmed:true};
    assert.ok(lead.actions.includes('status'));
    state.preview=true;await body(await post(change),403);state.preview=false;
    assert.equal((await body(await post(change))).ok,true);
    assert.equal((await body(await post(change))).ok,true);
    await body(await post({...change,value:'Qualified'}),409);
    lead=await body(await get('detail',query('leads',{id:'1601'})));assert.equal(lead.record.status,'interested');
    const ads=await body(await get('detail',query('adLeads',{id:'1603'})));assert.deepEqual(ads.actions,[]);assert.equal(ads.record.source,'lead_ads');
    const paused=await body(await get('detail',query('inquiries',{id:'1602'})));assert.deepEqual(paused.actions,[]);
    state.writes=true;
    const inquiry=await body(await get('detail',query('inquiries',{id:'1602'})));assert.ok(inquiry.actions.includes('note'));
    await body(await post({agency,section:'inquiries',id:'1602',action:'note',expected:inquiry.revision,value:'Synthetic scoped follow-up',confirmed:true}));
    const updated=await body(await get('detail',query('inquiries',{id:'1602'})));assert.equal(updated.note,'Synthetic scoped follow-up');
    assert.ok(updated.history.length>0);
    await body(await get('detail',query('inquiries',{id:'1301'})),403);
    assert.equal((await body(await get('workspace',query('leads',{q:'will-not-exist'})))).state,'empty');
    await signInMarketing(db,masterId);await db.query("select public.s11_set_agency_grant($1,'marketing_staff','alislah','revoked','{}',null,true)",[user]);await signInMarketing(db);
    for(const [endpoint,p] of [['context',{}],['workspace',query('leads')],['detail',query('inquiries',{id:'1602'})]])await body(await get(endpoint,p),403);
  }finally{await db.close();}
});

test('original native official Meta readers isolate campaign, sender, comments, scoped STOP/handover/receipts and partial source availability',async()=>{
  const db=new PGlite();
  try{
    await seedSprint16(db);await seedMarketingChannels(db);await signInMarketing(db);const {state,get}=handlers();local(db,state);
    const inbox=await body(await get('workspace',query('inbox')));assert.equal(inbox.total,4);
    assert.deepEqual(inbox.metrics.map(m=>[m.key,m.value]),[['whatsappMessages',2],['messengerMessages',1],['facebookComments',1]]);
    const whatsapp=inbox.rows.find(r=>r.status==='delivered');assert.equal(whatsapp.source,'whatsapp');assert.equal(whatsapp.preference,'stop_observed');
    assert.equal(whatsapp.replyWindow,'closed');
    const activity=await body(await get('workspace',query('activity')));assert.ok(activity.rows.some(x=>x.label==='official.whatsapp.reply_requested'));assert.equal(whatsapp.takeover,'staff_active');
    const messenger=inbox.rows.find(r=>r.source==='messenger');assert.equal(messenger.preference,'unknown');assert.equal(messenger.replyWindow,'open');
    assert.match(inbox.rows.find(r=>r.source==='facebook_comment').id,/^comment-[0-9a-f]{64}$/);
    const campaign=await body(await get('workspace',query('campaigns')));assert.deepEqual(campaign.rows.map(x=>[x.label,x.attributedInquiries]),[['Synthetic recruitment',1]]);
    assert.equal(campaign.rows[0].status,'routing_enabled');assert.equal((await body(await get('workspace',query('campaigns',{status:'routing_disabled'})))).state,'empty');
    const scoped=async keys=>{await signInMarketing(db,masterId);await db.query("select public.s11_set_agency_grant($1,'marketing_staff','alislah','active',$2,null,true)",[user,keys]);
      await signInMarketing(db);state.grants=[grant(keys)];};
    await scoped(['marketing.dashboard.view','whatsapp.view','campaign.view']);
    assert.equal((await body(await get('workspace',query('inbox')))).total,2);
    const limited=await body(await get('workspace',query('campaigns')));assert.equal(limited.rows[0].attributedInquiries,undefined);
    assert.equal(limited.metrics.find(m=>m.key==='campaignAssignedInquiries').value,null);
    await scoped(['marketing.dashboard.view','audit.view','messenger.view']);
    assert.equal((await body(await get('workspace',query('activity')))).rows.some(x=>x.label==='official.whatsapp.reply_requested'),false);
    await scoped(marketingKeys);
    await db.exec("reset role;update lead_routing.official_meta_reply set ownership_version=0 where request_id='56000000-0000-4000-8000-000000000101'");
    await signInMarketing(db);assert.equal((await body(await get('workspace',query('activity')))).rows.some(x=>x.label==='official.whatsapp.reply_requested'),false);
    assert.equal((await body(await get('workspace',query('inbox')))).rows.some(x=>x.status==='delivered'),false);
    await db.exec("reset role;update lead_routing.official_meta_reply set ownership_version=1 where request_id='56000000-0000-4000-8000-000000000101'");
    await db.exec('reset role;alter table lead_routing.official_meta_interaction rename to missing_comment_source');await signInMarketing(db);
    const partial=await body(await get('workspace',query('inbox')));assert.equal(partial.state,'available');assert.equal(partial.total,null);
    assert.equal(partial.rows.length,3);assert.equal(partial.metrics.find(m=>m.key==='facebookComments').state,'unavailable');
    await db.exec('reset role');await db.exec(readFileSync(new URL('../../supabase/rollbacks/'+channelMigration,import.meta.url),'utf8'));
    assert.equal((await db.query("select to_regprocedure('public.s16_marketing_channel(text,text,text,text,int,int)') v")).rows[0].v,null);
    assert.equal((await db.query('select count(*)::int n from lead_routing.official_meta_reply')).rows[0].n>0,true);
  }finally{await db.close();}
});
