import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {scanRelease} from '../../scripts/scan-release-secrets.mjs';

async function fixture(t){const root=await mkdtemp(path.join(tmpdir(),'probashlink-release-scan-'));t.after(()=>rm(root,{recursive:true,force:true}));return root;}
async function put(root,file,content){await mkdir(path.dirname(path.join(root,file)),{recursive:true});await writeFile(path.join(root,file),content);}
const secret=()=>('sb_'+'secret_'+ 'abC123xyZ890'.repeat(4));

test('release scanner detects secrets but never returns matched values',async t=>{
 const root=await fixture(t),value=secret();await put(root,'src/config.ts',`export const key = '${value}';`);
 const result=await scanRelease({root});assert.equal(result.status,'FAIL');assert.equal(result.findingsByRule.supabase_secret_key,1);assert.ok(!JSON.stringify(result).includes(value));
});
test('only exact contextual negative auth fixture is allowed',async t=>{
 const root=await fixture(t),value='sb_'+'secret_'+'0123456789abcdefghijklmnopqrstuv';
 await put(root,'tests/security/auth-local.test.mjs',`test('public configuration rejects missing, placeholder, malformed and privileged keys', () => { assert.throws(() => check('${value}')); });`);
 let result=await scanRelease({root});assert.equal(result.status,'PASS');assert.equal(result.counts.syntheticFixtures,1);
 await put(root,'src/copied-fixture.ts',`export const key = '${value}';`);result=await scanRelease({root});assert.equal(result.status,'FAIL');assert.equal(result.findingsByRule.supabase_secret_key,1);
 await put(root,'tests/security/auth-local.test.mjs',`test('unrelated test', () => check('${value}'));`);result=await scanRelease({root});assert.equal(result.findingsByRule.supabase_secret_key,2);
});
test('tracked ignored environment and signing files remain release failures',async t=>{
 const root=await fixture(t);execFileSync('git',['init','-q',root]);await put(root,'.gitignore','.env*\n*.jks\n');await put(root,'.env.local','VARIABLE=placeholder\n');await put(root,'android/upload.jks',Buffer.from([0,1,2]));
 execFileSync('git',['-C',root,'add','-f','.env.local','android/upload.jks']);
 const result=await scanRelease({root});assert.equal(result.source,'git-index-and-unignored-files');assert.equal(result.status,'FAIL');assert.equal(result.findingsByRule.sensitive_release_filename,2);
});
test('ignored local environment and generated dependencies are outside release candidates',async t=>{
 const root=await fixture(t);execFileSync('git',['init','-q',root]);await put(root,'.gitignore','.env*\nnode_modules/\n');await put(root,'.env.local',secret());await put(root,'node_modules/package/index.js',secret());await put(root,'src/index.ts','export const ok = true;');
 const result=await scanRelease({root});assert.equal(result.status,'PASS');assert.equal(result.findingsCount,0);
});
test('privileged JWTs are rejected while public anonymous JWTs are not secrets',async t=>{
 const root=await fixture(t),jwt=role=>`${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({role,ref:'fixture'})).toString('base64url')}.fixture_signature`;
 await put(root,'src/config.ts',`const publicKey='${jwt('anon')}';const privateKey='${jwt('service_role')}';`);
 const result=await scanRelease({root});assert.equal(result.findingsByRule.privileged_jwt,1);assert.equal(result.status,'FAIL');
});
test('oversized release files produce an explicit incomplete status',async t=>{
 const root=await fixture(t);await put(root,'src/large.ts','x'.repeat(101));const result=await scanRelease({root,maxBytes:100});assert.equal(result.status,'BLOCKED');assert.equal(result.counts.skippedOversize,1);
});
