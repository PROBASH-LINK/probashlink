import assert from 'node:assert/strict';
import test from 'node:test';
import { dashboardEntryFixture } from '../fixtures/dashboard-entry.mjs';

function fixture() {
  const f = dashboardEntryFixture('agency');
  f.state.authority.roles = ['agency_admin'];
  f.state.authority.grants = [{role:'agency_admin',agencyId:'north',permissions:['agency.view','staff.view']}];
  const enter = query => f.page({searchParams:Promise.resolve(query)});
  return {...f, enter};
}

test('a verified agency login works on the web, in the app and after a session resumes',async()=>{
  const {session,persistence,enter} = fixture();
  const response = await session.GET();
  assert.equal(response.status,200);
  const payload = await response.json();
  assert.equal(payload.agencyDashboard,true);
  assert.equal(persistence.verifiedAppDashboardPath(payload,{}),'/agency-admin');
  assert.equal(await persistence.resumeVerifiedSession(new AbortController().signal,async path=>{
    assert.equal(path,'/api/auth/session');
    return Response.json(payload);
  }),'/agency-admin');
  assert.equal((await enter({agency:'north',section:'staff'})).initialSection,'staff');
});

test('the Agency page fails closed for multiple memberships and uses the authenticated subject and fresh scope',async()=>{
  const {state,guard,enter} = fixture();
  state.authority.grants.push({role:'agency_admin',agencyId:'south',permissions:['finance.report.view']});
  await assert.rejects(guard.requireAgencyAdminPage(),{status:503});
  state.authority.grants.pop();
  assert.equal((await guard.requireAgencyAdmin('north','staff.view')).authority.agencyId,'north');
  await assert.rejects(guard.requireAgencyAdmin('north','finance.report.view'),{status:403});
  for (const query of [{agency:'other'},{agency:['north','south']},{agency:'north',role:'master_admin'},{section:'platform'}]) {
    await assert.rejects(enter(query),/NOT_FOUND/);
  }
  await assert.rejects(enter({agency:'south'}),/NOT_FOUND/);
  state.authority.grants.push({...state.authority.grants[0]});
  await assert.rejects(guard.requireAgencyAdminPage(),{status:503});
  state.user = null;
  await assert.rejects(enter({}),/login/);
});

test('only explicitly mapped Agency Admin contexts enter this dashboard; normal mixed-role login requires a choice',async()=>{
  const {state,guard,session,persistence} = fixture();
  state.authority.roles.push('operations_staff');
  state.authority.grants.push({role:'operations_staff',agencyId:'another',permissions:['passport.view']});
  assert.equal(persistence.verifiedDashboardPath(await (await session.GET()).json()),'/management/agencies/access-control');
  await assert.rejects(guard.requireAgencyAdmin('another'),{status:403});
  state.authority.master = true;
  assert.equal(persistence.verifiedDashboardPath(await (await session.GET()).json()),'/admin');
  state.authority.grants.shift();
  await assert.rejects(guard.requireAgencyAdminPage(),{status:403});
});
