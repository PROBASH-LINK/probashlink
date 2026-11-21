import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {createJiti} from 'jiti';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';

const root=new URL('../../',import.meta.url);
const load=createJiti(import.meta.url);
const conversation='c0000000-0000-4000-8000-000000000011';
const requestId='c0000000-0000-4000-8000-000000000022';
const source=readFileSync(new URL('src/components/live-chat/NativeWhatsAppReply.tsx',root),'utf8');
const script=ts.transpileModule(source,{compilerOptions:{
  target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,
}}).outputText;
const tick=()=>new Promise(resolve=>setImmediate(resolve));

// Exercise the component's actual effects and event handlers. Every HTTP response comes from the fixture.
function fixture(company='srp') {
  const requests=[],results=[],cells=[];
  let cursor=0,cleanup,effect,current=true,tree,response;
  const react={
    useState(initial){const i=cursor++;if(!(i in cells))cells[i]=initial;
      return [cells[i],next=>{cells[i]=typeof next==='function'?next(cells[i]):next;}];},
    useRef(value){const i=cursor++;return cells[i]??={current:value};},
    useEffect(callback,deps){const i=cursor++;if(!cells[i]||deps.some((v,k)=>v!==cells[i][k])){
      cells[i]=deps;effect=callback;
    }},
  };
  const deps={
    react,'react/jsx-runtime':jsx,'lucide-react':{Send:()=>null},
    '@/lib/companies/chat-delivery-fetch':load(new URL('src/lib/companies/chat-delivery-fetch.ts',root).pathname),
    '@/lib/live-chat/send-outcome':load(new URL('src/lib/live-chat/send-outcome.ts',root).pathname),
    '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css':{default:{}},
    '@/lib/live-chat/mobile-layout':load(new URL('src/lib/live-chat/mobile-layout.ts',root).pathname),
  };
  const exports={};
  vm.runInNewContext(script,{exports,require:key=>deps[key],URLSearchParams,AbortSignal,AbortController,
    fetch:async(path,options)=>{requests.push([path,options]);return response(path,options);}});
  const draft={online:true,text:'Synthetic reply',entry:null,
    prepare:review=>({body:'Synthetic reply',requestId,previousUncertain:review}),
    finish:(_,state)=>{results.push(state);draft.entry=state==='success'?null:{submission:{state,body:'Synthetic reply'}};},
    write:()=>{},status:null};
  const props={company,conversation,draft,isCurrent:()=>current,onSent:()=>{},assignedInboxLink:null};
  function render(){
    cursor=0;tree=exports.default(props);
    if(effect){cleanup?.();cleanup=effect();effect=null;}
  }
  function find(predicate,node=tree){
    if(!node||typeof node!=='object')return null;
    if(!Array.isArray(node)&&predicate(node))return node;
    const children=Array.isArray(node)?node:node.props?.children;
    if(!children)return null;
    for(const child of [].concat(children)){const hit=find(predicate,child);if(hit)return hit;}
    return null;
  }
  return {render,find,requests,results,setResponse:f=>{response=f;},leave:()=>{current=false;cleanup?.();}};
}

test('native text stays hidden for denied, malformed, wrong-tenant, wrong-thread and stale grants',async()=>{
  for(const value of [null,{company:'srp',conversationId:conversation,canReply:false},
    {company:'ayman',conversationId:conversation,canReply:true},{company:'srp',conversationId:requestId,canReply:true},
    {company:'srp',conversationId:conversation,canReply:'true'}]){
    const f=fixture();f.setResponse(()=>Response.json(value));f.render();
    assert.equal(f.find(e=>e.type==='form'),null);
    await tick();f.render();
    assert.equal(f.find(e=>e.type==='form'),null);
    assert.deepEqual(f.requests.map(([url])=>url),['/api/companies/srp/send?conversation='+conversation]);
  }
  const f=fixture();let release;
  f.setResponse(()=>new Promise(resolve=>{release=resolve;}));f.render();f.leave();
  release(Response.json({company:'srp',conversationId:conversation,canReply:true}));
  await tick();f.render();
  assert.equal(f.find(e=>e.type==='form'),null);
});

test('each native text form verifies before sending, coalesces clicks and reviews the original receipt',async()=>{
  for(const company of ['srp','thawabet','ayman','mahmuda']){
    const f=fixture(company);
    f.setResponse(()=>Response.json({company,conversationId:conversation,canReply:true}));f.render();
    await tick();f.render();
    assert.ok(f.find(e=>e.type==='textarea'));
    assert.equal(f.find(e=>e.type==='input'),null);
    const form=f.find(e=>e.type==='form');
    let finishPost;
    f.setResponse(()=>new Promise(resolve=>{finishPost=resolve;}));
    form.props.onSubmit({preventDefault(){}});form.props.onSubmit({preventDefault(){}});
    assert.equal(f.requests.length,2);
    assert.equal(f.requests[1][0],'/api/companies/'+company+'/send');
    assert.equal(f.requests[1][1].method,'POST');
    assert.deepEqual(JSON.parse(f.requests[1][1].body),{conversationId:conversation,requestId,body:'Synthetic reply'});
    finishPost(Response.json({company,state:'pending'},{status:202}));await tick();f.render();
    assert.deepEqual(f.results,['needs_review']);
    const review=f.find(e=>e.type==='button'&&e.props.children==='Check previous message');
    f.setResponse(()=>Response.json({company,state:'accepted'}));review.props.onClick();
    await tick();f.render();
    assert.equal(f.requests[2][1].body,f.requests[1][1].body);
    assert.deepEqual(f.results,['needs_review','success']);
    f.leave();form.props.onSubmit({preventDefault(){}});assert.equal(f.requests.length,3);
  }
});
