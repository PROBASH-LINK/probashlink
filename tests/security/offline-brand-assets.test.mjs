import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const root = new URL('../../', import.meta.url);
const worker = await readFile(new URL('public/sw.js', root), 'utf8');
const origin = 'https://offline.example';
const assetFiles = {
  '/images/logo.png': 'public/images/logo.png',
  '/favicon.ico': 'src/app/favicon.ico',
  '/icon.png': 'src/app/icon.png',
  '/apple-icon.png': 'src/app/apple-icon.png',
  '/icons/blue-emblem/android-chrome-192.png': 'public/icons/blue-emblem/android-chrome-192.png',
  '/icons/blue-emblem/android-chrome-512.png': 'public/icons/blue-emblem/android-chrome-512.png',
  '/icons/blue-emblem/android-chrome-maskable-512.png': 'public/icons/blue-emblem/android-chrome-maskable-512.png',
};
function workerHandlers(caches, fetch) {
  const handlers = new Map();
  const self = { location: { origin }, clients: { claim: async () => {} }, skipWaiting: async () => {},
    addEventListener(type, handler) { handlers.set(type, handler); } };
  runInNewContext(worker, { self, caches, fetch, URL });
  return handlers;
}
function eventResult(listener, request) {
  let result;
  const accept = promise => { result = promise; };
  listener({ request, respondWith: accept, waitUntil: accept });
  return result;
}
const request = (path, method = 'GET') => new Request(new URL(path, origin), { method });

test('worker installs only public brand assets that the application serves', async () => {
  let precached;
  const handlers = workerHandlers({ open: async () => ({ addAll: async paths => { precached = Array.from(paths); } }) });
  await eventResult(handlers.get('install'));
  assert.deepEqual(precached.sort(), Object.keys(assetFiles).sort());
  for (const path of precached) {
    const bytes = await readFile(new URL(assetFiles[path], root));
    const signature = path.endsWith('.ico') ? '00000100' : '89504e47';
    assert.equal(bytes.subarray(0, 4).toString('hex'), signature, path);
  }
});

test('a public icon can be served offline while private, signed, query and foreign requests use the network directly', async () => {
  const response = { ok: true, type: 'basic', clone() { return this; } };
  const installed = new Map();
  let fetched = 0;
  const cache = { match: async req => installed.get(req.url), put: async (req, res) => installed.set(req.url, res) };
  const fetchHandler = workerHandlers({ open: async () => cache }, async () => { fetched++; return response; }).get('fetch');
  const icon = request('/icons/blue-emblem/android-chrome-192.png');
  assert.equal(await eventResult(fetchHandler, icon), response);
  assert.equal(await eventResult(fetchHandler, icon), response);
  assert.equal(fetched, 1);

  for (const path of ['/', '/login', '/admin', '/central', '/agency-admin', '/staff-dashboard', '/marketing-dashboard',
    '/api/staff-dashboard/documents/123', '/management/agency/employee', '/staff-dashboard?_rsc=synthetic',
    '/storage/v1/object/sign/tickets/example.pdf?token=synthetic', '/icon.png?variant=private',
    'https://other.example/icon.png']) {
    assert.equal(eventResult(fetchHandler, request(path)), undefined, path);
  }
  assert.equal(eventResult(fetchHandler, request('/icon.png', 'POST')), undefined);
  assert.equal(fetched, 1);
  assert.deepEqual([...installed.keys()], [icon.url]);
});

test('activation clears historical app caches and private requests found in other caches', async () => {
  const retained = request('/unrelated-public-asset');
  const legacyEntries = new Map([retained, request('/api/auth/session'), request('/admin'),
    request('/page?_rsc=synthetic'), request('https://storage.example/storage/v1/object/sign/tickets/example.pdf')]
    .map(req => [req.url, req]));
  const oldKeys = new Set(['pages', 'workbox-precache-v1', 'next-pwa-cache', 'alislah-private-123', 'unrelated', 'alislah-public-assets-v3']);
  const caches = { keys: async () => [...oldKeys], delete: async key => oldKeys.delete(key),
    open: async key => { assert.equal(key, 'unrelated'); return {
      keys: async () => [...legacyEntries.values()], delete: async req => legacyEntries.delete(req.url),
    }; } };
  await eventResult(workerHandlers(caches).get('activate'));
  assert.deepEqual([...oldKeys].sort(), ['alislah-public-assets-v3', 'unrelated']);
  assert.deepEqual([...legacyEntries.keys()], [retained.url]);
});
