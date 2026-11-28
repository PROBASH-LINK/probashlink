import test from 'node:test';
import assert from 'node:assert/strict';
import {createJiti} from 'jiti';
const jiti=createJiti(import.meta.url,{alias:{'@':new URL('../../src',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')}});
const {isMasterSnapshot,scopeRows,controlLinks,inboxHref,buildActions}=await jiti.import('../../src/lib/master-dashboard/control-center.ts');
const {combinedMetrics}=await jiti.import('../../src/lib/master-dashboard/model.ts');
const metrics={leads:12,newLeads:3,passports:8,staff:2,conversations:5,followupsToday:1,followupsOverdue:2};
const snapshot={checkedAt:'2026-11-24T01:00:00Z',companies:['alislah','thawabet','srp','mahmuda','ayman'].map(id=>({id,checkedAt:'2026-11-24T01:00:00Z',status:'available',metrics:{...metrics}}))};
test('Master totals remain company-scoped and do not turn unavailable records into zero',()=>{
 assert.equal(isMasterSnapshot(snapshot),true);
 assert.equal(combinedMetrics(scopeRows(snapshot,'alislah')).leads,12);
 assert.equal(combinedMetrics(scopeRows(snapshot,'all')).leads,60);
 const partial=structuredClone(snapshot);partial.companies[2]={...partial.companies[2],status:'unavailable',metrics:null};
 assert.equal(isMasterSnapshot(partial),true);assert.equal(combinedMetrics(scopeRows(partial,'all')),null);
 assert.equal(combinedMetrics(scopeRows(partial,'srp')),null);
});
test('Malformed, duplicate, negative and overflowed KPI data cannot become valid totals',()=>{
 for(const change of [s=>s.companies.pop(),s=>s.companies[1].id='alislah',s=>s.companies[0].metrics.leads=-1,s=>s.checkedAt='invalid']){const bad=structuredClone(snapshot);change(bad);assert.equal(isMasterSnapshot(bad),false);}
 const large=structuredClone(snapshot);large.companies.forEach(c=>c.metrics.leads=Number.MAX_SAFE_INTEGER);assert.equal(combinedMetrics(large.companies),null);
});
test('Master payment review and assignment activity use existing scope-bound destinations',()=>{
 for(const c of snapshot.companies){const links=controlLinks(c.id);assert.equal(links.find(l=>l.id==='hourly-assignments').href,'/admin/reports/hourly?company='+c.id);assert.ok(links.some(l=>l.id==='receipts'));assert.ok(links.some(l=>l.id==='staff'&&l.href==='/admin/staff?company='+c.id));}
});
test('Central Meta review is not presented as a company-scoped destination',()=>{
 for(const company of snapshot.companies){
  assert.equal(controlLinks(company.id).some(link=>link.href==='/admin/meta-triage'),false,company.id);
 }
});
test('Follow-up actions use each company’s dedicated authorized route',()=>{
 assert.equal(inboxHref('alislah','followups'),'/admin/companies/alislah/crm?view=followups');
 for(const company of ['thawabet','srp','mahmuda','ayman']){
  const followups=`/admin/companies/${company}/followups`;
  assert.equal(inboxHref(company,'followups'),followups);
  assert.equal(inboxHref(company),`/admin/companies/${company}/crm`);
  for(const action of buildActions(snapshot,company).filter(action=>action.kind!=='new'))assert.equal(action.href,followups);
 }
});
