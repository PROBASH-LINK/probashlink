import {strict as assert} from 'node:assert';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
function load(filename,deps={}) {
  const source=readFileSync(new URL('../../src/components/market/'+filename,import.meta.url),'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={}; vm.runInNewContext(js,{exports,require:name=>{
    if(name==='server-only')return {};
    if(!Object.hasOwn(deps,name))throw Error('Unexpected dependency '+name);
    return deps[name];
  }});return exports;
}
const catalog=load('catalog.ts');
const server=load('central-catalog.server.ts',{
  react:{cache:f=>f},'@/lib/security/owner-pilot':{},'@/lib/lead-routing/communication-mode':{},
  '@/lib/security/public-auth-config':{},'./catalog':catalog,'./public-catalog.server':{readPublicAgency:()=>({})},
});
const agencies=['alislah','mahmuda'].map(id=>({id,name:id,registration:'',type:'recruiting'}));
const row={serviceId:'info-malaysia-factory-worker',country:'malaysia',work:'factory-worker',opportunityType:'information',bn:'কারখানা কর্মী',en:'Factory worker',privateRate:'internal'};
test('country/work topics carry only their reviewed public labels, share one filter and retain explicit agency choice',()=>{
  const parsed=server.centralDirectory({agencies,offerings:agencies.map(a=>({...row,agency:a.id}))});
  assert.equal(parsed.offerings.length,2);
  const works=catalog.catalogWorkOptions(parsed.offerings);
  assert.equal(works.length,1);assert.equal(works[0].en,'Factory worker');assert.equal(works[0].bn,'কারখানা কর্মী');
  assert.equal(JSON.stringify(parsed).includes('internal'),false);
  assert.equal(catalog.offerContext(parsed.offerings[0]).agency,undefined);
  assert.equal(catalog.offerContext(parsed.offerings[1],'mahmuda').agency,'mahmuda');
  assert.throws(()=>server.centralDirectory({agencies,offerings:[{...row,agency:'other'}]}));
  assert.throws(()=>server.centralDirectory({agencies,offerings:[{...row,agency:'alislah',opportunityType:'other'}]}));
});
test('a previously published agency-specific service keeps its stable public ID and normal agency context',()=>{
  const parsed=server.centralDirectory({agencies,offerings:[{...row,agency:'alislah',work:'driving',opportunityType:undefined}]});
  const offer=parsed.offerings[0];assert.equal(offer.id,row.serviceId+'~alislah');assert.equal(catalog.offerContext(offer).agency,'alislah');
});
