import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as runtime from 'react/jsx-runtime';
import * as policy from '../../src/lib/security/policy.ts';
import * as model from '../../src/lib/passport-reader/registration-model.ts';

const companies=['thawabet','srp','mahmuda','ayman'];
const company='srp', id='8f2af180-bf78-44f5-bc86-0fd8ee2e7a86', key='871424a2-da66-4796-8623-c001e00943cf';
const actor='a050126a-61ca-46f5-86d7-8a67bf485f46', origin='https://ubeopzisaiymwguqchvm.supabase.co';
const url=origin+'/storage/v1/object/upload/sign/passport-reader-private/srp/'+actor+'/'+id+'?token=synthetic';
function load(path,imports={},globals={}){
 const code=ts.transpileModule(readFileSync(new URL('../../src/'+path,import.meta.url),'utf8'),{fileName:path,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const exports={};vm.runInNewContext(code,{exports,require:n=>n==='react/jsx-runtime'?runtime:imports[n]??{},crypto:webcrypto,URL,URLSearchParams,AbortController, ...globals});return exports;
}
const storage=load('lib/passport-reader/storage-ticket.ts',{
 '@/lib/security/policy':policy,'./registration-model':model,'@/lib/companies/business-project':{companyDataOrigin:()=>origin},'@/lib/security/owner-pilot':{ownerPilotOrigin:'https://qxuxaymcsrjpzjserwzd.supabase.co'},
});
const image=new File(['synthetic scan bytes'],'synthetic.png',{type:'image/png'});
function uploader({put=200,storageError,ticket=url,storageMode,proof={company,fileId:id},verifyStatus=200,cancel}={}){
 const calls=[];
 const fetch=async(path,opts)=>{
  calls.push({path,opts});
  if(calls.length===1)return Response.json({ref:id,uploadUrl:ticket,storageMode});
  if(calls.length===2){cancel?.abort();return storageError?Response.json(storageError,{status:put}):new Response(null,{status:put});}
  return Response.json(proof,{status:verifyStatus});
 };
 return {calls,verify:load('lib/passport-reader/upload-client.ts',{'../security/policy':policy,'./registration-model':model,'./storage-ticket':storage},{fetch}).verifiedOperationsScan};
}
test('an Operations scan reserves exact bytes, uploads to pinned storage and returns only the verified UUID',async()=>{
 const hash=createHash('sha256').update(await image.text()).digest('hex');
 for(const opts of [{put:200},{put:409},{put:400,storageError:{error:'Duplicate'}}]){
  const u=uploader(opts);
  assert.equal(await u.verify(company,image,key,new AbortController().signal),id);
  const [reserve,upload,verify]=u.calls;
  assert.equal(reserve.path,'/api/passport-reader/uploads');
  assert.equal(reserve.opts.headers['Idempotency-Key'],key);assert.equal(reserve.opts.headers['X-Content-SHA256'],hash);
  assert.deepEqual(JSON.parse(reserve.opts.body),{company,kind:'passport',fileName:image.name,mimeType:image.type,byteSize:image.size});
  assert.equal(upload.path,url);assert.equal(upload.opts.body,image);assert.equal(upload.opts.redirect,'error');assert.equal(upload.opts.credentials,'omit');
  assert.equal(verify.path,'/api/operations/scan/verify');assert.deepEqual(JSON.parse(verify.opts.body),{company,fileId:id});
 }
});
test('the Central ticket selects only Central storage for the reserved company and file',async()=>{
 const central=url.replace('ubeopzisaiymwguqchvm','qxuxaymcsrjpzjserwzd');
 const ok=uploader({ticket:central,storageMode:'central'});
 assert.equal(await ok.verify(company,image,key,new AbortController().signal),id);
 assert.equal(ok.calls[1].path,central);
 for(const opts of [{ticket:central},{ticket:url,storageMode:'central'},{ticket:central,storageMode:'other'},
  {ticket:central.replace('/srp/','/mahmuda/'),storageMode:'central'}]){
  const u=uploader(opts);await assert.rejects(u.verify(company,image,key,new AbortController().signal));assert.equal(u.calls.length,1);
 }
});
test('duplicate, changed company/reference, unexpected host, cancelled and unverified uploads cannot attach',async()=>{
 for(const opts of [{proof:{company:'ayman',fileId:id}},{put:409,verifyStatus:409},{proof:{company,fileId:key}},{put:502},{put:400,storageError:{error:'Invalid key'}},{ticket:url.replace('ubeopzisaiymwguqchvm','outside')} ]){
  const u=uploader(opts);await assert.rejects(u.verify(company,image,key,new AbortController().signal));
  if(opts.ticket)assert.equal(u.calls.length,1);
 }
 const abort=new AbortController(),u=uploader({cancel:abort});await assert.rejects(u.verify(company,image,key,abort.signal));assert.equal(u.calls.length,2);
});
function workspace({code=company,role='Operations',scan,register,readOnly,fetch=()=>{throw Error('unexpected network')}}={}){
 const key=JSON.stringify([code,false,0,'','All','',0]), data={company:code,operationsScanReady:scan,operationsRegistrationReady:register,destinationReadOnly:readOnly,rows:[],staff:[{id:12,name:'Test staff',username:'synthetic'}],categories:[]};
 let stateIndex=0;
 const {default:outer}=load('components/operations/LegacyPassportWorkspace.tsx',{
  react:{useState:v=>[stateIndex++===6?{key,data}:v,()=>{}],useRef:v=>({current:v}),useMemo:f=>f(),useEffect:()=>{}},'@/components/passports/PassportListView':{default:'list'},'@/lib/security/policy':policy,'@/lib/passport-reader/upload-client':{},
 },{fetch});
 const root=outer({company:code,profile:{id:2,role}});return root.type(root.props).props;
}
test('real component offers separate verified Operations actions and fails closed for unverified lists',()=>{
 for(const code of companies){
  for(const [scan,register] of [[false,false],[true,false],[false,true],[true,true],[undefined,'true']]){
   const props=workspace({code,scan,register});
   assert.equal(props.readOnly,scan!==true&&register!==true);
   assert.equal(props.registrationAvailable,register===true);
   assert.equal(typeof props.handleOpenEdit==='function',scan===true);
  }
  assert.equal(workspace({code,scan:true,register:true,readOnly:true}).readOnly,true);
  assert.equal(workspace({code,scan:true,register:true,role:'Admin'}).readOnly,true);
 }
 assert.equal(workspace({code:'alislah'}).registrationAvailable,true);
});
test('edit sends only the verified file ID and expected version; ordinary registration and retry use one atomic request',async()=>{
 const calls=[];let first=true;
 const props=workspace({scan:true,register:true,fetch:async(path,opts)=>{
  const body=JSON.parse(opts.body);calls.push({path,body});
  if(path.endsWith('/registration')&&first){first=false;throw Error('connection lost');}
  return Response.json({company,id:17,fileId:id});
 }});
 const adapter=props.workspace,signal=new AbortController().signal,expected='b'.repeat(32);
 await adapter.save('passport-scan',{id:17,expected,patch:{scan:id}},signal);
 assert.deepEqual(calls[0].body,{company,id:17,expected,input:{scan:id}});
 const record={name:'Synthetic',passport_no:'SYN0001',staff:'12',scan:id};
 await assert.rejects(adapter.save('passport-create',record,signal));
 await adapter.save('passport-create',record,signal);
 assert.equal(calls.length,3);assert.equal(calls[1].body.scanFile,id);assert.equal(calls[1].body.input.staffId,'12');assert.equal(calls[1].body.requestId,calls[2].body.requestId);assert.equal(calls[2].path,'/api/operations/registration');
 await assert.rejects(adapter.save('passport-create',{...record,scan:url},signal));assert.equal(calls.length,3);
 await assert.rejects(workspace({scan:true,register:false}).workspace.save('passport-create',record,signal));
});
function find(node,predicate){
 if(!node||typeof node!=='object')return null;
 if(Array.isArray(node)){for(const entry of node){const match=find(entry,predicate);if(match)return match;}return null;}
 return predicate(node)?node:find(node.props?.children,predicate);
}
function modal(props){
 const states=[],refs=[],cleanups=[];
 let i=0,j=0,effectIndex=0;
 const hooks={useState(initial){const index=i++;if(!(index in states))states[index]=typeof initial==='function'?initial():initial;return [states[index],value=>{states[index]=typeof value==='function'?value(states[index]):value;}];},useRef(initial){const index=j++;return refs[index]??(refs[index]={current:initial});},useMemo:f=>f(),useEffect(f){const index=effectIndex++;if(!(index in cleanups))cleanups[index]=f();}};
 const {default:component}=load('components/PassportFormModal.tsx',{
  react:hooks,'react-hot-toast':{default:{success:()=>{},error:()=>{}}},'@/lib/security/policy':policy,'@/lib/passport-reader/registration-model':model,
  './passports/passport-types':{passportRecord:v=>v,workCategory:v=>v},'@/lib/central-services/legacy-client':{allowLegacyCentralAction:async()=>true},
  '@/components/passport-reader/PassportReaderRegistration':{default:'reader'},
 });
 return {render(){i=0;j=0;effectIndex=0;return component(props);},unmount(){for(const fn of cleanups)fn?.();}};
}
test('the actual modal keeps Reader as default, offers native manual registration only to isolated Operations, and aborts pending saves on switch',async()=>{
 const base={isOpen:true,selectedCountry:'Saudi Arabia',currentUser:{id:12,role:'Operations'},categoriesList:[],staffList:[],onSuccess:()=>{},onClose:()=>{}};
 const workspace={company,operationsPassport:true,operationsScanReady:false};
 const form=modal({...base,workspace});
 const initial=find(form.render(),e=>e.type==='reader');assert.equal(typeof initial.props.onManualRegistration,'function');
 initial.props.onManualRegistration();
 const manual=form.render();assert.ok(find(manual,e=>e.type==='form'));assert.equal(find(manual,e=>e.type==='input'&&e.props.type==='file'),null);
 for(const props of [{company:'alislah',role:'Operations'},{company,role:'Admin'}]){
  const reader=find(modal({...base,currentUser:{id:12,role:props.role},workspace:{...workspace,company:props.company}}).render(),e=>e.type==='reader');
  assert.equal(reader.props.onManualRegistration,undefined);
 }
 const attempts=[],writes=[];let release,first=true;
 const w={...workspace,operationsScanReady:true,upload:async(file,kind,record,signal,reservation)=>{attempts.push({file,reservation});if(first){first=false;throw Error('temporary');}return id;},
  save:async(action,input,signal)=>{writes.push({action,input,signal});await new Promise(resolve=>{release=resolve;});}};
 const edit=modal({...base,workspace:w,editData:{id:17,name:'Synthetic',passport_no:'SYN0001',date:'2026-11-19',editVersion:'f'.repeat(32)}});
 const fileInput=()=>find(edit.render(),e=>e.type==='input'&&e.props.type==='file');
 const submit=()=>find(edit.render(),e=>e.type==='form').props.onSubmit({preventDefault(){}});
 fileInput().props.onChange({target:{files:[image]}});
 await submit();const pending=submit();
 while(!release)await new Promise(r=>setImmediate(r));
 assert.equal(attempts.length,2);assert.equal(attempts[0].reservation,attempts[1].reservation);
 assert.equal(writes[0].input.patch.scan,id);edit.unmount();assert.equal(writes[0].signal.aborted,true);release();await pending;
 const attemptsAfter=[];
 const newEdit=modal({...base,workspace:{...w,upload:async(f,k,r,s,reservation)=>{attemptsAfter.push(reservation);throw Error('temporary');}},editData:{id:18,name:'Synthetic',passport_no:'SYN0002',date:'2026-11-19',editVersion:'a'.repeat(32)}});
 for(const file of [image,new File(['different synthetic bytes'],'synthetic.png',{type:'image/png'})]){
  find(newEdit.render(),e=>e.type==='input'&&e.props.type==='file').props.onChange({target:{files:[file]}});
  await find(newEdit.render(),e=>e.type==='form').props.onSubmit({preventDefault(){}});
 }
 assert.notEqual(attemptsAfter[0],attempts[0].reservation);assert.notEqual(attemptsAfter[0],attemptsAfter[1]);
});

test('same-origin Operations scan viewer can display the canonical company-qualified uploaded image and PDF',()=>{
 const legacy=load('lib/documents/legacy-reference.ts',{});
 const {passportScanPreview}=load('lib/documents/scan-preview.ts',{'./legacy-reference':legacy,'../security/policy':policy,'../companies/catalog':{isCompanyId:c=>companies.includes(c)}});
 const oldSigned='https://api.probashlink.com/storage/v1/object/sign/tickets/fixture/test.pdf?token=fixture';
 assert.equal(passportScanPreview(oldSigned).url,'/api/legacy-documents?bucket=tickets&name=fixture%2Ftest.pdf');
 for(const [ext,kind] of [['pdf','pdf'],['png','image']]){
  const url='/api/passport-reader/document/'+id+'.'+ext+'?company=srp';
  assert.equal(passportScanPreview(url).kind,kind);assert.equal(passportScanPreview(url).url,url);
  for(const invalid of [url.replace('srp','absent'),url.replace(id,'broken'),url+'&path=other',url.replace('/api/','//external.test/api/')])assert.equal(passportScanPreview(invalid),null);
 }
});
