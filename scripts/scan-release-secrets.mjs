#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {lstat,readFile,readdir,realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const rootDirectory=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const skippedDirectories=new Set(['.git','node_modules','.next','.turbo','.vercel','coverage','dist','build','out','.gradle','Pods']);
const rules=[
 ['supabase_secret_key',/\bsb_secret_[A-Za-z0-9_-]{20,}\b/g],
 ['google_api_key',/\bAIza[A-Za-z0-9_-]{35}\b/g],
 ['openai_anthropic_key',/\bsk-(?:proj-|ant-api\d+-)?[A-Za-z0-9_-]{32,}\b/g],
 ['github_token',/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/g],
 ['slack_token',/\bxox[baprs]-[A-Za-z0-9-]{24,}\b/g],
 ['aws_access_key',/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
 ['private_key',/-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/g],
 ['database_credentials',/\b(?:postgres(?:ql)?|mongodb(?:\+srv)?|mysql|rediss?):\/\/[^\s/:]+:[^\s/@]+@[^\s]+/g],
 ['credential_literal',/\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|service[_-]?role[_-]?key|password|secret)[ \t]*[:=][ \t]*["']([^"'\r\n]{24,})["']/gi],
 ['jwt',/\beyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g],
];
function sensitiveFilename(relative){
 const name=path.basename(relative).toLowerCase();
 if(/^\.env(?:\.|$)/.test(name)&&!/^\.env\.(?:example|sample|template)$/.test(name))return true;
 return /\.(?:jks|keystore|p12|pfx|p8|key)$/.test(name)||/^(?:id_rsa|id_dsa|id_ecdsa|id_ed25519|\.netrc|\.pypirc)$/.test(name)||/(?:service[-_]?account|credentials)[-_]?[^/]*\.json$/.test(name);
}
function syntheticAuthFixture(relative,source,match,rule){
 // Only this exact negative test is exempt. Identical material in application
 // code, another test, or another position still fails the scan.
 if(relative!=='tests/security/auth-local.test.mjs'||rule!=='supabase_secret_key'||match[0]!==('sb_'+'secret_'+'0123456789abcdefghijklmnopqrstuv'))return false;
 const start=source.lastIndexOf("test('public configuration rejects missing, placeholder, malformed and privileged keys'",match.index);
 const next=source.indexOf('\ntest(',start+1);
 return start>=0&&(next<0||match.index<next)&&source.slice(start,next<0?undefined:next).includes('assert.throws');
}
function candidateValue(match,rule){return rule==='credential_literal'?match[1]:match[0];}
function placeholder(value){return /^(?:your_|replace_|example_|placeholder|fixture_|test_|process\.)/i.test(value)||/\$\{|\b(?:undefined|null)\b/.test(value);}
function classifiedRule(match,rule){
 if(rule==='jwt'){
  try{const claims=JSON.parse(Buffer.from(match[0].split('.')[1],'base64url').toString('utf8'));return ['service_role','supabase_admin'].includes(claims.role)?'privileged_jwt':null;}catch{return null;}
 }
 if(rule==='credential_literal'&&placeholder(candidateValue(match,rule)))return null;
 return rule;
}
async function candidates(root){
 try{
  const top=execFileSync('git',['-C',root,'rev-parse','--show-toplevel'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  if(path.resolve(top)!==root)throw Error('Release root is not the Git root.');
  return {source:'git-index-and-unignored-files',paths:[...new Set(execFileSync('git',['-C',root,'ls-files','-z','--cached','--others','--exclude-standard'],{encoding:'utf8',stdio:['ignore','pipe','ignore'],maxBuffer:32*1024*1024}).split('\0').filter(Boolean))]};}
 catch{
  const paths=[];
  async function walk(directory,prefix=''){
   for(const entry of await readdir(directory,{withFileTypes:true})){
    if(entry.isDirectory()){if(!skippedDirectories.has(entry.name))await walk(path.join(directory,entry.name),prefix+entry.name+'/');}
    else paths.push(prefix+entry.name);
   }
  }
  await walk(root);return {source:'release-tree-without-git',paths};
 }
}
export async function scanRelease({root=rootDirectory,maxBytes=8*1024*1024}={}){
 root=await realpath(path.resolve(root));
 const listed=await candidates(root),findings=[],counts={filesConsidered:0,textFilesScanned:0,skippedBinary:0,skippedGenerated:0,skippedSymlinks:0,skippedOversize:0,missingFiles:0,readErrors:0,syntheticFixtures:0};
 for(const relative of listed.paths){
  if(relative.split('/').some(part=>skippedDirectories.has(part))){counts.skippedGenerated++;continue;}
  const filename=path.resolve(root,relative);if(!filename.startsWith(root+path.sep)){counts.readErrors++;continue;}
  counts.filesConsidered++;
  if(sensitiveFilename(relative))findings.push({rule:'sensitive_release_filename',file:relative,line:null});
  let bytes;
  try{
   const info=await lstat(filename);
   if(info.isSymbolicLink()){counts.skippedSymlinks++;continue;}
   if(!info.isFile())continue;
   if(info.size>maxBytes){counts.skippedOversize++;continue;}
   bytes=await readFile(filename);
  }catch(error){if(error.code==='ENOENT')counts.missingFiles++;else counts.readErrors++;continue;}
  if(bytes.includes(0)){counts.skippedBinary++;continue;}
  let source;try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{counts.skippedBinary++;continue;}
  counts.textFilesScanned++;
  for(const [rule,pattern] of rules){
   pattern.lastIndex=0;
   for(const match of source.matchAll(pattern)){
    if(syntheticAuthFixture(relative,source,match,rule)){counts.syntheticFixtures++;continue;}
    const classified=classifiedRule(match,rule);if(!classified)continue;
    findings.push({rule:classified,file:relative,line:source.slice(0,match.index).split('\n').length});
   }
  }
 }
 const byRule={};for(const finding of findings)byRule[finding.rule]=(byRule[finding.rule]??0)+1;
 const incomplete=counts.readErrors>0||counts.skippedOversize>0||counts.skippedSymlinks>0;
 return {status:findings.length?'FAIL':incomplete?'BLOCKED':'PASS',source:listed.source,counts,findingsCount:findings.length,findingsByRule:byRule,findings};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{
  const at=process.argv.indexOf('--root'),root=at<0?rootDirectory:process.argv[at+1];
  if(!root)throw Error('Root argument is required.');
  const {findings,...report}=await scanRelease({root});
  // Never print matched values. Paths/line numbers are opt-in for local triage.
  console.log(JSON.stringify({...report,...(process.argv.includes('--details')?{findings}:{})},null,2));
  process.exitCode=report.status==='PASS'?0:report.status==='FAIL'?1:2;
 }catch{console.error(JSON.stringify({status:'BLOCKED',reason:'Release files could not be scanned.'}));process.exitCode=2;}
}
