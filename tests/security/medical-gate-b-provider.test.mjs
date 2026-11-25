import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function loadMedical(path,imports){
  const output=ts.transpileModule(readFileSync(new URL('../../src/lib/'+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  const mod={};Function('exports','require',output)(mod,id=>id.startsWith('node:')?require(id):imports[id]);return mod;
}
const provider=loadMedical('paid-services/provider.ts',{'./model':{}});
const {verifyMedicalPayment,captureMedicalPayment}=loadMedical('medical/central-payment.ts',{'server-only':{},'../paid-services/provider':provider});
test('Medical provider verifies authenticated invoice hints and rejects missing BDT or changed server-side bindings',async()=>{
  const intent={id:'request-id',company:'alislah',centralOrder:'canonical-order',merchant:'medical-demo',amountMinor:12345};
  const merchant={company:intent.company,merchant:intent.merchant,origin:'https://synthetic.invalid',key:'synthetic-key',sector:'medical'};
  const webhook=(key='synthetic-key')=>new Request('http://localhost/test',{method:'POST',body:JSON.stringify({invoice_id:'invoice-1',status:'FORGED'}),headers:{'RT-UDDOKTAPAY-API-KEY':key}});
  const result={status:'COMPLETED',invoice_id:'invoice-1',amount:'123.45',fee:'0.01',charged_amount:'123.46',currency:'BDT',
    transaction_id:'settled-1',metadata:{request_id:intent.id,company:intent.company,sector:'medical',order_id:intent.centralOrder,merchant:intent.merchant}};
  const verify=(entry,req=webhook(),config=merchant)=>verifyMedicalPayment(req,intent,config,async(url,options)=>{
    assert.equal(url,'https://synthetic.invalid/api/verify-payment');assert.equal(options.redirect,'error');
    assert.deepEqual(JSON.parse(options.body),{invoice_id:'invoice-1'});return Response.json(entry);
  });
  let entries=0;
  const capture=(response)=>captureMedicalPayment(webhook(),intent,merchant,async()=>Response.json(response),{
    async query(sql,args){assert.match(sql,/medical_finance_source.capture/);
      assert.deepEqual(args,[intent.id,'medical-demo','invoice-1','settled-1','BDT',12345]);
      entries++;return {rows:[{receipt_id:'1905'}]};}
  });
  assert.equal(await capture(result),'1905');
  await assert.rejects(capture({...result,currency:'USD'}));assert.equal(entries,1);
  const verified=await verify(result);
  assert.equal(verified.amountMinor,12345);assert.equal(verified.transaction,'settled-1');
  await assert.rejects(verify(result,webhook('bad')),/WEBHOOK/);
  await assert.rejects(verify(result,webhook(),{...merchant,company:'srp'}),/MERCHANT/);
  for(const change of [{currency:undefined},{currency:'USD'},{amount:'123.44'},{amount:'123.450'},
    {charged_amount:'123.45'},{status:'PENDING'},{invoice_id:'other'},{metadata:{...result.metadata,order_id:'foreign'}},
    {metadata:{...result.metadata,merchant:'agency-merchant'}},{metadata:{...result.metadata,sector:'recruiting'}}]){
    await assert.rejects(verify({...result,...change}));
  }
});
