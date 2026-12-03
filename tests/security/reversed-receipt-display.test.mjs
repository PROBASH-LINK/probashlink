import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {createJiti} from 'jiti';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';

const jiti=createJiti(import.meta.url);
const workflow=await jiti.import('../../src/lib/finance/receipt-workflow.ts');
const model=await jiti.import('../../src/components/accounts/model.ts');

function load(path,deps,globals={}){
 const source=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const loaded={exports:{}};
 vm.runInNewContext(code,{module:loaded,exports:loaded.exports,require(name){assert.ok(Object.hasOwn(deps,name),name);return deps[name];},...globals},{filename:path});
 return loaded.exports;
}

const noWrite=()=>assert.fail('Display and export must not write or request financial data');
const {parseAccountReceipt}=load('src/components/accounts/receipt-data.ts',{
 '@/lib/documents/receipt-attachment':{receiptAttachmentUrl:(_company,value)=>{assert.equal(value,null);return null;}},
 '@/lib/supabase':{supabase:{from:noWrite}},
 '@/lib/companies/mahmuda-operations':{createMahmudaOperations:noWrite},
 '@/lib/companies/ayman-operations':{createAymanOperations:noWrite},
 './navigation':{accountsCanReadReceipts:noWrite},
});
const original={id:41,voucher_no:'MR-SYNTHETIC-41',passport_id:51,passport_name:'Synthetic Person',passport_no:'SYNTHETIC',
 date:'2026-01-01',amount:100000,gross_amount:100000,charge_amount:0,method:'Cash',status:'Reversed',attachment_url:null,admin:'Synthetic Reviewer'};
const reversed=parseAccountReceipt('alislah',original);

test('reversed receipts remain in passport history without matching Approved or other passports',()=>{
 assert.equal(workflow.receiptStatus('Reversed'),'Reversed');
 assert.equal(workflow.matchesReceipt(original,51,'all'),true);
 assert.equal(workflow.matchesReceipt(original,51,'Reversed'),true);
 assert.equal(workflow.matchesReceipt(original,51,'Approved'),false);
 assert.equal(workflow.matchesReceipt(original,52,'Reversed'),false);
 for(const status of ['Pending','Approved','Rejected'])assert.equal(workflow.receiptStatus(status),status);
 for(const status of [null,undefined,''])assert.equal(workflow.receiptStatus(status),'legacy');
 assert.equal(workflow.receiptStatus('UNVERIFIED'),'unknown');
});

test('accounts retain the original amount and history while excluding reversal from approved totals',()=>{
 const approved=parseAccountReceipt('alislah',{...original,id:42,voucher_no:'MR-SYNTHETIC-42',status:'Approved'});
 const rows=[reversed,approved];
 assert.equal(reversed.status,'reversed');
 assert.equal(reversed.amount,100000);
 assert.deepEqual(model.receiptView(rows,'all','record').map(row=>row.id),['41','42']);
 assert.deepEqual(model.receiptView(rows,'reversed','record').map(row=>row.id),['41']);
 assert.deepEqual(model.receiptPageSummary(rows),{pending:0,approved:1,rejected:0,approvedAmount:100000});
 const event=model.receiptTimeline(reversed).find(event=>event.id==='status');
 assert.equal(event.label.en,'Reversed');
 assert.match(event.note.en,/original record is retained for history/);
 assert.equal(event.complete,false);
 assert.equal(event.date,null,'Do not invent an approval or reversal timestamp');
 assert.equal(original.status,'Reversed');
 for(const [value,status] of [['Pending','pending'],['Approved','approved'],['Rejected','rejected'],[null,'unknown'],['UNVERIFIED','unknown']]){
  assert.equal(parseAccountReceipt('alislah',{...original,status:value}).status,status);
 }
});

function accountsMarkup(language){
 const icon=()=>React.createElement('svg',{'aria-hidden':true});
 const {AccountsContent}=load('src/components/accounts/AccountsDashboard.tsx',{
  react:React,'react/jsx-runtime':jsxRuntime,
  'next/link':{default:({children,href})=>React.createElement('a',{href},children)},
  'lucide-react':new Proxy({},{get:()=>icon}),
  '@/lib/companies/catalog':{companyLabels:{alislah:'Synthetic agency'}},
  '@/context/CountryContext':{useCountry:()=>({selectedCountry:'Synthetic country'})},
  './AccountsPreferences':{useAccountsLanguage:()=>({language})},
  './navigation':{accountsNavigation:()=>[]},'./model':model,
  './accounts.module.css':{default:new Proxy({},{get:(_target,key)=>key})},
 });
 return renderToStaticMarkup(React.createElement(AccountsContent,{company:'alislah',rows:[reversed],total:1,loading:false,error:null,
  onRefresh:noWrite,page:0,pageSize:20,onPage:noWrite,query:'',onQuery:noWrite,canReadReceipts:true}));
}

test('actual accounts list, filter and detail clearly identify the retained reversed record in both languages',()=>{
 const en=accountsMarkup('en'),bn=accountsMarkup('bn');
 assert.match(en,/MR-SYNTHETIC-41/);
 assert.match(en,/Reversed<span>1<\/span>/);
 assert.match(en,/Reversed receipt/);
 assert.match(en,/not valid proof of payment/);
 assert.match(en,/data-tone="reversed"/);
 assert.doesNotMatch(en,/This receipt is approved in the current record/);
 assert.match(bn,/হিসাব প্রত্যাহৃত রসিদ/);
 assert.match(bn,/এটি বৈধ টাকা গ্রহণের প্রমাণ নয়/);
});

test('reversed history exposes no approval or rejection action and retains the existing Admin-only Pending gate',()=>{
 const icon=()=>null;
 const ReceiptApprovalActions=load('src/components/finance-center/ReceiptApprovalActions.tsx',{
  'react/jsx-runtime':jsxRuntime,'lucide-react':{CheckCircle:icon,XCircle:icon},
 }).default;
 const props={voucherNo:original.voucher_no,onApprove:noWrite,onReject:noWrite};
 for(const role of ['Admin','HR','Staff']){
  assert.equal(ReceiptApprovalActions({...props,role,status:'Reversed'}),null);
 }
 assert.equal(ReceiptApprovalActions({...props,role:'HR',status:'Pending'}),null);
 const pending=renderToStaticMarkup(ReceiptApprovalActions({...props,role:'Admin',status:'Pending'}));
 assert.match(pending,/Approve payment MR-SYNTHETIC-41/);
 assert.match(pending,/Reject payment MR-SYNTHETIC-41/);
});

function elements(node){
 if(Array.isArray(node))return node.flatMap(elements);
 if(!React.isValidElement(node))return [];
 return [node,...elements(node.props.children)];
}

function printHarness(status='Reversed',brand){
 const ref={current:null},captured=[],downloads=[];
 let prints=0,clicks=0;
 const PrintReceipt=load('src/app/management/dashboard/money-receipt/PrintReceipt.tsx',{
  react:{useRef:()=>ref},'react/jsx-runtime':jsxRuntime,
  'next/image':{default:({src,alt,width,height})=>React.createElement('img',{src,alt,width,height})},
  '@/lib/companies/catalog':{companyDetails:{mahmuda:{logo:'/synthetic-mahmuda.png'},ayman:{logo:'/synthetic-ayman.png'}}},
  'html-to-image':{toPng:async(node,options)=>{captured.push({node,options,markup:renderToStaticMarkup(node)});return 'data:image/png;base64,c3ludGhldGlj';}},
  'react-hot-toast':{default:{loading:()=>1,success(){},error:noWrite}},
 },{fetch:noWrite,window:{print(){prints++;}},document:{createElement:tag=>{assert.equal(tag,'a');return {click(){clicks++;}};},
  body:{appendChild:link=>downloads.push(link),removeChild:link=>assert.equal(link,downloads.at(-1))}}}).default;
 const tree=PrintReceipt({printReceipt:{...original,status},brand,onClose(){}});
 const nodes=elements(tree),paper=nodes.find(node=>node.props.ref===ref);
 assert.ok(paper,'The exported paper must be the component capture target');
 ref.current=paper;
 return {tree,paper,nodes,captured,downloads,prints:()=>prints,clicks:()=>clicks};
}

test('reversed print paper retains the record with an unavoidable warning and without payment authorization',()=>{
 const brands=[undefined,{name:'Synthetic agency',license:'SYNTHETIC',address:'Synthetic address',phone:'',logo:'/synthetic-logo.png'}];
 for(const brand of brands){
  const result=printHarness('Reversed',brand),markup=renderToStaticMarkup(result.paper);
  const warning=elements(result.paper).find(node=>node.props.role==='note');
  assert.ok(warning);
  assert.doesNotMatch(warning.props.className,/print:hidden|\bhidden\b/);
  assert.match(markup,/REVERSED — NOT A VALID PAYMENT RECEIPT/);
  assert.match(markup,/Historical record only/);
  assert.match(markup,/MR-SYNTHETIC-41/);
  assert.match(markup,/100,000/);
  assert.match(markup,/Original net amount — reversed/);
  assert.doesNotMatch(markup,/Received with thanks from|Authorized Signature|alt="Signature"|Received By/);
 }
});

test('actual PNG and native print actions export the historical warning, preserving the original record',async()=>{
 const result=printHarness();
 const buttons=result.nodes.filter(node=>node.type==='button');
 const download=buttons.find(button=>renderToStaticMarkup(button).includes('Download Reversed Copy'));
 const print=buttons.find(button=>renderToStaticMarkup(button).includes('Print Reversed Copy'));
 assert.ok(download);assert.ok(print);
 await download.props.onClick();
 assert.equal(result.captured.length,1);
 assert.equal(result.captured[0].node,result.paper);
 assert.match(result.captured[0].markup,/REVERSED — NOT A VALID PAYMENT RECEIPT/);
 assert.doesNotMatch(result.captured[0].markup,/Authorized Signature/);
 assert.equal(result.captured[0].options.pixelRatio,3);
 assert.equal(result.downloads[0].download,'Reversed_Receipt_MR-SYNTHETIC-41.png');
 assert.equal(result.clicks(),1);
 print.props.onClick();
 assert.equal(result.prints(),1);
 assert.equal(original.amount,100000);
 assert.equal(original.status,'Reversed');
});

test('existing receipt statuses keep their original display and PNG behavior',async()=>{
 for(const status of ['Approved','Pending','Rejected',null]){
  const result=printHarness(status),markup=renderToStaticMarkup(result.paper);
  assert.match(markup,/Received with thanks from/);
  assert.match(markup,/Authorized Signature/);
  assert.match(markup,/Money Receipt/);
  assert.doesNotMatch(markup,/NOT A VALID PAYMENT RECEIPT|Historical record only/);
  const download=result.nodes.find(node=>node.type==='button'&&renderToStaticMarkup(node).includes('Download PNG'));
  assert.ok(download);
  await download.props.onClick();
  assert.equal(result.downloads[0].download,'Money_Receipt_MR-SYNTHETIC-41.png');
 }
});
