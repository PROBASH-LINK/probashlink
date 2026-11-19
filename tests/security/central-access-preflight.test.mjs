import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';

const preflight = await readFile(new URL('../../scripts/company-business-schema/central-access-preflight.sql', import.meta.url), 'utf8');

test('Central catalog preflight distinguishes missing dependencies, effective grants and RLS', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema mahmuda; grant usage on schema mahmuda to authenticated;
      create table mahmuda.granted_column(id bigint, label text);
      grant select(label) on mahmuda.granted_column to authenticated;
      create table mahmuda.protected_table(id bigint);
      alter table mahmuda.protected_table enable row level security;
      grant select,truncate on mahmuda.protected_table to authenticated;
      create function public.mahmuda_company_chat_inbox_page(uuid,jsonb) returns jsonb
        language sql as $$select '[]'::jsonb$$;
      revoke all on function public.mahmuda_company_chat_inbox_page(uuid,jsonb) from public;
      grant execute on function public.mahmuda_company_chat_inbox_page(uuid,jsonb) to service_role;
      create function public.app_my_mahmuda_access() returns jsonb language sql as $$select null::jsonb$$;`);
    const results = await db.exec(preflight);
    const rows = results.find(result => result.fields?.[0]?.name === 'agency').rows;
    assert.deepEqual([...new Set(rows.map(row => row.agency))].sort(), ['alislah','ayman','mahmuda','srp','thawabet']);
    const get = object => rows.find(row => row.agency === 'mahmuda' && row.object_name === object).evidence;
    assert.deepEqual(get('mahmuda'), {
      present: true, table_count: 2, rls_disabled: ['granted_column'],
      client_grant_without_rls: ['granted_column'], client_grant_with_rls: 1,
      client_truncate: ['protected_table'], expected_roles_present: true,
    });
    assert.equal(get('mahmuda_private').present, false);
    assert.equal(get('public.mahmuda_company_chat_inbox_page(uuid,jsonb)').grant_matches_route, true);
    // Default PUBLIC EXECUTE is effective even without an explicit grant to anon.
    assert.equal(get('public.app_my_mahmuda_access()').grant_matches_route, false);
    assert.equal(get('public.app_my_mahmuda_access()').anon_execute, true);
    assert.equal(get('public.mahmuda_company_lead_inbox(uuid,jsonb)').present, false);
    assert.equal(get('public.mahmuda_company_lead_inbox(uuid,jsonb)').grant_matches_route, false);
  } finally {
    await db.close();
  }
});
