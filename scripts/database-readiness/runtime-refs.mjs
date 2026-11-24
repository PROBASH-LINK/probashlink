import ts from 'typescript';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';

// Cross-check concrete runtime references with SQL contracts, including string constants
// supplied to a shared wrapper. Keep dynamic calls visible for manual destination review.
const root=fileURLToPath(new URL('../../',import.meta.url));
const [catalogFile,output]=process.argv.slice(2);
function changed(start,end){return execFileSync('git',['diff','--name-only',start,end,'--','src'],{cwd:root}).toString().trim().split('\n');}

if(!catalogFile||!output)throw Error('Usage: node runtime-refs.mjs <public-function-name-catalog.json> <output.json>');
function tracked(where){return execFileSync('git',['ls-files','-z','--',where],{cwd:root,maxBuffer:16*1024*1024}).toString().split('\0').filter(Boolean);}
const known=new Map();
const add=(map,key,value)=>{const set=map.get(key)??new Set();set.add(value);map.set(key,set);};
const live=new Set(JSON.parse(readFileSync(catalogFile,'utf8')).map(row=>row.name));
for(const path of tracked('supabase').filter(x=>x.endsWith('.sql')&&!/rollbacks?\//.test(x))){
  const sql=readFileSync(resolve(root,path),'utf8');
  for(const m of sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+public\.([a-z_][a-z_0-9]*)\s*\(/gi))add(known,m[1],path);
}
const direct=new Map(),strings=new Map(),dynamic=[],wrapperOperations=[];
const sqlName=/^[a-z][a-z0-9_]*_[a-z0-9_]+$/;
const projectPrefix=/^(?:app_|company_|master_|s1[1-8]_|routing_|probashlink_)/;
for(const path of tracked('src').filter(x=>/\.[jt]sx?$/.test(x))){
  const file=ts.createSourceFile(path,readFileSync(resolve(root,path),'utf8'),ts.ScriptTarget.Latest,true,path.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  function visit(node){
    const loc=()=>path+':'+(file.getLineAndCharacterOfPosition(node.getStart(file)).line+1);
    if(ts.isStringLiteralLike(node)&&sqlName.test(node.text)&&(known.has(node.text)||live.has(node.text)))add(strings,node.text,loc());
    if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)&&node.expression.name.text==='rpc'){
      const name=node.arguments[0];
      if(name&&ts.isStringLiteralLike(name)){
        if(known.has(name.text)||live.has(name.text)||projectPrefix.test(name.text))add(direct,name.text,loc());
        else wrapperOperations.push({operation:name.text,location:loc()});
      }
      else dynamic.push(loc());
    }
    ts.forEachChild(node,visit);
  }
  visit(file);
}
const batchPaths=new Set([...changed('0f2257b7','6270e1c3'),...changed('e0418013^','e72b3012'),...changed('967358a6','117764d1')]);
const touchesBatch=loc=>batchPaths.has(loc.slice(0,loc.lastIndexOf(':')));
const entries=[...new Set([...direct.keys(),...strings.keys()])].sort().filter(n=>/^[a-z][a-z0-9_]+$/.test(n)).map(name=>({
 name,batchConsumer:[...(direct.get(name)??[]),...(strings.get(name)??[])].some(touchesBatch),directCalls:[...(direct.get(name)??[])],literalReferences:[...(strings.get(name)??[])],
 sqlDefinitions:[...(known.get(name)??[])].sort(),centralHasName:live.has(name)
}));
writeFileSync(output,JSON.stringify({source:relative(process.cwd(),root)||'.',entries,dynamicCallSites:dynamic,wrapperOperations},null,2)+'\n');
console.log(entries.length+' concrete names; '+dynamic.length+' dynamic RPC call sites require scope-aware review.');
