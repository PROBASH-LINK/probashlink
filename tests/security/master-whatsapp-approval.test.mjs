import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function load(file,deps={},globals={}){const scope={exports:{}};const code=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;vm.runInNewContext(code,{exports:scope.exports,module:scope,require:name=>{if(Object.hasOwn(deps,name))return deps[name];throw Error('Unexpected dependency '+name);},...globals});return scope.exports;}
const model=load('src/lib/lead-routing/meta-triage.ts');
const item={id:'8',channel:'whatsapp',account:'1495328603655136',peer:'123456789',preview:'Fixture only',receivedAt:'2026-11-25T00:00:00Z'};
const inquiry={id:'28',version:'3',agency:'alislah',staff:'12',topic:null,peers:null};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function harness({readOnly=false,loading=false,loadError='',transport}={}){
 const states=[{asOf:'2026-11-25T00:01:00Z',messages:[{...item}],interactions:[],inquiries:[{...inquiry}],readOnly},loadError,0,loading?-1:0,{},'',null,''],refs=[],requests=[];let cursor=0,ref=0,tree;
 const react={useState:init=>{const key=cursor++;if(!(key in states))states[key]=typeof init==='function'?init():init;return [states[key],value=>{states[key]=typeof value==='function'?value(states[key]):value;}];},useRef:init=>refs[ref]??(refs[ref++]={current:init}),useEffect:()=>{},useMemo:fn=>fn(),useSyncExternalStore:()=> 'en'};
 const exports=load('src/components/master-dashboard/MetaTriage.tsx',{'react':react,'react/jsx-runtime':{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})},'lucide-react':new Proxy({},{get:()=>()=>null}),'@/lib/lead-routing/meta-triage':model,'./meta-triage.module.css':{}},{fetch:async(url,options)=>{assert.equal(url,'/api/admin/meta-triage');assert.equal(options.method,'POST');const body=JSON.parse(options.body);requests.push(body);return transport?transport(body):{ok:true,json:async()=>body.kind==='dismiss'?{kind:'dismiss',id:body.id,state:'dismissed'}:{kind:body.kind,id:body.id,inquiry:body.inquiry,state:'bound'}};}});
 const render=()=>{cursor=0;ref=0;tree=exports.default();};
 const nodes=()=>{const result=[];function walk(n){if(Array.isArray(n)){n.forEach(walk);return;}if(!n||typeof n!=='object')return;result.push(n);walk(n.props?.children);}walk(tree);return result;};
 const text=n=>typeof n==='string'?n:Array.isArray(n)?n.map(text).join(''):n&&typeof n==='object'?text(n.props?.children):'';
 const button=label=>{const found=nodes().find(n=>n.type==='button'&&text(n).includes(label));assert.ok(found,'Missing '+label);return found;};
 const evidence=value=>{nodes().find(n=>n.type==='input'&&n.props.maxLength===500).props.onChange({target:{value}});render();};
 const choose=()=>{nodes().find(n=>n.type==='select').props.onChange({target:{value:'28'}});render();};
 render();return {states,requests,render,button,evidence,choose,text:()=>text(tree)};
}

test('Approve binds the existing assignment/version once, even on rapid duplicate clicks',async()=>{
 let release;const pending=new Promise(resolve=>{release=resolve;});const h=harness({transport:body=>pending.then(()=>({ok:true,json:async()=>({kind:body.kind,id:body.id,inquiry:body.inquiry,state:'bound'})}))});h.choose();h.evidence('Owner reviewed fixture');const click=h.button('Approve & bind').props.onClick;click();click();assert.equal(h.requests.length,1);assert.deepEqual(h.requests[0],{kind:'message',id:'8',inquiry:'28',version:'3',evidence:'Owner reviewed fixture'});release();await tick();h.render();assert.equal(h.states[0].messages.length,0);assert.equal(h.states[6].code,'BOUND');assert.equal(h.states[2],1);
});
test('Reject uses the existing audited dismiss action without creating an assignment',async()=>{
 const h=harness();h.evidence('Not relevant fixture');h.button('Reject').props.onClick();await tick();assert.equal(h.requests.length,1);assert.equal(h.requests[0].kind,'dismiss');assert.equal(h.requests[0].inquiry,null);assert.equal(h.requests[0].version,null);assert.equal(h.states[0].messages.length,0);assert.equal(h.states[6].code,'DISMISSED');
});
test('message evidence shorter than the existing audit constraint never posts',()=>{
 const h=harness();h.choose();h.evidence('four');h.button('Approve & bind').props.onClick();h.button('Reject').props.onClick();assert.equal(h.requests.length,0);assert.equal(h.states[6].code,'EVIDENCE_REQUIRED');
});
for(const [name,options]of [['read-only',{readOnly:true}],['refresh pending',{loading:true}],['failed refresh',{loadError:'META_TRIAGE_UNAVAILABLE'}]]){
 test(name+' queue cannot submit decisions from its retained snapshot',()=>{const h=harness(options);h.choose();h.evidence('Owner reviewed fixture');const action=h.button('Approve & bind');assert.equal(action.props.disabled,true);action.props.onClick();assert.equal(h.requests.length,0);});
}
test('assignment-version conflict keeps the event pending and refreshes instead of claiming approval',async()=>{
 const h=harness({transport:async()=>({ok:false,json:async()=>({error:'META_TRIAGE_STATE_CHANGED'})})});h.choose();h.evidence('Owner reviewed fixture');h.button('Approve & bind').props.onClick();await tick();assert.equal(h.states[0].messages.length,1);assert.equal(h.states[6].tone,'error');assert.equal(h.states[2],1);
});
test('an unrelated HTTP-200 result is not accepted as a saved approval',async()=>{
 const h=harness({transport:async()=>({ok:true,json:async()=>({kind:'message',id:'9',inquiry:'28',state:'bound'})})});h.choose();h.evidence('Owner reviewed fixture');h.button('Approve & bind').props.onClick();await tick();assert.equal(h.states[0].messages.length,1);assert.equal(h.states[6].tone,'error');
});
test('server request validation matches message audit minimum and preserves interaction contracts',()=>{
 for(const kind of ['message','dismiss']){assert.equal(model.validTriageEvidence(kind,'four'),false);assert.equal(model.validTriageEvidence(kind,' valid '),true);assert.equal(model.parseBindRequest({kind,id:'8',inquiry:kind==='message'?'28':null,version:kind==='message'?'3':null,evidence:'four'}),null);}assert.equal(model.validTriageEvidence('comment','x'),true);assert.equal(model.validTriageEvidence('call','x'),true);
});
test('Hold remains pending Central intake; no invented persisted status/action is offered',()=>{
 const h=harness();assert.match(h.text(),/no separate audited Hold action/);assert.match(h.text(),/does not create leads or activate routing/);assert.equal(model.parseBindRequest({kind:'hold',id:'8',evidence:'Keep fixture pending'}),null);assert.equal(h.requests.length,0);assert.equal(h.states[0].messages.length,1);
});
