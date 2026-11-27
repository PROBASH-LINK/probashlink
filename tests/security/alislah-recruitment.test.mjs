import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';

const org='10000000-0000-4000-8000-000000000001',otherOrg='10000000-0000-4000-8000-000000000002';
const owner='20000000-0000-4000-8000-000000000001',other='20000000-0000-4000-8000-000000000002';
const key='passport:42';

test('Smart Tracking displays recorded destinations and never reads a completed processing checklist as job joining',async()=>{
  const source=await readFile(new URL('../../src/app/smart-tracking/page.tsx',import.meta.url),'utf8');
  const exports={};
  const jsx=(type,props)=>({type,props});
  let passport,spoken;
  const dependencies={
    react:{useEffect:()=>{},useRef:()=>({current:{cancel:()=>{},speak:utterance=>{spoken=utterance.text;}}}),
      useState:initial=>[initial,()=>{}],useSyncExternalStore:()=>''},
    'react/jsx-runtime':{jsx,jsxs:jsx},
    '@tanstack/react-query':{useQuery:()=>({data:{results:{passport,interview:null,afterKsa:null,return:null}}})},
  };
  vm.runInNewContext(ts.transpileModule(source,{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
  }).outputText,{exports,require:name=>dependencies[name]??{},SpeechSynthesisUtterance:class{constructor(text){this.text=text;}}});
  const children=node=>Array.isArray(node)?node.flatMap(children):node?.props?[node,...children(node.props.children)]:[node];
  const render=row=>{passport=row;return children(exports.default());};
  const travel=render({name:'Fixture',passport_no:'FIXTURE42',country:'Malaysia',medical_status:'DONE'});
  assert.ok(travel.includes('Malaysia'));
  assert.ok(travel.includes('Medical Status'));
  assert.ok(!travel.includes('Mofa Attestation'));
  const saudi=render({name:'Fixture',passport_no:'FIXTURE42',country:'Saudi Arabia',medical_status:'DONE',
    police_status:'DONE',mofa_status:'DONE',tasheer_status:'DONE',fit_card_status:'DONE',visa_status:'DONE',bmet_status:'DONE',ticket_status:'DONE'});
  saudi.find(node=>node?.type==='button'&&String(node.props.children).includes('Replay Audio')).props.onClick();
  assert.match(spoken,/চাকরিতে যোগদানের যাচাইকৃত তথ্য/);
  assert.doesNotMatch(spoken,/সকল প্রসেস সম্পন্ন/);
});

test('AL ISLAH joins verified leads and recruitment evidence to the authorized current records',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec(`create role anon;create role authenticated;create role service_role;
    create schema auth; create schema app_private;
    create table auth.users(id uuid primary key); create table public.app_organizations(id uuid primary key);
    create table public.leads(id bigint primary key,status text);
    insert into auth.users values ('${owner}'),('${other}'); insert into public.app_organizations values ('${org}'),('${otherOrg}');
    insert into public.leads values(1,'Converted'),(2,'Qualified'),(3,'Converted');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.actor',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal',current_setting('test.aal',true))$$;
    create function app_private.session_is_active() returns boolean language sql stable as $$select current_setting('test.active',true)='yes'$$;
    create function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$select $1='${owner}' and $2='${org}'$$;
    create function public.alislah_ksa_work_read() returns jsonb language sql stable as $$select current_setting('test.ledger',true)::jsonb$$;
    create function public.app_can_access_record(text,text,text,uuid) returns boolean language sql stable as $$
      select $1='leads' and $2 in ('1','2') and $3='leads.update' and $4='${org}'$$;
    create function public.app_workflow_passport_lookup(text,text) returns jsonb language sql stable as $$
      select case $2 when 'FIXTURE42' then '{"company":"alislah","country":"Saudi Arabia","passportNo":"FIXTURE42","passportId":42}'::jsonb
      when 'FIXTURE43' then '{"company":"alislah","country":"Saudi Arabia","passportNo":"FIXTURE43","passportId":43}'::jsonb
      when 'FOREIGN42' then '{"company":"srp","country":"Saudi Arabia","passportNo":"FOREIGN42","passportId":42}'::jsonb end$$;`);
  await db.exec(await readFile(new URL('../../supabase/migrations/20261127150000_alislah_recruitment_completion.sql',import.meta.url),'utf8'));
  const ledger={company:'alislah',country:'Saudi Arabia',passengers:[{
    key,representative:'Fixture representative',received:true,working:true,iqamaIssued:true,completed:true,left:false,
  }],flights:[{key,representative:'Fixture representative',assignmentVersion:1,arrivalAt:'2026-01-07T08:00:00Z',
    ticketPath:'alislah/passport/42/10000000-0000-4000-8000-000000000042.pdf'}]};
  const proof={employer:'Fixture Employer',position:'Fixture work',placementReference:'PLACEMENT-42',joiningReference:'JOINING-42',
    clearanceReference:'CLEARANCE-42',joinedAt:'2026-01-08T08:00:00.000Z',evidenceVerified:true};
  const seed=async(value=ledger)=>db.query("select set_config('test.ledger',$1,false)",[JSON.stringify(value)]);
  const result=async(sql,args=[]) => (await db.query(sql,args)).rows[0].result;
  async function as(fn,{user=owner,aal='aal2',active='yes'}={}){
    await db.query("select set_config('test.actor',$1,false),set_config('test.aal',$2,false),set_config('test.active',$3,false)",[user,aal,active]);
    await db.exec('set role authenticated');
    try{return await fn();}finally{await db.exec('reset role');}
  }
  const verify=(input=null,args={})=>as(()=>result('select public.app_alislah_recruitment_completion($1,$2,$3) as result',
    [args.org??org,args.key??key,input]),args);
  const link=(passport=null,country=null,args={})=>as(()=>result('select public.app_alislah_lead_candidate($1,$2,$3,$4,$5) as result',
    [args.org??org,args.lead??1,country,passport,args.confirmed??true]),args);
  const deny=(promise,code)=>assert.rejects(promise,error=>error.code===code);
  await seed();

  await t.test('requires Master, tenant, session and private table permissions',async()=>{
    await deny(verify(null,{user:other}),'42501');
    await deny(verify(null,{org:otherOrg}),'42501');
    await deny(verify(null,{active:'no'}),'42501');
    await deny(verify(proof,{aal:'aal1'}),'42501');
    await deny(verify(null,{key:'passport:43'}),'P0002');
    assert.equal(await result("select has_table_privilege('authenticated','app_private.alislah_recruitment_completion','SELECT') as result"),false);
    assert.equal(await result("select has_table_privilege('service_role','app_private.alislah_lead_candidate','INSERT') as result"),false);
    assert.deepEqual(await verify(),{key,ready:true,confirmation:null});
  });

  await t.test('does not infer success from flight or legacy work flags and requires reviewed evidence',async()=>{
    for(const flag of ['received','working','iqamaIssued','completed']){
      await seed({...ledger,passengers:[{...ledger.passengers[0],[flag]:false}]});
      assert.equal((await verify()).ready,false);
      await deny(verify(proof),'PT409');
    }
    await seed({...ledger,flights:[{...ledger.flights[0],representative:'Wrong representative'}]});
    await deny(verify(proof),'PT409');
    await seed({...ledger,flights:[{...ledger.flights[0],ticketPath:'alislah/passport/43/unverified.pdf'}]});
    await deny(verify(proof),'PT409');
    await seed();
    await deny(verify({...proof,evidenceVerified:false}),'22023');
    await deny(verify({...proof,joiningReference:proof.placementReference}),'22023');
    await deny(verify({...proof,clearanceReference:null}),'22023');
    await deny(verify({...proof,joinedAt:'2026-01-06T08:00:00.000Z'}),'22023');
    await deny(verify({...proof,joinedAt:'2999-01-08T08:00:00.000Z'}),'22023');
  });

  await t.test('saves one auditable verification and invalidates success on a changed assignment or closed case',async()=>{
    const saved=await verify(proof);
    assert.equal(saved.confirmation.employer,proof.employer);
    assert.equal(saved.confirmation.position,proof.position);
    assert.deepEqual(await verify(proof),saved);
    await deny(verify({...proof,employer:'Different Employer'}),'PT409');
    await seed({...ledger,flights:[{...ledger.flights[0],assignmentVersion:2}]});
    assert.equal((await verify()).confirmation,null);
    await seed({...ledger,passengers:[{...ledger.passengers[0],left:true}]});
    assert.equal((await verify()).confirmation,null);
    assert.equal(await result('select verified_by as result from app_private.alislah_recruitment_completion'),owner);
  });

  await t.test('links an already converted lead to an existing authorized candidate exactly once',async()=>{
    const country='Saudi Arabia';
    assert.deepEqual(await link(),{lead:'1',candidate:null});
    await deny(link('FIXTURE42',country,{lead:3}),'42501');
    await deny(link('FIXTURE42',country,{org:otherOrg}),'42501');
    await deny(link('FIXTURE42',country,{lead:2}),'PT409');
    await deny(link('FOREIGN42',country),'P0002');
    await deny(link('FIXTURE42','Malaysia'),'P0002');
    await deny(link('FIXTURE42',country,{confirmed:false}),'22023');
    const saved=await link('FIXTURE42',country);
    assert.equal(saved.candidate.passportId,'42');
    assert.deepEqual(await link('FIXTURE42',country),saved);
    await deny(link('FIXTURE43',country),'PT409');
    assert.deepEqual(await link(),saved);
  });
});

test('recruitment API rejects preview, caller-supplied ownership and unverified responses',async()=>{
  const path='../../src/app/api/master/alislah-ksa-work/recruitment/route.ts';
  const source=await readFile(new URL(path,import.meta.url),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const origin='https://fixture.invalid',project='https://central.fixture.invalid';
  const calls=[];
  const date='2026-01-08T08:00:00.000Z';
  const verification={employer:'Fixture Employer',position:'Fixture position',joinedAt:date,verifiedAt:date,placementReference:'private'};
  let config={url:project,preview:false},allowed=true,record={key,ready:true,confirmation:verification};
  class AccessError extends Error{constructor(status,message){super(message);this.status=status;}}
  const modules={
    '@/lib/security/access':{AccessError,accessFailure:error=>Response.json({error:error.message},{status:error.status})},
    '@/lib/security/auth-config':{authConfiguration:async()=>config},
    '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'},readJson:request=>request.json(),textField:value=>value},
    '@/lib/security/master-owner':{requireMasterOwner:async()=>{
      if(!allowed)throw new AccessError(403,'MASTER_DENIED');
      return {organizationId:org,supabase:{rpc:async(name,args)=>{calls.push([name,args.p_org,args.p_key]);return {data:record,error:null};}}};
    }},
    '@/lib/security/owner-pilot':{ownerPilotOrigin:project},
    '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
    '@/lib/security/workspace-origin':{workspaceReadOrigin:request=>request.headers.get('origin')===origin,workspaceSameOrigin:request=>request.headers.get('origin')===origin},
    '@/lib/ksa-work/flight-ticket':{validFlightKey:value=>value===key},
  };
  const api={};vm.runInNewContext(code,{exports:api,require:name=>modules[name],URL,Response,Date,process:{env:{APP_ORIGIN:origin}}});
  const request=(input,actualOrigin=origin)=>new Request(origin+'/recruitment?key='+encodeURIComponent(key),{
    method:input?'POST':'GET',headers:{origin:actualOrigin},body:input?JSON.stringify(input):undefined,
  });
  assert.equal((await api.GET(request(undefined,'https://untrusted.invalid'))).status,403);
  config={url:project,preview:true};assert.equal((await api.GET(request())).status,503);
  config={url:project,preview:false};allowed=false;assert.equal((await api.GET(request())).status,403);
  allowed=true;assert.equal((await api.POST(request({evidenceVerified:true,joinedAt:date,organization:otherOrg}))).status,400);
  assert.deepEqual(calls,[]);
  const response=await api.GET(request());assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(await response.json(),{ready:true,confirmation:{employer:verification.employer,position:verification.position,joinedAt:date,verifiedAt:date}});
  assert.deepEqual(calls,[['app_alislah_recruitment_completion',org,key]]);
  record={...record,key:'passport:43'};assert.equal((await api.GET(request())).status,503);
});
