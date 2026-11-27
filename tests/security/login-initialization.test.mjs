import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {loginError} from '../../src/lib/security/google-login.ts';

// Exercise the component initialization effect with controlled transport failures.
// No real credentials, OAuth sessions or backend writes are used.
function harness({configuration, client, resume, search = ''} = {}) {
 const values = [], effects = [], redirects = [], calls = [];
 const location = {search, pathname: '/login', replace: path => redirects.push(path)};
 const history = {replaceState: (_state,_title,path) => {location.search = new URL(path,'http://localhost:3000').search;}};
 let cursor = 0;
 const react = {
  useState(initial) { const index = cursor++; values[index] = initial; return [initial, value => { values[index] = typeof value === 'function' ? value(values[index]) : value; }]; },
  useEffect(effect) { effects.push(effect); },
 };
 const dependencies = {
  react, 'react/jsx-runtime': {jsx: (type, props) => ({type, props}), jsxs: (type, props) => ({type, props}), Fragment: 'fragment'},
  'next/link': {default: 'link'}, 'lucide-react': {}, './login.module.css': {default: {}},
  '@/utils/supabase/client': {
   authClientConfiguration: async () => {calls.push('configuration'); return configuration ? configuration() : {googleLogin: true, preview: false};},
   createClient: async () => {calls.push('client'); return client ? client() : {};},
  },
  '@/lib/security/session-persistence': {
   resumeVerifiedSession: async signal => {calls.push('resume'); return resume ? resume(signal) : null;},
   verifiedDashboardPath: () => null, probashLinkLaunch: () => false,
  },
  '@/lib/security/google-login': {loginError}, '@/lib/security/owner-pilot': {}, '@/lib/phone': {},
  '@/components/companies/AymanLogo': {}, '@/components/companies/MahmudaLogo': {},
  '@/components/enterprise-ui/EnterpriseBrand': {default: 'brand'},
  '@/components/enterprise-ui/EnterprisePreferences': {EnterpriseDisplayControls: 'controls',
   useEnterpriseDisplay: () => ({language: 'en', theme: 'light', resolvedTheme: 'light', t: en => en, setLanguage() {}, setTheme() {}})},
 };
 const sandboxModule = {exports: {}};
 const compiled = ts.transpileModule(readFileSync(new URL('../../src/components/auth/VerifiedLogin.tsx', import.meta.url),'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX},
 }).outputText;
 vm.runInNewContext(compiled, {module: sandboxModule, exports: sandboxModule.exports, require: name => {assert.ok(Object.hasOwn(dependencies,name), name);return dependencies[name];},
  AbortController, URLSearchParams, URL, fetch: () => {throw Error('Unexpected network');}, window: {location, history},
 });
 sandboxModule.exports.CompanyVerifiedLogin({});
 const cleanup = effects[0]();
 const settle = () => new Promise(resolve => setImmediate(resolve));
 return {values, calls, redirects, cleanup, settle, restart: () => effects[0](),
  get search() {return location.search;}, get error() {return values[6];}, get checking() {return values[9];}, get canSwitch() {return values[12];}, get retry() {return values[13];}};
}

test('configuration outage reports sign-in unavailable without offering a nonexistent account sign-out', async () => {
 const h=harness({configuration: () => {throw Error('AUTH_NOT_CONFIGURED');}});await h.settle();
 assert.equal(h.error,loginError('AUTH_NOT_CONFIGURED'));assert.equal(h.canSwitch,false);assert.equal(h.checking,false);assert.equal(h.retry,true);assert.deepEqual(h.calls,['configuration']);
});
test('client initialization failure is not mislabeled as a workspace resume failure', async () => {
 const h=harness({client: () => {throw Error('AUTH_NOT_CONFIGURED');}});await h.settle();
 assert.equal(h.error,loginError('AUTH_NOT_CONFIGURED'));assert.equal(h.canSwitch,false);assert.equal(h.retry,true);assert.deepEqual(h.calls,['configuration','client']);
});
test('a session access outage after client readiness retains retry and local sign-out', async () => {
 const h=harness({resume: () => {throw Error('SESSION_RESUME_UNAVAILABLE');}});await h.settle();
 assert.match(h.error,/restore workspace access/);assert.equal(h.canSwitch,true);assert.equal(h.retry,true);assert.equal(h.checking,false);
});
test('a signed-out session leaves login ready without a redirect or error', async () => {
 const h=harness();await h.settle();assert.equal(h.error,'');assert.equal(h.checking,false);assert.equal(h.canSwitch,false);assert.equal(h.retry,false);assert.deepEqual(h.redirects,[]);
});
test('only the verified resume destination is used for automatic navigation', async () => {
 const h=harness({resume: () => '/admin'});await h.settle();assert.deepEqual(h.redirects,['/admin']);assert.equal(h.checking,true);
});

test('a Founder sign-in keeps the account switch available while an ordinary Master session is active', async () => {
 const h=harness({search:'?workspace=grand-master',resume:()=>'/admin'});await h.settle();
 assert.equal(h.error,loginError('FOUNDER_ACCOUNT_REQUIRED'));
 assert.equal(h.canSwitch,true);assert.equal(h.checking,false);assert.deepEqual(h.redirects,[]);
 const founder=harness({search:'?workspace=grand-master',resume:()=>'/grand-master'});await founder.settle();
 assert.deepEqual(founder.redirects,['/grand-master']);
});
test('configuration failure after unmount cannot update UI or start a session read', async () => {
 let reject;const h=harness({configuration: () => new Promise((_,r) => {reject=r;})});h.cleanup();reject(Error('AUTH_NOT_CONFIGURED'));await h.settle();
 assert.equal(h.error,'');assert.equal(h.checking,true);assert.equal(h.retry,false);assert.deepEqual(h.calls,['configuration']);
});
test('callback rejection remains visible when public configuration succeeds', async () => {
 const h=harness({search:'?error=ACCESS_DENIED'});await h.settle();assert.equal(h.error,loginError('ACCESS_DENIED'));assert.deepEqual(h.redirects,[]);
});

test('Founder membership rejection remains visible if the session recheck times out',async()=>{
 const h=harness({search:'?error=FOUNDER_MEMBERSHIP_REQUIRED',resume:()=>{throw Error('SESSION_RESUME_UNAVAILABLE');}});
 await h.settle();
 assert.equal(h.error,loginError('FOUNDER_MEMBERSHIP_REQUIRED'));
 assert.equal(h.retry,true);
 assert.deepEqual(h.redirects,[]);
});


test('Strict Mode setup-cleanup-setup keeps the callback rejection until the live effect displays it', async () => {
 let resolveConfiguration;
 const configuration=new Promise(resolve=>{resolveConfiguration=resolve;});
 const h=harness({search:'?error=GOOGLE_ACCOUNT_NOT_REGISTERED',configuration:()=>configuration});
 h.cleanup();const stop=h.restart();
 resolveConfiguration({googleLogin:true,preview:false});await h.settle();
 assert.equal(h.error,loginError('GOOGLE_ACCOUNT_NOT_REGISTERED'));
 assert.equal(h.checking,false);assert.deepEqual(h.redirects,[]);stop();
});
test('callback rejection survives a router remount and page refresh until successful navigation', async () => {
 const first=harness({search:'?error=GOOGLE_ACCOUNT_NOT_REGISTERED'});await first.settle();first.cleanup();
 const remounted=harness({search:first.search});await remounted.settle();
 assert.equal(remounted.error,loginError('GOOGLE_ACCOUNT_NOT_REGISTERED'));
 assert.deepEqual(remounted.redirects,[]);remounted.cleanup();
});
