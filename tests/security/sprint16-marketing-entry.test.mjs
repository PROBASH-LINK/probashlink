import assert from 'node:assert/strict';
import test from 'node:test';
import {dashboardEntryFixture} from '../fixtures/dashboard-entry.mjs';

const admission='marketing.dashboard.view';
const grant=(agency,permissions=[admission],role='marketing_staff')=>({role,agencyId:agency,permissions});
function fixture(grants){
  const f=dashboardEntryFixture('marketing');
  f.state.authority.roles=[...new Set(grants.map(g=>g.role))];
  f.state.authority.grants=grants;
  return {...f,enter:query=>f.page({searchParams:Promise.resolve(query)})};
}

test('verified marketing identity resumes the same dashboard on browser and app without a legacy profile',async()=>{
  const {session,persistence,enter}=fixture([grant('north'),grant('south',[admission,'lead.view'])]);
  const response=await session.GET(), body=await response.json();
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(body.marketingDashboard,true);assert.equal(body.chooseAccess,false);
  assert.equal(persistence.verifiedDashboardPath(body),'/marketing-dashboard');
  assert.equal(persistence.verifiedAppDashboardPath(body,{}),'/marketing-dashboard');
  assert.equal(await persistence.resumeVerifiedSession(new AbortController().signal,async url=>{
    assert.equal(url,'/api/auth/session');return Response.json(body);
  },true),'/marketing-dashboard');
  assert.equal((await enter({agency:'south',section:'leads'})).selectedAgency,'south');
  assert.equal((await enter({})).selectedAgency,undefined);
});

test('admission, reads and writes require the same active marketing grant on every request',async()=>{
  const rows=[grant('a',[admission,'lead.view']),grant('b',[admission,'inquiry.view','finance.payment.approve']),
    grant('c',['lead.edit']),grant('d',['lead.view'],'team_leader')];
  const {guard,enter,state}=fixture(rows);
  assert.deepEqual(Array.from((await guard.requireMarketingAccess()).choices,g=>g.agencyId),['a','b']);
  assert.equal((await guard.requireMarketingAuthority('a','lead.view')).authority.role,'marketing_staff');
  for(const [agency,key] of [['a','lead.edit'],['b','lead.view'],['b','finance.payment.approve'],['c','lead.edit'],['d','lead.view']])
    await assert.rejects(guard.requireMarketingAuthority(agency,key),{status:403});
  for(const query of [{role:'master_admin'},{user:'other'},{agency:['a','b']},{agency:'d'},{section:'finance'},{agency:' '}])
    await assert.rejects(enter(query),/NOT_FOUND/);
  state.authority.grants.shift();
  await assert.rejects(guard.requireMarketingAuthority('a'),{status:403});
  state.authority.grants.push(grant('b'));
  await assert.rejects(guard.requireMarketingAccess(),{status:503});
  state.user=null;await assert.rejects(enter({}),/login/);
});

test('other dashboard identities cannot enter marketing without an independent marketing grant',async()=>{
  for(const role of ['master_admin','central_admin','agency_admin','finance_staff','operations_staff','team_leader']){
    const {guard,state}=fixture(role==='master_admin'?[]:[grant('agency',[admission],role)]);
    state.authority.master=role==='master_admin';
    await assert.rejects(guard.requireMarketingAccess(),{status:403});
  }
  const mixed=fixture([grant('a'),grant('b',['staff.task.view'],'operations_staff')]);
  assert.equal(mixed.persistence.verifiedDashboardPath(await(await mixed.session.GET()).json()),'/management/agencies/access-control');
  const staff=fixture([grant('a',['lead.view']),grant('b',[],'finance_staff')]);
  assert.equal(staff.persistence.verifiedDashboardPath(await(await staff.session.GET()).json()),'/staff-dashboard');
  await assert.rejects(staff.enter({}),/NOT_FOUND/);
});
