// Isolated rendering of the actual agency CHATS component, with synthetic identity and HTTP fixtures.
// Without changing project dependencies, install esbuild and puppeteer-core in a temporary
// prefix, set NODE_PATH to its node_modules, set CHROME_EXECUTABLE, then run this file with Node.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve, dirname, extname } from 'node:path';
const require = createRequire(resolve('package.json'));
const { build } = require('esbuild');
const puppeteer = require('puppeteer-core');
const actor = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const topic = 'MG-LIVE7K4Q';
const timestamp = '2026-11-21T07:17:05Z';
const fixtures = {
  navigation: `export const useSearchParams=()=>new URLSearchParams(location.search);export const usePathname=()=>location.pathname;export const useRouter=()=>({refresh(){},push(){},replace(){},prefetch(){}}); export const useParams=()=>({}); export const notFound=()=>{};export const redirect=()=>{};`,
  links: `import React from 'react';export default function Link({children,href,...rest}){return React.createElement('a',{href},children)}`,
  image: `import React from 'react';export const getImageProps=(p)=>({props:p});export default function Image({src,alt,width,height,className}){return React.createElement('img',{src,alt,width,height,className})}`,
  dynamic: `export default function dynamic(){return ()=>null}`,
  provider: `import React from 'react';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';const c=new QueryClient({defaultOptions:{queries:{retry:false}}});export default function Providers({children}){return React.createElement(QueryClientProvider,{client:c},children)}`,
  supabase: `
    const user = {id:'${actor}'};
    const callbacks = new Set();
    window.countSubscriptions = () => callbacks.size;
    window.fireRevision = () => callbacks.forEach(notify => notify({new:{agency:'mahmuda'}}));
    export const isReadOnlyPreview = new URLSearchParams(location.search).has('preview');
    export const supabase = {
      auth:{
        getUser:async () => ({data:{user}}),
        getSession:async () => ({data:{session:{user}}}),
        onAuthStateChange:() => ({data:{subscription:{unsubscribe(){}}}})
      },
      channel(){
        const channel = {
          on(event, filter, notify){
            if (filter?.table === 'communication_inbox_revision' && filter.filter === 'agency=eq.mahmuda') {
              callbacks.add(notify);
              channel.notify = notify;
            }
            return channel;
          },
          subscribe(notify){
            notify?.(new URLSearchParams(location.search).has('poll') ? 'CLOSED' : 'SUBSCRIBED');
            return channel;
          },
          unsubscribe(){callbacks.delete(channel.notify)}
        };
        return channel;
      },
      removeChannel(channel){channel.unsubscribe()}
    };
    export const createClient = async () => supabase;`,
};
const alias = {
  'next/navigation': 'navigation',
  'next/link': 'links',
  'next/image': 'image',
  'next/dynamic': 'dynamic',
  '@/app/providers': 'provider',
  '@/utils/supabase/client': 'supabase',
  '@/lib/supabase': 'supabase',
};
const code = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: 'tsx',
    contents: `
      import {CountryProvider} from '@/context/CountryContext';
      import {createRoot} from 'react-dom/client';
      import {CompanyRuntime} from '@/components/companies/CompanyRuntime';
      import Chats from '@/components/companies/ThawabetChats';
      import ChatWorkspace from '@/components/live-chat/ChatWorkspace';
      import Providers from '@/app/providers';
      const params = new URLSearchParams(location.search);
      const role = params.get('role') || 'Staff';
      const company = location.pathname.split('/').at(-1);
      const profile = {id:'2', authUserId:'${actor}', role, username:'fixture_staff', name:'Fixture Staff', identityScope:'company'};
      const centralInquiryEnabled = company === 'mahmuda';
      createRoot(document.getElementById('root')).render(<CountryProvider>
        {company === 'whatsapp-chat' ? <Providers><ChatWorkspace/></Providers> :
          <CompanyRuntime company={company}>
            <Chats profile={profile} centralInquiryEnabled={centralInquiryEnabled} nativeWhatsAppMode="native"/>
          </CompanyRuntime>}
      </CountryProvider>);
`,
  },
  bundle: true,
  write: false,
  minify: false,
  format: 'iife',
  platform: 'browser',
  jsx: 'automatic',
  target: 'chrome120',
  outdir: 'fixture-output',
  loader: { '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.svg': 'empty', '.png': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
  plugins: [
    {
      name: 'fixture-only-framework',
      setup(b) {
        b.onResolve({ filter: /^(?:next\/|@\/)/ }, (args) =>
          alias[args.path] ? { path: alias[args.path], namespace: 'fixture' } : null
        );
        b.onLoad({ filter: /.*/, namespace: 'fixture' }, (a) => ({
          contents: fixtures[a.path],
          resolveDir: process.cwd(),
          loader: 'js',
        }));
        b.onResolve({ filter: /^\// }, (args) => (args.kind === 'url-token' ? { path: args.path, external: true } : null));
      },
    },
  ],
});
const script = code.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = code.outputFiles.find((f) => f.path.endsWith('.css')).text;
const baseCss = await readFile('.next/dev/static/css/app/layout.css', 'utf8').catch(() => '');
if (process.env.CHATS_SCREENSHOT && !baseCss)
  throw new Error('Render the local Next layout first so the screenshot uses production styles.');
const native = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  phone_number: '000000000000',
  contact_name: 'Native fixture',
  is_ai_active: false,
  last_message: 'Native history',
  last_message_at: timestamp,
  assigned_staff: 'fixture_staff',
  lead_id: 11,
  unread_count: 0,
};
const fixtureState = {
  arrived: false, revoked: false, unread: 1, canMarkSeen: true, detailStaff: '2', detailAgency: 'mahmuda',
  canSendReply: true, supervisorIsOwner: false, stopBeforePrepare: false, dispatchUnknown: false,
};
const inboxPath = '/api/lead-routing/inbox/mahmuda';
const prepared = [], dispatched = [];
const seen = [];
const errors = [];
const requests = [];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost'),
    p = url.searchParams;
  const json = (value, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(value));
  };
  if (url.pathname === '/fixture.css') {
    res.writeHead(200, { 'content-type': 'text/css' });
    res.end(baseCss + '\n' + css);
    return;
  }
  if (/^\/(fonts|branding|icons|images)\/[\w./-]+$/.test(url.pathname)) {
    const file = await readFile(resolve('public', '.' + url.pathname)).catch(() => null);
    res.writeHead(file ? 200 : 404, {
      'content-type':
        { '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }[extname(url.pathname)] || 'application/octet-stream',
    });
    res.end(file);
    return;
  }
  if (url.pathname === '/app.js') {
    res.writeHead(200, { 'content-type': 'application/javascript' });
    res.end(script);
    return;
  }
  if (url.pathname.startsWith('/management/companies/') || url.pathname === '/management/dashboard/whatsapp-chat') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(
      '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script src="/app.js"></script>'
    );
    return;
  }
  const company = url.pathname.split('/')[3];
  requests.push([req.method, url.pathname, p.toString()]);
  if (url.pathname === '/api/lead-routing/inbox/mahmuda/chats') {
    if (fixtureState.revoked) return json({ error: 'INQUIRY_UNAVAILABLE' }, 403);
    if (req.method === 'POST') {
      let body = '';
      for await (const piece of req) body += piece;
      seen.push(JSON.parse(body));
      fixtureState.unread = 0;
      return json({ success: true });
    }
    const id = '11',
      row = {
        id,
        version: '1',
        staff: '2',
        staffName: 'Fixture Staff',
        lastAt: timestamp,
        preview: topic,
        unread: fixtureState.unread,
      };
    const match =
      fixtureState.arrived && (!p.has('id') || p.get('id') === id) &&
      (!p.get('q') || [topic, id].some((k) => k.toLowerCase().includes(p.get('q').toLowerCase()))) &&
      (!p.has('unread') || fixtureState.unread);
    return json({
      rows: match ? [row] : [],
      total: match ? 1 : 0,
      canMarkSeen: fixtureState.canMarkSeen,
      canSendReply: fixtureState.canSendReply,
      unreadTotal: fixtureState.arrived ? fixtureState.unread : 0,
      unreadChats: fixtureState.arrived ? fixtureState.unread : 0,
      actor,
      next: null,
    });
  }
  if (req.method === 'POST' && [inboxPath, inboxPath + '/send'].includes(url.pathname)) {
    const pieces = [];
    for await (const piece of req) pieces.push(piece);
    const body = JSON.parse(Buffer.concat(pieces).toString());
    if (url.pathname === inboxPath) {
      prepared.push(body);
      if (fixtureState.revoked) return json({error:'ASSIGNED_STAFF_REQUIRED'},403);
      if (fixtureState.stopBeforePrepare) return json({error:'CUSTOMER_CONTACT_STOPPED'},409);
      return json({status:'queued'});
    }
    dispatched.push(body);
    return fixtureState.dispatchUnknown ? json({state:'review'},409) : json({state:'accepted'});
  }
  if (url.pathname === inboxPath) {
    if (fixtureState.revoked || p.get('id') !== '11') return json({ error: 'INQUIRY_UNAVAILABLE' }, 403);
    return json({
      success: true,
      actor,
      lead: {
        id: '11',
        agency: fixtureState.detailAgency,
        staff: fixtureState.detailStaff,
        version: '1',
        staff_name: 'Fixture Staff',
        channel: 'whatsapp',
        open: true,
        status: 'new',
        assigned_at: timestamp,
      },
      messages: [
        {
          provider_event: 'fixture.msg.11',
          occurred_at: timestamp,
          kind: 'text',
          source: 'customer',
          channel: 'whatsapp',
          direction: 'inbound',
          body: topic,
        },
      ],
      next: null,
      replyRoutes: ['whatsapp'],
      canOpenAssignedReply: p.get('scope') === 'agency' && fixtureState.supervisorIsOwner,
    });
  }
  if (url.pathname === `/api/companies/${company}/read-model` && p.get('view') === 'chat-inbox') {
    const rows = p.get('q') || p.get('inbox') === 'unread' ? [] : [native];
    return json({
      company,
      actor: { username: 'fixture_staff', name: 'Fixture Staff', admin: false },
      draftScope: { userId: actor, company },
      counts: { unread: 0, newLeads: 0, overdue: 0, groupUnread: 0, total: 0 },
      controlsAvailable: false,
      eligible: [],
      rows,
      selected: null,
      page: {
        pageSize: 100,
        total: rows.length,
        authorizedTotal: 1,
        hasMore: false,
        nextCursor: null,
        summary: { unread: 0, unassigned: 0, followup: 0 },
        staffOptions: [],
      },
    });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'Unexpected write' }, 405);
  return json({
    company,
    total: 1,
    rows: [],
    counts: {},
    messages: [],
    eligible: [],
    notifications: [],
    staff: [],
    conversationId: p.get('conversation'),
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await puppeteer.launch({
  headless: true,
  executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--disable-background-networking'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 950 });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    if (r.url().startsWith(origin + '/') || r.url().startsWith('data:')) void r.continue();
    else void r.abort();
  });
  const wait = async (fn, ...args) => page.waitForFunction(fn, { timeout: 7000 }, ...args);
  await page.goto(origin + '/management/companies/mahmuda?module=leads');
  await wait(() => document.body.textContent.includes('Native fixture'));

  const row = '[data-inbox-row="inquiry:11"]';
  const history = '[aria-label="Message history"]';
  const search = 'input[aria-label="Search conversations"]';
  const text = (selector) => page.$eval(selector, (e) => e.textContent);
  const clickFilter = async (label) => {
    const found = await page.evaluate((value) => {
      const el = [...document.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent.startsWith(value));
      el?.click();
      return !!el;
    }, label);
    assert.ok(found, 'Filter exists: ' + label);
  };
  await wait(() => window.countSubscriptions?.() > 0);
  assert.equal(await page.$(row), null);
  fixtureState.arrived = true;
  await page.evaluate(() => window.fireRevision());
  await page.waitForSelector(row);
  assert.match(await text(row), /Central WhatsApp/);
  assert.equal(await page.$$eval('[data-inbox-row]', (e) => e.length), 2, 'Native lead #11 and routed Inquiry #11 coexist');
  assert.equal(await page.$$eval('[data-inbox-row="inquiry:11"] b', (e) => e[0]?.textContent), '1');
  console.log('PASS new MAHMUDA inquiry arrives by scoped revision; native/routed IDs stay distinct; one unread');
  await clickFilter('My chats');
  await page
    .waitForResponse(
      (r) => new URL(r.url()).pathname.endsWith('/mahmuda/chats') && new URL(r.url()).searchParams.get('mine') === '1',
      { timeout: 1500 }
    )
    .catch(() => {
      assert.ok(requests.some(([, path, q]) => path.endsWith('/mahmuda/chats') && new URLSearchParams(q).get('mine') === '1'));
    });
  await clickFilter('Unread');
  await page.waitForSelector(row);
  await page.type(search, topic);
  await wait(
    (s) => document.querySelector(s)?.textContent.includes('Inquiry #11') && !document.body.textContent.includes('Native fixture'),
    row
  );
  assert.ok(requests.some(([, path, q]) => path.endsWith('/mahmuda/chats') && new URLSearchParams(q).get('q') === topic));
  assert.equal(seen.length, 0, 'List/search must not mark a message read');
  console.log('PASS My chats, Unread and marker search use the scoped Central feed');
  await page.click(row);
  await wait((selector, marker) => document.querySelector(selector)?.innerText.includes(marker), history, topic);
  await wait((selector) => !document.querySelector(selector + ' b'), row);
  // The Unread result may drop the selected row as its acknowledgement commits.
  // The still-open thread rechecks its exact grant before showing the history again.
  await wait((selector, marker) => document.querySelector(selector)?.textContent.split(marker).length === 2, history, topic);
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0], { id: '11', version: '1', throughTime: timestamp, throughEvent: 'fixture.msg.11', scope: 'staff' });
  const wrongNative = requests.filter(
    ([, path, q]) => path.includes('/companies/') && new URLSearchParams(q).get('conversation') === '11'
  );
  assert.equal(wrongNative.length, 0, 'Routed detail never hits native history');
  console.log('PASS detail renders marker once and opening it saves one scoped read acknowledgement');
  await clickFilter('All');
  await page.click('[aria-label="Clear search"]');
  await page.waitForSelector(row);
  assert.equal(await page.$(row + ' b'), null);
  if (process.env.CHATS_SCREENSHOT) {
    await page.waitForFunction((sel, marker) => document.querySelector(sel)?.textContent.includes(marker), {}, history, topic);
    await page.evaluate(() => document.fonts.ready);
    await mkdir(dirname(process.env.CHATS_SCREENSHOT), { recursive: true });
    await page.screenshot({ path: process.env.CHATS_SCREENSHOT });
  }
  const securityBaseline = seen.length;
  for (const [staff, agency] of [
    ['3', 'mahmuda'],
    ['2', 'thawabet'],
  ]) {
    fixtureState.detailStaff = staff;
    fixtureState.detailAgency = agency;
    await page.goto(origin + '/management/companies/mahmuda?module=leads&conversation=inquiry:11');
    await wait((container) => document.querySelector(container + ' [role="alert"]'), history);
    assert.ok(!(await text(history)).includes(topic), 'Mismatched detail ownership cannot expose history');
  }
  assert.equal(seen.length, securityBaseline);
  fixtureState.detailStaff = '2';
  fixtureState.detailAgency = 'mahmuda';
  await page.reload();
  await wait((s, m) => document.querySelector(s)?.textContent.includes(m), history, topic);
  console.log('PASS stale Staff or foreign-agency detail withheld; neither can mark the message read');
  fixtureState.revoked = true;
  await page.evaluate(() => window.fireRevision());
  await wait(
    (row, history, marker) => !document.querySelector(row) && !document.querySelector(history)?.innerText.includes(marker),
    row,
    history,
    topic
  );
  console.log('PASS revoked access removes list and opened message');
  fixtureState.revoked = false;
  await page.goto(origin + '/management/companies/mahmuda?module=leads&role=Admin');
  await page.waitForSelector(row);
  await page.click(row);
  await wait((s, m) => document.querySelector(s)?.innerText.includes(m), history, topic);
  assert.ok(requests.some(([, p, q]) => p.endsWith('/mahmuda/chats') && new URLSearchParams(q).get('scope') === 'agency'));
  assert.ok(requests.some(([, p, q]) => p.endsWith('/inbox/mahmuda') && new URLSearchParams(q).get('scope') === 'agency'));
  console.log('PASS supervisor uses agency scope for list and detail');
  for (const [company, role] of [
    ['mahmuda', 'HR'],
    ['srp', 'Staff'],
    ['ayman', 'Staff'],
    ['thawabet', 'Staff'],
  ]) {
    const start = requests.length;
    await page.goto(origin + '/management/companies/' + company + '?module=leads&role=' + role);
    await wait(() => document.body.textContent.includes('Native fixture'));
    assert.equal(await page.$(row), null);
    assert.ok(requests.slice(start).every(([, path]) => !path.startsWith('/api/lead-routing/inbox/mahmuda')));
  }
  assert.ok(
    requests.every(([method, path]) => method === 'GET' || path.endsWith('/mahmuda/chats')),
    'Only permitted write is a read acknowledgement'
  );
  const alStart = requests.length;
  await page.goto(origin + '/management/dashboard/whatsapp-chat');
  await page.waitForSelector('input[aria-label="Search conversations"]');
  assert.equal(await page.$(row), null);
  assert.ok(requests.slice(alStart).every(([, p]) => !p.startsWith('/api/lead-routing/inbox/mahmuda')));
  assert.deepEqual(errors, []);
  console.log('PASS other agency workspaces and HR use native list only; no real send');
  fixtureState.arrived = false;
  fixtureState.unread = 1;
  await page.goto(origin + '/management/companies/mahmuda?module=leads&poll=1');
  await wait(() => window.countSubscriptions?.() > 0);
  await wait(() => document.body.textContent.includes('Native fixture'));
  fixtureState.arrived = true;
  await page.waitForSelector(row, { timeout: 19000 });
  console.log('PASS a new inquiry also appears without Realtime via the visible-tab fallback');
  const marksBefore = seen.length;
  fixtureState.canMarkSeen = false;
  fixtureState.canSendReply = false;
  await page.goto(origin + '/management/companies/mahmuda?module=leads&preview=1');
  await page.waitForSelector(row);
  await page.click(row);
  await wait((s, m) => document.querySelector(s)?.innerText.includes(m), history, topic);
  await page.evaluate(() => window.fireRevision());
  await wait(() => window.countSubscriptions?.() > 0);
  assert.equal(seen.length, marksBefore, 'Preview must not mark customer messages as read');
  console.log('PASS isolated preview opens the message without updating the read marker');

  const sendButton = 'button[aria-label="Send Central WhatsApp reply"]';
  const draft = 'textarea[aria-label="Reply to customer"]';
  const form = 'form[aria-label="Central WhatsApp reply"]';
  const thread = origin + '/management/companies/mahmuda?module=leads&conversation=inquiry:11';
  async function openThread(role) {
    await page.goto(thread + (role ? '&role=' + role : ''));
    await wait((el, marker) => document.querySelector(el)?.textContent.includes(marker), history, topic);
  }
  async function submitReply(message) {
    await page.waitForSelector(draft, {visible:true});
    await page.click(draft,{clickCount:3});
    await page.keyboard.press('Backspace');
    await page.type(draft,message);
    await page.waitForSelector(sendButton + ':not(:disabled)');
    await page.$eval(sendButton, button=>{button.click();button.click();});
  }
  const cannotCompose = () => page.$eval('body', (body, selector) => !body.querySelector(selector + ':not(:disabled)'), draft);
  assert.equal(await cannotCompose(),true,'Read-only preview cannot compose');
  fixtureState.canSendReply = true;
  // Here #7 is deliberately outside the synthetic personal grant.
  await page.goto(origin+'/management/companies/mahmuda?module=leads&conversation=inquiry:7');
  await wait(el=>document.querySelector(el+' [role="alert"]'),history);
  assert.equal(await cannotCompose(),true);
  assert.ok(!(await text(history)).includes(topic));
  assert.ok(!requests.some(([,path,qs])=>path===inboxPath && new URLSearchParams(qs).get('id')==='7'));
  await openThread('Admin');
  assert.equal(await cannotCompose(),true,'Agency oversight alone cannot send as the assigned staff');
  assert.equal(prepared.length,0);
  assert.equal(dispatched.length,0);
  console.log('PASS agency oversight and read-only preview show history with no reply capability');

  fixtureState.supervisorIsOwner = true;
  await openThread('Admin');
  await page.waitForSelector(draft,{visible:true});
  fixtureState.supervisorIsOwner = false;
  await openThread('Staff');
  await submitReply('Synthetic authorised reply');
  await wait(()=>document.body.textContent.includes('WhatsApp accepted your reply.'));
  assert.equal(prepared.length,1);
  assert.equal(dispatched.length,1);
  const [intent] = prepared;
  assert.deepEqual(Object.keys(intent).sort(),['id','requestId','text','version']);
  assert.match(intent.requestId,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.deepEqual(intent,{id:'11',version:'1',requestId:intent.requestId,text:'Synthetic authorised reply'});
  assert.deepEqual(dispatched[0],{id:'11',requestId:intent.requestId});
  console.log('PASS verified personal owner sends one Central intent and one dispatch under rapid repeated clicks');

  await openThread('Staff');
  fixtureState.stopBeforePrepare = true;
  await submitReply('Synthetic blocked reply');
  await wait(()=>document.body.textContent.includes('This customer has stopped WhatsApp messages.'));
  assert.equal(prepared.length,2);
  assert.equal(dispatched.length,1);
  fixtureState.stopBeforePrepare = false;
  await openThread('Staff');
  await page.waitForSelector(draft,{visible:true});
  fixtureState.revoked = true;
  await submitReply('Synthetic revoked reply');
  await wait(()=>document.body.textContent.includes('Reply unavailable.') ||
    !document.querySelector('form[aria-label="Central WhatsApp reply"]'));
  assert.equal(prepared.length,3);
  assert.equal(dispatched.length,1);
  console.log('PASS STOP and revoked personal access deny preparation with zero additional dispatches');

  fixtureState.revoked = false;
  fixtureState.dispatchUnknown = true;
  await openThread('Staff');
  await submitReply('Synthetic uncertain result');
  await wait(()=>document.body.textContent.includes('Delivery unconfirmed'));
  assert.equal(dispatched.length,2);
  await page.evaluate(() => window.fireRevision());
  await openThread('Staff');
  await wait(()=>document.body.textContent.includes('Delivery unconfirmed'));
  assert.equal(await page.$eval(form, el => !el.querySelector('button[aria-label="Send Central WhatsApp reply"]:not(:disabled)')),true);
  assert.equal(dispatched.length,2,'Unconfirmed dispatch was never repeated');
  assert.ok(requests.every(([method,path])=> method==='GET' || [inboxPath+'/chats',inboxPath,inboxPath+'/send'].includes(path)));
  assert.deepEqual(errors,[]);
  console.log('PASS unconfirmed dispatch is held across refresh and reopen; zero native or external sends');
} catch (e) {
  console.error('Page errors:', errors, 'Recent requests:', requests.slice(-12));
  throw e;
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
