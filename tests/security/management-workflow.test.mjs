import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
function moduleAt(path,deps){
 const compiled=ts.transpileModule(readFileSync(new URL('../../'+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 vm.runInNewContext(compiled,{exports:mod.exports,module:mod,require(name){assert.ok(name in deps,`Unexpected import ${name}`);return deps[name];},AbortController,console},{filename:path});
 return mod.exports;
}
test('workflow UI DTO preserves identity, finance and tenant fields without mutating source', () => {
const base=moduleAt('src/components/passports/passport-types.ts',{});
const models=moduleAt('src/app/management/dashboard/passports/workflow/workflow-types.ts',{'@/components/passports/passport-types':base});
const source={id:'42',name:'Fixture Candidate',passport_no:'FIXTURE42',staff:null,amount:'500',paid:'125',due:'375',takamol_fee:12,manpower_fee:null,documents:[{id:'doc1',purpose:'visa',url:'/api/docs/fixture',mime:'application/pdf'},{id:'bad',url:'/missing-metadata'}],company_id:'fixture-company',operations_version:8};
const original=JSON.stringify(source);
const row=models.workflowPassport(source);
assert.equal(JSON.stringify(source),original,'DTO normalization must not mutate input');
assert.equal(row.id,42);assert.equal(row.amount,500);assert.equal(row.country,'');assert.equal(row.takamol_fee,'12');assert.equal(row.manpower_fee,'');assert.equal(row.documents.length,1);assert.equal(row.company_id,'fixture-company');assert.equal(row.operations_version,8);
for(const id of [0,-1,'invalid',1.5])assert.throws(()=>models.workflowPassport({...source,id}));
});

test('workflow mutation handlers keep central authorization and tenant binding', async () => {
  const row = {id:42,name:'Fixture Candidate',passport_no:'FIXTURE42',flight_date:'',medical_date:'',visa_issued_date:'',takamol_fee:'',manpower_fee:'',takamol_type:'Normal',processing_office:'',takamol_status:'',documents:[]};
const dto=moduleAt('src/app/management/dashboard/passports/workflow/workflow-types.ts',{'@/components/passports/passport-types':moduleAt('src/components/passports/passport-types.ts',{})});
row[dto.workflowSource]={...row,medical_status:null,operations_version:8};
let permit=false,writes=0,notifications=0,guardCalls=[],successes=0,closures=0;
const chain={update(){writes++;return chain;},eq(){return chain;},select(){return chain;},single:async()=>({data:{id:42},error:null})};
const toast={error(){},success(){}};
const {useWorkflowLogic}=moduleAt('src/app/management/dashboard/passports/workflow/useWorkflowLogic.ts',{
 '@\/lib/central-services/legacy-client':{allowLegacyCentralAction:async(company,feature)=>{guardCalls.push([company,feature]);return permit;}},
 '@/lib/central-services/legacy-control':{protectedWorkflowFields:new Set(['medical_status','visa_status','takamol_status'])},
 react:{useState(initial){let value=typeof initial==='function'?initial():initial;return[value,next=>{value=typeof next==='function'?next(value):next;}];},useRef:initial=>({current:initial}),useEffect(){}},
 '@/lib/supabase':{supabase:{from(){return chain;}}},
 'react-hot-toast':{__esModule:true,default:toast},
 './workflow-types':dto,
 './workflowUtils':{getStaffPhone:async()=>'',uploadPdfToTickets:async()=>'',sendWaDocument:async()=>{notifications++;},sendWaImage:async()=>{notifications++;},sendWaText:async()=>{notifications++;}},
 'html-to-image':{toPng:async()=>''},
});
const props={isOpen:true,passport:row,editingField:'medical_status',currentStatus:'Pending',selectedCountry:'Saudi Arabia',onSuccess:()=>{successes++;},onClose:()=>{closures++;}};
const denied=useWorkflowLogic(props);
for(const [name,handler] of Object.entries(denied.handlers))if(name!=='handleDelivered')await handler('FIT');
assert.equal(writes,0);assert.equal(notifications,0);assert.equal(successes,0);assert.equal(closures,0);assert.equal(guardCalls.length,10);assert.ok(guardCalls.every(([company,feature])=>company==='alislah'&&feature==='workflow'));
permit=true;await denied.handlers.updateDB('FIT');assert.equal(writes,1);assert.equal(successes,1);assert.equal(closures,1);
let tenantWrites=0;permit=false;guardCalls=[];
const tenant=useWorkflowLogic({...props,workspace:{company:'thawabet',upload:async()=>'',workflow:async(source)=>{assert.equal(source.medical_status,null);assert.equal(source.operations_version,8);tenantWrites++;return {};}}});
await tenant.handlers.updateDB('FIT');assert.equal(tenantWrites,0);assert.equal(guardCalls[0][0],'thawabet');
permit=true;await tenant.handlers.updateDB('FIT');assert.equal(tenantWrites,1);
});
