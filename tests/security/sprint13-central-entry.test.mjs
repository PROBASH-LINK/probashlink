import assert from 'node:assert/strict';
import test from 'node:test';
import { dashboardEntryFixture } from '../fixtures/dashboard-entry.mjs';

const fixture = () => dashboardEntryFixture('central');
const grant=(agencyId,permissions=[],role='central_admin')=>({role,agencyId,permissions});

test('verified Central login, including mobile and restored sessions, works with zero, one, two or three assignments',async()=>{
  const {state,guard,session,persistence}=fixture();
  for(let length=0;length<=3;length++){
    state.authority.grants=Array.from({length},(_,i)=>grant('agency-'+i,['agency.view']));
    assert.equal((await guard.requireCentralContext()).assignments.length,length);
    const response=await session.GET();assert.equal(response.status,200);
    const body=await response.json();assert.equal(persistence.verifiedDashboardPath(body),'/central');
    assert.equal(persistence.verifiedAppDashboardPath(body,{}),'/central');
    const destination=await persistence.resumeVerifiedSession(new AbortController().signal,async url=>{
      assert.equal(url,'/api/auth/session');return Response.json(body);
    },true);
    assert.equal(destination,'/central');
  }
});

test('ambiguous or oversized grants fail closed and a genuine second role requires selection during login',async()=>{
  const {state,guard,session,persistence}=fixture();
  for(const grants of [[grant('a'),grant('a')],['a','b','c','d'].map(id=>grant(id))]){
    state.authority.grants=grants;await assert.rejects(guard.requireCentralContext(),{status:503});
  }
  state.authority.grants=[];state.authority.roles=['central_admin','central_admin'];
  await assert.rejects(guard.requireCentralContext(),{status:503});
  state.authority.roles=['central_admin','agency_admin'];
  state.authority.grants=[grant('a',['agency.view']),grant('b',['finance.report.view'],'agency_admin')];
  assert.equal(persistence.verifiedDashboardPath(await (await session.GET()).json()),'/management/agencies/access-control');
  await assert.rejects(guard.requireCentralAgency('b','finance.report.view'),{status:403});
  state.authority.master=true;
  assert.equal(persistence.verifiedDashboardPath(await (await session.GET()).json()),'/admin');
});

test('the Central page and permission guard use current actor, exact assignment and per-agency permission on every request',async()=>{
  const {state,guard,page}=fixture();
  state.authority.grants=[grant('north',['agency.view']),grant('south',['finance.report.view'])];
  const enter=agency=>page({searchParams:Promise.resolve({agency})});
  assert.equal((await enter('north')).selectedAgency,'north');
  await assert.rejects(enter('elsewhere'),/NOT_FOUND/);
  await assert.rejects(enter(['north','south']),/NOT_FOUND/);
  await assert.rejects(guard.requireCentralAgency('north','finance.report.view'),{status:403});
  assert.equal((await guard.requireCentralAgency('south','finance.report.view')).authority.agencyId,'south');
  state.authority.grants=[grant('north',[])];
  await assert.rejects(enter('south'),/NOT_FOUND/);
  await assert.rejects(guard.requireCentralAgency('north','agency.view'),{status:403});
  for(const role of ['agency_admin','operations_staff','master_admin']){
    state.authority.roles=role==='master_admin'?[]:[role];state.authority.master=role==='master_admin';
    state.authority.grants=role==='master_admin'?[]:[grant('north',['agency.view'],role)];
    await assert.rejects(enter(undefined),/NOT_FOUND/);
  }
  state.user=null;await assert.rejects(enter(undefined),/\/login/);
});
