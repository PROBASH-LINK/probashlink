import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
import {PGlite} from '@electric-sql/pglite';
import * as districts from '../../src/lib/bangladesh-districts.ts';
import * as directory from '../../src/lib/operations/legacy-agent-directory.ts';
import * as catalog from '../../src/lib/companies/catalog.ts';
import * as policy from '../../src/lib/security/policy.ts';
import * as legacyReference from '../../src/lib/documents/legacy-reference.ts';

const source = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const components = {
  applications: 'src/app/management/dashboard/agent/applications/page.tsx',
  team: 'src/app/management/dashboard/my-team/page.tsx',
  registration: 'src/app/agent/register/page.tsx',
};

function loadModule(path, dependencies, globals = {}) {
  const compiled = ts.transpileModule(source(path), {compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
  }});
  const exports = {};
  vm.runInNewContext(compiled.outputText, {exports, URL, URLSearchParams, ...globals, require(id) {
    assert.ok(Object.hasOwn(dependencies,id), id);
    return dependencies[id];
  }});
  return exports;
}

const legacyClient = loadModule('src/lib/documents/legacy-client.ts', {'./legacy-reference': legacyReference});
const scanPreview = loadModule('src/lib/documents/scan-preview.ts', {
  '../companies/catalog': catalog, '../security/policy': policy, './legacy-reference': legacyReference,
});

function pageHarness(path, result) {
  const values = [], effects = [], timers = [], calls = [];
  let cursor = 0;
  const mocks = {
    react: {...React,
      useState(initial) {
        const i = cursor++;
        if (!(i in values)) values[i] = initial;
        return [values[i], value => { values[i] = typeof value === 'function' ? value(values[i]) : value; }];
      },
      useEffect(fn) { effects.push(fn); },
    },
    'react/jsx-runtime': jsx,
    'lucide-react': {Loader2: () => null},
    '@/lib/bangladesh-districts': districts,
    '@/lib/documents/legacy-client': legacyClient,
    '@/lib/documents/scan-preview': scanPreview,
    '@/lib/security/browser-session': {loadVerifiedProfile: async () => ({role: 'Admin'})},
    '@/lib/operations/legacy-agent-directory': directory,
    '@/lib/supabase': {supabase: {from(table) {
      calls.push(['from', table]);
      const builder = {};
      for (const method of ['select','neq','or','order','abortSignal']) {
        builder[method] = (...args) => {
          calls.push([method, ...args]);
          return method === 'abortSignal' ? Promise.resolve(result) : builder;
        };
      }
      return builder;
    }}},
    '@/components/Navbar': {default: () => null},
    '@/components/Footer': {default: () => null},
  };
  const page = loadModule(path, mocks, {AbortController, setTimeout(callback) {timers.push(callback);}, clearTimeout() {}});
  function render() {
    cursor = 0;
    return renderToStaticMarkup(React.createElement(page.default));
  }
  async function load() {
    render(); effects.shift()(); await timers.shift()();
    return render();
  }
  return {values, calls, render, load};
}

test('partial Agent schema is unavailable and zero visible rows on a compatible schema have a separate outcome',async()=>{
  const broken = pageHarness(components.applications,{error:{code:'42703'},data:null});
  assert.match(await broken.load(), /Agent application details are unavailable/);
  assert.deepEqual(broken.calls.find(call => call[0] === 'select'), ['select',directory.agentApplicationFields]);
  const empty = pageHarness(components.applications,{error:null,data:[]});
  assert.match(await empty.load(), /No matching applications are visible to your account/);
});

test('authorized synthetic directory results render; a Pending entry cannot trigger an unbound assignment or grant',async()=>{
  const row = {id:4,full_name:'Synthetic Agent',status:'Pending',created_at:'2026-11-01T00:00:00Z',
    trade_license_url:'/api/legacy-documents?bucket=agent_docs&name=synthetic-license.pdf'};
  const app = pageHarness(components.applications,{error:null,data:[row]});
  assert.match(await app.load(), /Synthetic Agent/);
  app.values[3] = row;
  const detail = app.render();
  assert.match(detail,/Agent approval is pending verification/);
  assert.match(detail,/href="\/api\/legacy-documents\?bucket=agent_docs&amp;name=synthetic-license\.pdf"/);
  assert.match(detail,/>View PDF</);
  assert.doesNotMatch(detail,/Approve Agent|Select Manager/);
  assert.ok(!app.calls.some(([op]) => ['update','insert','delete','rpc'].includes(op)));
});

test('the registration entry point reports unavailability before accepting personal documents',()=>{
  const markup = pageHarness(components.registration, null).render();
  assert.match(markup,/<fieldset disabled/);
  assert.match(markup,/নতুন এজেন্ট আবেদন আপাতত বন্ধ/);
  assert.doesNotMatch(markup,/<form|type="submit"/);
});

test('directory search preserves quoted punctuation, and contact links require a separately stored WhatsApp value',()=>{
  assert.equal(directory.directorySearch(['full_name'],'  '),null);
  assert.equal(directory.directorySearch(['full_name','phone_number'],' Demo, Co. '),
    'full_name.ilike."%Demo, Co.%",phone_number.ilike."%Demo, Co.%"');
  assert.equal(directory.teamWhatsAppHref(undefined),null);
  assert.equal(directory.teamWhatsAppHref('not a number'),null);
  assert.equal(directory.teamWhatsAppHref('+1 (202) 555-0100'),'https://wa.me/12025550100');
  const team = source(components.team);
  assert.match(team,/teamWhatsAppHref\(member.whatsapp_number\)/);
  assert.doesNotMatch(team,/teamWhatsAppHref\(member\.phone/);
});

test('native SQL grants and zero policies keep unbound legacy source rows unreadable and unmodifiable',async()=>{
  const db = new PGlite();
  try {
    await db.exec(`create role ordinary; create table agent_list(id bigint primary key,status text);
      insert into agent_list values(1,'Pending'); alter table agent_list enable row level security;
      grant select,insert,update on agent_list to ordinary; set role ordinary;`);
    assert.equal((await db.query('select id from agent_list')).rows.length,0);
    assert.equal((await db.query("update agent_list set status='Approved' where id=1 returning id")).rows.length,0);
    await assert.rejects(db.query("insert into agent_list values(2,'Approved')"),e=>e.code==='42501');
    await db.exec('reset role');
    assert.deepEqual((await db.query('select status from agent_list')).rows,[{status:'Pending'}]);
  } finally {await db.close();}
});
