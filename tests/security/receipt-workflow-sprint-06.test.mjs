import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {createJiti} from 'jiti';
import ts from 'typescript';

const jiti = createJiti(import.meta.url);
const workflow = await jiti.import('../../src/lib/finance/receipt-workflow.ts');
const {definitiveReceiptFailure,matchesReceipt,matchesReceiptPassport,matchesSavedLegacyReceipt,receiptAmounts,
  receiptCreationAcknowledged,receiptSearchFilter,receiptSearchTerm,receiptStatus,recordedPassportDue}=workflow;

function load(path, deps, globals={}) {
  const source=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const loaded={exports:{}};
  vm.runInNewContext(code,{module:loaded,exports:loaded.exports,require(name){assert.ok(Object.hasOwn(deps,name),name);return deps[name];},
    Error,Request,Response,Headers,URLSearchParams,AbortSignal,...globals},{filename:path});
  return loaded.exports;
}

test('receipt history uses the passport ID, and missing status remains historical',()=>{
  assert.equal(receiptStatus(null),'legacy');
  assert.equal(receiptStatus('Unmapped'),'unknown');
  assert.equal(matchesReceipt({passport_id:'11',status:'Pending'},11,'Pending'),true);
  assert.equal(matchesReceipt({passport_id:'12',status:'Pending'},11,'Pending'),false);
  assert.equal(matchesReceipt({passport_id:'11',status:null},11,'Approved'),false);
  assert.equal(matchesReceiptPassport({id:11,country:'Fixture Country A'},11,'Fixture Country B'),false);
});

test('receipt searches quote literal terms and keep fixed fields',()=>{
  const input='  Ref, ("A") 30%_  ';
  const term=receiptSearchTerm(input);
  const filter=receiptSearchFilter(term);
  assert.equal(term,'Ref, ("A") 30%_');
  const fields=['voucher_no','passport_name','passport_no','transaction_id'];
  const pattern=JSON.stringify('%Ref, ("A") 30\\%\\_%');
  assert.equal(filter,fields.map(field=>`${field}.ilike.${pattern}`).join(','));
  assert.equal(receiptSearchTerm('x'.repeat(100)).length,80);
});

test('receipt amounts use exact minor units and due comes from the recorded value',()=>{
  assert.deepEqual(receiptAmounts('0.30','0.10'),{gross:0.3,charge:0.1,net:0.2});
  for(const [gross,charge] of [['1.001','0'],['1','-1'],['1','1'],['not an amount','0']]){
    assert.equal(receiptAmounts(gross,charge),null);
  }
  assert.equal(recordedPassportDue('0.00'),0);
  assert.equal(recordedPassportDue('41.20'),41.2);
  for(const value of [null,undefined,'',' ',false,'NaN',-5])assert.equal(recordedPassportDue(value),null);
});

test('legacy recovery accepts only the original matching voucher and never assumes an unrelated row was saved',()=>{
  const draft={voucher_no:'MR-FIXTURE',passport_id:11,country:'Fixture Country',date:'2026-01-01',method:'Bank',
    purpose:'Visa Payment',amount:42,gross_amount:43,charge_amount:1,transaction_id:'FIXTURE-REF',note:'',attachment_url:null};
  assert.equal(matchesSavedLegacyReceipt({...draft,passport_id:'11',amount:'42.00',status:'Approved'},draft),true);
  for(const change of [{passport_id:12},{amount:44},{attachment_url:'fixture-slip'},{transaction_id:'OTHER'},{note:'Changed'},{country:'Other'}]){
    assert.equal(matchesSavedLegacyReceipt({...draft,...change},draft),false);
  }
});

test('agency acknowledgement and deterministic errors keep unknown outcomes distinct',()=>{
  assert.equal(receiptCreationAcknowledged({company:'srp',passport_id:'11',status:'Pending'},'srp',11),true);
  assert.equal(receiptCreationAcknowledged({company:'srp',id:5},'srp',11),true);
  assert.equal(receiptCreationAcknowledged({company:'mahmuda',status:'Pending'},'srp',11),false);
  assert.equal(receiptCreationAcknowledged({company:'srp',passport_id:12,status:'Pending'},'srp',11),false);
  assert.equal(receiptCreationAcknowledged({company:'srp'},'srp',11),false);
  assert.equal(definitiveReceiptFailure(Error('declined',{cause:{status:409,code:'OVERPAYMENT'}})),true);
  assert.equal(definitiveReceiptFailure(Error('timeout')),false);
  assert.equal(definitiveReceiptFailure(Error('conflict',{cause:{status:409,code:'IDEMPOTENCY_CONFLICT'}})),false);
});

test('all four agency adapters replay the same submitted request key and body after a lost response',async t=>{
  const adapters={thawabet:'ThawabetReceipts',srp:'SrpOperations',mahmuda:'MahmudaOperations',ayman:'AymanOperations'};
  for(const [company,name] of Object.entries(adapters))await t.test(company,async()=>{
    const seen=[];
    const file=company==='thawabet'?'thawabet-receipts':company+'-operations';
    const input={id:11,gross:42,charge:0,purpose:'Visa Payment'};
    const key='00000000-0000-4000-8000-000000000041';
    const adapter=load('src/lib/companies/'+file+'.ts',{'./document-ticket':{companyDocumentUploader:()=>null}},{
      crypto:{randomUUID:()=>assert.fail('Retry must use the supplied key')},window:{dispatchEvent(){}},Event,
      fetch:async(path,request)=>{
        seen.push({path,key:request.headers['Idempotency-Key'],body:request.body});
        if(seen.length===1)throw Error('synthetic timeout');
        return Response.json({company,id:22,passport_id:11,status:'Pending'});
      },
    })['create'+name]({name:'Fixture',role:'HR'});
    await assert.rejects(adapter.submitReceipt(input,key),/timeout/);
    const result=await adapter.submitReceipt(input,key);
    assert.equal(receiptCreationAcknowledged(result,company,11),true);
    assert.deepEqual(seen[0],seen[1]);
    assert.equal(seen[1].key,key);
    assert.match(seen[1].path,new RegExp('/'+company+'/'));
  });
});

class AccessError extends Error {constructor(status,code){super(code);this.status=status;}}
const context={params:Promise.resolve({id:'19'})};
const request=new Request('https://app.example.invalid/api/finance/receipts/19/reject',{method:'POST'});

test('AL ISLAH receipt decision requires exact record and verified Admin',async()=>{
  let role='HR',guarded=[];
  const {requireReceiptAdmin}=load('src/lib/finance/receipt-admin.ts',{'server-only':{},'@/lib/security/access':{
    AccessError,requireRecord:async(...args)=>{
      guarded=args;
      const from=table=>{
        const query={select:()=>query,eq:()=>query,single:async()=>({data:table==='app_memberships'
          ?{portal:'management',legacy_table:'staff_list',legacy_id:7}:{role,name:'Fixture Admin'}})};
        return query;
      };
      return {user:{id:'fixture-user'},organizationId:'fixture-org',supabase:{from}};
    },
  }});
  await assert.rejects(requireReceiptAdmin('19',request),/ADMIN_REQUIRED/);
  assert.deepEqual(guarded,['finance.approve','money_receipts','19',request]);
  role='Admin';
  assert.equal((await requireReceiptAdmin('19',request)).staff.role,'Admin');
  await assert.rejects(requireReceiptAdmin('legacy',request),/INVALID_RECEIPT/);
});

test('rejection only transitions Pending once and never posts to the ledger',async()=>{
  let status='Pending',writes=0,logs=0,denied=false,preview=false;
  const {POST}=load('src/app/api/finance/receipts/[id]/reject/route.ts',{
    '@/lib/security/access':{AccessError,accessFailure:error=>Response.json({error:error.message},{status:error.status})},
    '@/lib/security/auth-config':{authConfiguration:async()=>({preview:false})},
    '@/lib/security/http':{privateHeaders:{'Cache-Control':'private, no-store'}},
    '@/lib/security/preview-write-policy':{previewRuntime:()=>preview},
    '@/lib/finance/receipt-admin':{requireReceiptAdmin:async()=>{
      if(denied)throw new AccessError(403,'RESOURCE_ACCESS_DENIED');
      return {staff:{name:'Fixture Admin'},supabase:{from(table){
        if(table==='activity_logs')return {insert:async entry=>{assert.equal(entry.username,'Fixture Admin');logs++;return {error:null};}};
        assert.equal(table,'money_receipts');
        const filters=[];
        const query={
          update(value){assert.equal(JSON.stringify(value),'{"status":"Rejected"}');return query;},
          eq(column,value){filters.push([column,value]);return query;},select(){return query;},
          async maybeSingle(){
            assert.deepEqual(filters,[['id','19'],['status','Pending']]);
            if(status!=='Pending')return {data:null,error:null};
            status='Rejected';writes++;
            return {data:{id:19,status,voucher_no:'MR-FIXTURE'},error:null};
          },
        };
        return query;
      }}};
    }},
  },{process:{env:{}}});
  denied=true;
  assert.equal((await POST(request,context)).status,403);
  denied=false;preview=true;
  assert.equal((await POST(request,context)).status,403);
  preview=false;
  assert.equal((await POST(request,context)).status,200);
  assert.equal((await POST(request,context)).status,409);
  assert.equal(status,'Rejected');assert.equal(writes,1);assert.equal(logs,1);
});
