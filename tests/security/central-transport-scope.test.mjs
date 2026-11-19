import assert from 'node:assert/strict';
import test from 'node:test';
import {createJiti} from 'jiti';

const jiti = createJiti(import.meta.url);
const {centralBusinessOrigin, centralBusinessProject, centralTenantRequest} =
  await jiti.import('../../src/lib/companies/business-project.ts');
const subject = '00000000-0000-4000-8000-000000000123';
function rpc(company, name, write, data = {}) {
  return centralTenantRequest(company, subject, centralBusinessOrigin + '/rest/v1/rpc/' + name,
    {method:'POST',body:JSON.stringify(data)}, 'app_my_' + company + '_access', write);
}

test('staged dashboard and full database configurations are mutually exclusive', () => {
  const mixed = {PROBASHLINK_DATABASE_MODE:'central',PROBASHLINK_CENTRAL_WRITES_ENABLED:'true',
    PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only',NEXT_PUBLIC_SUPABASE_URL:centralBusinessOrigin};
  for (const write of [false,true]) {
    assert.throws(() => centralBusinessProject(write, mixed), /COMPANY_DATA_NOT_CONFIGURED/);
  }
});

test('company transports allow the documented operations for their own tenant only', async () => {
  for (const company of ['thawabet','srp','mahmuda','ayman']) {
    await rpc(company,'app_my_' + company + '_access',false);
    await rpc(company,'app_operations_passport_page',false,{p_company:company});
    await assert.rejects(rpc(company,'app_' + company + '_unregistered_read',false), /COMPANY_ACCESS_DENIED/);
    await assert.rejects(rpc(company,company + '_unregistered_command',true), /COMPANY_ACCESS_DENIED/);
    await assert.rejects(rpc(company,'app_operations_passport_page',false,{p_company:'alislah'}), /COMPANY_ACCESS_DENIED/);
  }
  for (const company of ['mahmuda','ayman']) {
    await rpc(company,'app_' + company + '_finance_read',false);
    await rpc(company,'app_' + company + '_passport_profile_save',true);
    await assert.rejects(rpc(company,'app_' + company + '_passport_profile_save',false), /COMPANY_ACCESS_DENIED/);
  }
  await rpc('thawabet','thawabet_receipts_read',false);
  await rpc('thawabet','thawabet_receipts_save',true);
  await assert.rejects(rpc('srp','thawabet_receipts_read',false), /COMPANY_ACCESS_DENIED/);
});
