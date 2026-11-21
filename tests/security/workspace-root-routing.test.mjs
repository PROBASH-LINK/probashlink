import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// The owner reported on 19 Nov 2026 that https://probashlink.com/ redirected to /admin although the
// public marketplace now lives at the root. These checks pin the intended navigation of the workspace host.
function load(path,deps){
 const source=readFileSync(new URL('../../'+path,import.meta.url),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 vm.runInNewContext(js,{module:mod,exports:mod.exports,require:key=>deps[key],URL,Headers,Request,process:{env:{}}});
 return mod.exports;
}
const origin=load('src/lib/security/workspace-origin.ts',{'./policy':{sameOrigin:()=>true}});
const {workspaceNavigation}=load('src/lib/security/workspace-routing.ts',{'./workspace-origin':origin});
// Results come from the VM context, so compare them as plain data.
const plain=value=>value===null?null:JSON.parse(JSON.stringify(value));
const navigate=(url,headers={},method='GET')=>plain(workspaceNavigation(new Request(url,{method,headers:{host:new URL(url).host,...headers}})));

test('the public homepage is served at the root of probashlink.com; only the installed staff app is sent to /admin',()=>{
 const browsers=[{},{'user-agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1'},{'user-agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0'}];
 for(const headers of browsers){
  assert.equal(navigate('https://probashlink.com/',headers),null);
  assert.equal(navigate('https://probashlink.com/?lang=en',headers),null);
 }
 for(const path of ['/countries','/jobs?country=saudi-arabia&work=driving','/agencies/alislah','/agency-join','/contact','/how-it-works'])assert.equal(navigate('https://probashlink.com'+path),null);
 for(const shell of ['ProbashLinkShell/1','ProbashLinkShell/2','Mozilla/5.0 (Linux; Android 14) ProbashLinkShell/3 Chrome/130.0']){
  assert.deepEqual(navigate('https://probashlink.com/?lang=en',{'user-agent':shell}),{location:'https://probashlink.com/admin?lang=en',status:307});
  assert.equal(navigate('https://probashlink.com/countries',{'user-agent':shell}),null);
 }
 assert.equal(navigate('https://probashlink.com/',{},'POST'),null);
});

test('www, the retired customer portal and legacy workspace links keep their existing navigation',()=>{
 assert.deepEqual(navigate('https://www.probashlink.com/?lang=en'),{location:'https://probashlink.com/?lang=en',status:307});
 assert.deepEqual(navigate('https://probashlink.com/account/orders'),{customerUnavailable:true});
 assert.deepEqual(navigate('https://alislahint.com/admin?view=companies'),{location:'https://probashlink.com/admin?view=companies',status:307});
 assert.equal(navigate('https://alislahint.com/admin',{'user-agent':'ProbashLinkShell/1'}),null);
 assert.equal(navigate('https://alislahint.com/'),null);
});
