import assert from 'node:assert/strict';
import test from 'node:test';
import { dashboardEntryFixture } from '../fixtures/dashboard-entry.mjs';

const grant = (role,agencyId,permissions=[]) => ({ role,agencyId,permissions });
function fixture(grants) {
  const f = dashboardEntryFixture('staff');
  f.state.authority.roles = [...new Set(grants.map(g=>g.role))];
  f.state.authority.grants = grants;
  return {...f, enter:query=>f.page({ searchParams:Promise.resolve(query) })};
}

test('the three staff roles use the same authenticated web, app and resumed destination',async()=>{
  for(const role of ['operations_staff','finance_staff','team_leader']){
    const {enter,persistence,session}=fixture([grant(role,'north')]);
    const payload=await (await session.GET()).json();
    assert.equal(payload.staffDashboard,true);
    assert.equal(persistence.verifiedDashboardPath(payload),'/staff-dashboard');
    assert.equal(persistence.verifiedAppDashboardPath(payload,{}),'/staff-dashboard');
    assert.equal(await persistence.resumeVerifiedSession(new AbortController().signal,async url=>{
      assert.equal(url,'/api/auth/session');
      return Response.json(payload);
    },true),'/staff-dashboard');
    assert.equal((await enter({role,agency:'north'})).selectedRole,role);
  }
});

test('role and agency must describe one verified grant, including for direct URLs and fresh requests',async()=>{
  const {enter,guard,state,session,persistence}=fixture([grant('operations_staff','north',['passport.view']),
    grant('finance_staff','south',['finance.receipt.view','passport.edit'])]);
  assert.equal(persistence.verifiedDashboardPath(await (await session.GET()).json()),'/staff-dashboard');
  const finance=await guard.requireStaffAuthority('finance_staff','south','finance.receipt.view');
  assert.deepEqual(Array.from(finance.permissions),['finance.receipt.view']);
  for(const args of [['finance_staff','north'],['operations_staff','south'],['finance_staff','south','passport.edit']])
    await assert.rejects(guard.requireStaffAuthority(...args),{status:403});
  for(const query of [{role:'operations_staff'},{agency:'north'},{role:'master_admin',agency:'north'},
    {role:'finance_staff',agency:'north'}, {role:['operations_staff'],agency:'north'},{section:'unknown'},{user:'mine'}])
    await assert.rejects(enter(query),/NOT_FOUND/);
  state.authority.grants.shift();
  await assert.rejects(guard.requireStaffAuthority('operations_staff','north'),{status:403});
  state.authority.grants.push({...state.authority.grants[0]});
  await assert.rejects(guard.requireStaffAccess(),{status:503});
  state.user=null; await assert.rejects(enter({}),/login/);
});

test('Master, Central, Agency and Marketing identities need an independent staff grant',async()=>{
  for(const role of ['master_admin','central_admin','agency_admin','marketing_staff']){
    const {state,guard}=fixture(role==='master_admin'?[]:[grant(role,'north')]);
    state.authority.master=role==='master_admin';
    await assert.rejects(guard.requireStaffAccess(),{status:403});
  }
  const {session,persistence}=fixture([grant('agency_admin','north'),grant('team_leader','south')]);
  assert.equal(persistence.verifiedDashboardPath(await (await session.GET()).json()),'/management/agencies/access-control');
});
