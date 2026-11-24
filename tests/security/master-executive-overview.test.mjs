import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {companies,isCompanyId} from '../../src/lib/companies/catalog.ts';
import * as overview from '../../src/lib/dashboard/overview.ts';

function load(path,modules={}) {
  const source=readFileSync(new URL(`../../src/${path}`,import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const compiled={exports:{}};
  vm.runInNewContext(outputText,{module:compiled,exports:compiled.exports,Headers,URLSearchParams,URL,Request,Response,AbortSignal,
    process:{env:{}},require:name=>{assert.ok(Object.hasOwn(modules,name),name);return modules[name];}});
  return compiled.exports;
}

const reportAmounts=load('lib/company-finance/report-amounts.ts',{'@/lib/dashboard/overview':overview});
const closingSummary=load('lib/company-finance/closing-summary.ts',{'@/lib/company-finance/report-amounts':reportAmounts});
const executive=load('lib/master-dashboard/executive.ts',{'@/lib/company-finance/closing-summary':closingSummary});
const operationalSummary=load('lib/master-dashboard/operational-summary.ts');
const day=load('lib/reports/daily-assignment.ts',{'@/lib/companies/catalog':{isCompanyId}});
const metrics={leads:0,newLeads:0,passports:0,staff:0,conversations:0,followupsToday:0,followupsOverdue:0};
const agencyRow={id:'alislah',status:'available',metrics,moneyReceipts:0,interviews:0};
const plain=value=>JSON.parse(JSON.stringify(value));

class AccessError extends Error {
  constructor(status,code){super(code);this.status=status;}
}
const access={AccessError,accessFailure:error=>Response.json({error:error.message},{status:error.status??503})};
const headers={'Cache-Control':'private, no-store'};

test('the overview distinguishes all five states and only reports empty after exact zero counts',()=>{
  const state=executive.reportAvailability;
  assert.equal(state(agencyRow,true),'loading');
  assert.equal(state(agencyRow,false),'empty');
  assert.equal(state({...agencyRow,interviews:undefined},false),'available');
  assert.equal(state({...agencyRow,interviews:1},false),'available');
  assert.equal(state({...agencyRow,status:'unavailable',reason:'access',metrics:null},false),'denied');
  assert.equal(state({...agencyRow,status:'unavailable',reason:'session',metrics:null},false),'denied');
  assert.equal(state({...agencyRow,status:'unavailable',reason:'configuration',metrics:null},false),'unavailable');
  assert.equal(state(undefined,false),'unavailable');
  assert.equal(state({...agencyRow,metrics:{...metrics,passports:-1}},false),'unavailable');
});

test('operational filters and 101-agency paging retain agency identity and distinguish unknown counts',()=>{
  const rows=Array.from({length:101},(_,index)=>({id:`agency-${index}`,metrics:{...metrics,followupsOverdue:index}}));
  const pages=Array.from({length:11},(_,index)=>executive.executivePage(rows,index));
  assert.equal(pages[0].pages,11);
  assert.equal(pages[10].items[0].id,'agency-100');
  assert.deepEqual(pages.flatMap(page=>Array.from(page.items)),rows);
  assert.equal(executive.executivePage(rows,500).current,10);
  assert.equal(executive.matchesExecutiveWork(agencyRow,'overdue',false),false);
  assert.equal(executive.matchesExecutiveWork({...agencyRow,metrics:{...metrics,followupsOverdue:1}},'overdue',false),true);
  assert.equal(executive.matchesExecutiveWork(undefined,'unknown',false),true);
  assert.equal(executive.matchesExecutiveWork(undefined,'today',true),true);
});

test('one report per isolated agency reuses its interviews and leaves failed AL ISLAH interviews unknown',async()=>{
  let interviewUnavailable = true;
  const visits=[];
  const read=load('lib/master-dashboard/load.ts',{
    './operational-summary':operationalSummary,
    'server-only':{},'@/lib/security/access':access,'@/lib/dashboard/overview':overview,
    '@/lib/companies/catalog':{companies},'./company-report':{masterOverviewSource:()=> 'destination'},
    '@/lib/security/preview-reader':{createMasterOverviewCountReader:async()=>async(table,params,headers,method)=>{
      visits.push(table);
      assert.equal(method,'HEAD');assert.equal(params.get('select'),'id');assert.equal(headers.get('prefer'),'count=exact');
      if(table==='interview_list' && interviewUnavailable)throw new AccessError(503,'SOURCE_UNAVAILABLE');
      return new Response(null,{headers:{'Content-Range':'*/0'}});
    }},
    '@/lib/companies/report-gateway':{readScopedPortalCompanyReport:async(_request,company)=>{
      visits.push(company);
      if(company==='mahmuda')throw new AccessError(403,'COMPANY_ACCESS_DENIED');
      return {report:{...metrics,company,interviews:company==='thawabet'?2:0,receiptsByStatus:[],leadsByStatus:[]},role:'owner'};
    }},
  });
  const request=new Request('https://fixture.invalid/api/admin/overview');
  const auth={request,actor:{}};
  const summary=await read.loadMasterSnapshot(request,auth,true);
  assert.deepEqual(plain(summary.companies.map(row=>row.id)),Object.keys(companies));
  assert.equal(summary.companies[0].status,'available');
  assert.equal(summary.companies[0].interviews,undefined);
  assert.equal(summary.companies[1].interviews,2);
  assert.equal(summary.companies[2].interviews,0);
  assert.equal(summary.companies[3].reason,'access');
  assert.equal(summary.companies[3].interviews,undefined);
  assert.deepEqual(visits.filter(table=>isCompanyId(table)).sort(),Object.keys(companies).filter(id=>id!=='alislah').sort());
  assert.equal(visits.filter(table=>table==='interview_list').length,1);
  visits.length=0;
  assert.equal((await read.loadMasterSnapshot(request,auth)).companies[1].interviews,undefined);
  assert.ok(!visits.includes('interview_list'));
  interviewUnavailable = false;
  const limited = await read.loadMasterSnapshot(request,auth,true);
  assert.equal(limited.companies[0].interviews,undefined);
  assert.equal(limited.companies[0].status,'available');
});

test('a large directory uses bounded concurrent reads and never retries into another agency',async()=>{
  const ids=Array.from({length:101},(_,index)=>`agency-${index}`);
  let running=0,peak=0;
  const visits=new Set();
  const {loadMasterSnapshot}=load('lib/master-dashboard/load.ts',{
    './operational-summary':operationalSummary,
    'server-only':{},'@/lib/security/access':access,'@/lib/dashboard/overview':overview,
    '@/lib/companies/catalog':{companies:Object.fromEntries(ids.map(id=>[id,{id}]))},
    './company-report':{masterOverviewSource:()=> 'destination'},'@/lib/security/preview-reader':{},
    '@/lib/companies/report-gateway':{readScopedPortalCompanyReport:async(_request,agency)=>{
      assert.ok(!visits.has(agency));visits.add(agency);
      peak=Math.max(peak,++running);
      await Promise.resolve();
      running--;
      if(agency==='agency-27')throw new AccessError(503,'SOURCE_UNAVAILABLE');
      return {report:{...metrics,company:agency,interviews:0,receiptsByStatus:[],leadsByStatus:[]},role:'owner'};
    }},
  });
  const request=new Request('https://fixture.invalid/api/admin/overview');
  const result=await loadMasterSnapshot(request,{request,actor:{}},true);
  assert.equal(peak,4);
  assert.equal(visits.size,101);
  assert.deepEqual(plain(result.companies.map(row=>row.id)),ids);
  assert.equal(result.companies[27].status,'unavailable');
  assert.equal(result.companies[28].interviews,0);
});

const financeInput={company:'srp',country:'Saudi Arabia',currency:'BDT',passports:[
  {id:5,name:'synthetic private field',amount:'9.08',paid:'3.01',due:'6.07'},
  {id:9,passport_no:'synthetic private field',amount:'0.20',paid:'0.19',due:'0.01'},
],transactions:[],commissions:[]};

test('Finance uses exact stored amounts and fails closed for wrong scopes or incomplete rows',()=>{
  assert.deepEqual(plain(executive.executiveFinance(financeInput,'srp','Saudi Arabia')),
    {company:'srp',country:'Saudi Arabia',currency:'BDT',currencyStatus:'verified',passports:2,amountMinor:'928',paidMinor:'320',dueMinor:'608'});
  assert.equal(executive.executiveFinance(financeInput,'ayman','Saudi Arabia'),null);
  assert.equal(executive.executiveFinance(financeInput,'srp','Malaysia'),null);
  assert.equal(executive.executiveFinance({...financeInput,passports:[...financeInput.passports,financeInput.passports[0]]},'srp','Saudi Arabia'),null);
  assert.equal(executive.executiveFinance({...financeInput,passports:[{id:5,amount:'0.15',paid:null,due:'0.15'}]},'srp','Saudi Arabia'),null);
  assert.equal(executive.executiveFinance({...financeInput,passports:undefined},'srp','Saudi Arabia'),null);
  assert.equal(executive.executiveFinance({...financeInput,passports:[]},'srp','Saudi Arabia').passports,0);
});

test('package balances require a consistent source denomination independently of country and record count',()=>{
  const read=(overrides)=>executive.executiveFinance({...financeInput,...overrides},'srp','Saudi Arabia');
  const first=financeInput.passports[0];
  for (const [input,status] of [
    [{currency:null},'unverified'],
    [{currency:'XXX'},'unverified'],
    [{currency:null,passports:[first,{...financeInput.passports[1],currency:'BDT'}]},'unverified'],
    [{passports:[{...first,currency:'SAR'}]},'mixed'],
    [{currency:null,passports:[{...first,currency:'BDT'},{...financeInput.passports[1],currency:'SAR'}]},'mixed'],
    [{currency:null,passports:[]},'unverified'],
  ]) {
    const result=read(input);
    assert.equal(result.currencyStatus,status);
    assert.equal(result.currency,null);
    assert.equal(result.amountMinor,null);
    assert.equal(result.paidMinor,null);
    assert.equal(result.dueMinor,null);
  }
  assert.equal(read({currency:'SAR'}).currency,'SAR');
  assert.equal(read({currency:undefined,passports:[{...first,currency_code:'KWD',amount:'9.008'}]}).amountMinor,'9008');
  assert.equal(read({currency:'JPY',passports:[{...first,amount:9,paid:5,due:4}]}).dueMinor,'4');
  assert.equal(read({currency:'JPY'}),null);
  assert.equal(read({currency:'SAR',passports:[]}).dueMinor,'0');
  assert.equal(reportAmounts.formatCurrencyMinor(9008n,'KWD','en'),'KWD 9.008');
  assert.equal(reportAmounts.formatCurrencyMinor(28n,'BDT','en'),'৳0.28 BDT');
});

test('Finance rejects JSON numbers where adjacent currency minor units become indistinguishable',()=>{
  const one = '8796093022208.001';
  const two = '8796093022208.002';
  const {currencyMinor} = reportAmounts;
  assert.equal(JSON.parse(one),JSON.parse(two));
  assert.equal(currencyMinor(JSON.parse(one),'KWD'),null);
  assert.equal(currencyMinor(-JSON.parse(two),'KWD'),null);
  assert.equal(currencyMinor(JSON.parse('8796093022207.999'),'KWD'),8796093022207999n);
  assert.equal(currencyMinor(one,'KWD'),8796093022208001n);
  assert.equal(currencyMinor(two,'KWD'),8796093022208002n);
  assert.equal(currencyMinor('-'+one,'KWD'),-8796093022208001n);
  const summarize = amount => executive.executiveFinance({
    ...financeInput,currency:'KWD',passports:[{id:1,amount,paid:0,due:amount}],
  },'srp','Saudi Arabia');
  assert.equal(summarize(JSON.parse(one)),null);
  assert.equal(summarize(one).dueMinor,'8796093022208001');
});

function financeRoute({deny=false,report=financeInput}={}){
  const calls=[];
  const route=load('app/api/master/company-finance/route.ts',{
    '@/lib/finance/country-scope':{isSupportedCountry:country=>country==='Saudi Arabia'},'@/lib/security/access':access,
    '@/lib/security/master-owner':{requireMasterOwner:async()=>({user:{id:'owner'},organizationId:'org'})},
    '@/lib/companies/access':{requireCompanyAccess:async company=>({company,user:{id:deny?'another-user':'owner'},profile:{identityScope:'management',organizationId:'org'}})},
    '@/lib/companies/master-workspace-rpc':{masterWorkspaceMode:()=>false},
    '@/lib/companies/business-data':{companyBusinessData:async actor=>({client:{rpc:async(name,args)=>{
      calls.push({company:actor.company,name,args});return {data:report,error:null};
    }}})},
    '@/lib/companies/catalog':{isCompanyId},'@/lib/companies/business-project':{centralBusinessOrigin:'https://central.invalid'},
    '@/lib/security/preview-write-policy':{previewRuntime:()=>false},
    '@/lib/company-finance/package-attestation':{applyPackageAttestation:value=>value},
    '@/lib/company-finance/exact-response':load('lib/company-finance/exact-response.ts'),
    '@/lib/security/http':{privateHeaders:headers},'@/lib/company-finance/closing-summary':closingSummary,
  });
  return {route,calls};
}

test('the Finance endpoint projects aggregates on an authorized GET and never forwards private rows',async()=>{
  const {route,calls}=financeRoute();
  const request=new Request('https://fixture.invalid/api/master/company-finance?company=srp&summary=executive');
  const response=await route.GET(request);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),headers['Cache-Control']);
  const body=await response.json();
  assert.equal(body.dueMinor,'608');
  assert.equal(typeof body.passports,'number');
  assert.ok(!JSON.stringify(body).includes('synthetic private field'));
  assert.equal(calls.length,1);assert.equal(calls[0].company,'srp');assert.equal(calls[0].name,'master_company_finance_read');
  assert.equal((await route.POST(new Request(request,{method:'POST'}))).status,400);
  assert.equal((await route.GET(new Request(request.url+'&company=ayman'))).status,400);
  assert.equal(calls.length,1);
  const denied=financeRoute({deny:true});
  assert.equal((await denied.route.GET(request)).status,403);assert.equal(denied.calls.length,0);
  const switched=financeRoute({report:{...financeInput,company:'ayman'}});
  assert.equal((await switched.route.GET(request)).status,503);assert.equal(switched.calls.length,1);
});

const date='2026-11-18';
const dailyData={complete:true,period:'day',window:{date,...day.dailyAssignmentBounds(date),asOf:'2026-11-19T00:00:00Z',timezone:'Asia/Dhaka'},companies:[{
  id:'srp',name:'Synthetic agency',coverageFrom:null,
  coverage:{leadAssignments:'complete',chatAssignments:'partial',replies:'unavailable',numbers:'unavailable',unanswered:'complete',notes:[]},
  staff:[{key:'fixture-1',name:'synthetic private field',active:true,totals:{leadAssignments:2,chatAssignments:3,uniqueNumbers:null,staffReplies:null,unansweredChats:1}}],
}]};

test('verified daily coverage produces separate assignment totals while partial coverage stays unknown',()=>{
  assert.deepEqual(plain(executive.executiveAssignments(dailyData)),{date,companies:[{id:'srp',leadAssignments:2,chatAssignments:null,unansweredChats:1}]});
  const [company]=dailyData.companies;
  const empty=executive.executiveAssignments({...dailyData,companies:[{...company,staff:[]}]}).companies[0];
  assert.equal(empty.leadAssignments,0);assert.equal(empty.chatAssignments,null);
});

test('daily staff projection uses the existing scoped RPC and rejects a different agency in its response',async()=>{
  const calls=[];
  let result=dailyData;
  const route=load('app/api/admin/reports/hourly-assignments/route.ts',{
    '@/lib/security/access':access,'@/lib/security/http':{privateHeaders:headers},
    '@/lib/reports/daily-assignment':day,'@/lib/master-dashboard/executive':executive,
    '@/lib/security/master-owner':{requireMasterOwner:async()=>({supabase:{rpc:(name,args)=>({abortSignal:async()=>{
      calls.push({name,args});return {data:result,error:null};
    }})}})},
  });
  const path=`https://fixture.invalid/api/admin/reports/hourly-assignments?date=${date}&company=srp`;
  const response=await route.GET(new Request(path+'&summary=executive'));
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),headers['Cache-Control']);
  assert.deepEqual(await response.json(),{date,companies:[{id:'srp',leadAssignments:2,chatAssignments:null,unansweredChats:1}]});
  assert.equal(calls[0].name,'app_master_daily_assignments');assert.equal(calls[0].args.p_company,'srp');assert.equal(calls[0].args.p_date,date);
  assert.deepEqual(await (await route.GET(new Request(path))).json(),dailyData);
  assert.equal((await route.GET(new Request(path+'&summary=executive&summary=executive'))).status,400);
  result={...dailyData,companies:[{...dailyData.companies[0],id:'mahmuda'}]};
  assert.equal((await route.GET(new Request(path+'&summary=executive'))).status,503);
});
