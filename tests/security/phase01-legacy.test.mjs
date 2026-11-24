import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {readRemoteInterviews} from '../../src/app/management/dashboard/remote-staff/interview-reader.ts';

const source = path => readFileSync(new URL('../../src/'+path, import.meta.url),'utf8');
const path = 'app/management/dashboard/remote-staff/';
const signal = new AbortController().signal;
const member = {full_name:'Synthetic Remote',team_leader:'Synthetic Leader'};
const interview = {id:7,staff_ref:member.full_name,name:'Synthetic Candidate',result:'Sent to HQ'};
const ok = data => ({data,error:null});
const failed = {data:null,error:{code:'42501'}};

function fixture(roster, interviews) {
  const calls = [];
  const client = {from(table) {
    calls.push([table]);
    const query = {};
    for (const method of ['select','eq','in','order']) {
      query[method] = (...args) => {calls.push([method,...args]);return query;};
    }
    query.abortSignal = async s => {
      assert.equal(s, signal);
      return table === 'remote_staff_list' ? roster : interviews;
    };
    return query;
  }};
  return {client,calls};
}

test('staff interview reads require verified name scope, a readable roster and caller-visible interviews',async()=>{
  for (const profile of [{role:'Staff'}, {role:'Staff',name:member.team_leader}]) {
    const {client,calls} = fixture(failed,ok([interview]));
    await assert.rejects(readRemoteInterviews(client,profile,'handover',signal),/TEAM_SCOPE_UNAVAILABLE/);
    assert.ok(!calls.some(([op])=>op==='interview_list'));
  }
  const {client,calls} = fixture(ok([member]),ok([interview]));
  const result = await readRemoteInterviews(client,{role:'Staff',name:member.team_leader},'handover',signal);
  assert.equal(result.canAct,false);
  assert.equal(result.rows[0].team_leader,member.team_leader);
  assert.ok(calls.some(([op,key,value])=>op==='eq'&&key==='team_leader'&&value===member.team_leader));
  assert.ok(calls.some(([op,key,value])=>op==='in'&&key==='staff_ref'&&value[0]===member.full_name));
});

test('an unavailable interview source differs from an empty authorized list; Admin and HR retain their existing read scopes',async()=>{
  for (const view of ['handover','withdrawals']) {
    const broken = fixture(ok([member]),failed);
    await assert.rejects(readRemoteInterviews(broken.client,{role:'Admin'},view,signal), /INTERVIEWS_UNAVAILABLE/);
    const empty = fixture(ok([member]),ok([]));
    assert.deepEqual(await readRemoteInterviews(empty.client,{role:'HR'},view,signal), {rows:[],canAct:false});
    const rows = fixture(failed,ok([interview]));
    const result = await readRemoteInterviews(rows.client,{role:'Admin'},view,signal);
    assert.equal(result.rows[0].team_leader,'—');
    assert.equal(result.canAct,true);
    assert.ok(!rows.calls.some(([op,key])=>op==='in'&&key==='staff_ref'));
  }
});

function compile(file, mocks) {
  const {outputText} = ts.transpileModule(source(file),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,
  }});
  const compiled = {exports:{}};
  vm.runInNewContext(outputText,{module:compiled,exports:compiled.exports,URLSearchParams,Headers,Request,Response,Date,TextDecoder,console,
    require(name) {assert.ok(Object.hasOwn(mocks,name),name);return mocks[name];}});
  return compiled.exports;
}

function screen(file, list) {
  const component=compile(path+file+'/page.tsx',{
    'react/jsx-runtime':jsx,react:React,'next/image':()=>null,'react-hot-toast':{Toaster:()=>null},
    'lucide-react':{Loader2:()=>null},'@/lib/remote-staff/client':{},'@/lib/documents/legacy-client':{},
    '../use-remote-interviews':{useRemoteInterviews:()=>({...list,loading:false,refresh(){}})},
  }).default;
  return renderToStaticMarkup(React.createElement(component));
}

test('both legacy pages render source failure, limited empty results, and Admin-only native actions',()=>{
  for (const [file,action] of [['passports',/Mark Fit/],['withdrawals',/Pay Commission/]]) {
    const text = file==='passports' ? 'HQ handovers are unavailable' : 'Withdrawal records are unavailable';
    assert.ok(screen(file,{rows:[],unavailable:true}).includes(text));
    assert.match(screen(file,{rows:[],unavailable:false}),/visible to your account/);
    const rows=[{...interview,result:file==='passports'?'Sent to HQ':'PASSED'}];
    assert.match(screen(file,{rows,canAct:false}),/Admin action required/);
    assert.match(screen(file,{rows,canAct:true}),action);
    assert.doesNotMatch(screen(file,{rows,canAct:true}),/Add Schedule|Save Changes/);
  }
  assert.doesNotMatch(source(path+'passports/page.tsx'),/\.insert\(|\.update\(/);
  assert.doesNotMatch(source(path+'withdrawals/page.tsx'),/bkash_number/);
});

test('legacy interview gaps leave independent management totals available and preserve positive visible counts',async()=>{
  const overview = await import('../../src/lib/dashboard/overview.ts');
  for (const value of ['unavailable','0','3']) {
    const read = async (table,_query,_headers,method) => {
      if (table==='interview_list'&&value==='unavailable') throw Error('SOURCE_UNAVAILABLE');
      const count=table==='interview_list'?value:table==='staff_list'?'7':'0';
      return new Response(method==='HEAD'?null:'[]',{headers:{'content-range':'*/'+count}});
    };
    const page=compile('lib/dashboard/load-overview.ts',{
      'server-only':{},'@/lib/security/dashboard-reader':{createDashboardReader:async()=>read},
      '@/lib/security/http':{readBody:async(req)=>new Uint8Array(await req.arrayBuffer())},'./overview':overview,
    });
    const result=await page.loadOverview(new Request('http://fixture.invalid'));
    assert.equal(result.interviews,value==='3'?3:null);
    assert.equal(result.staff,7);
  }
});
