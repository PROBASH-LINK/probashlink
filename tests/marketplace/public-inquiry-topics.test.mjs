import {strict as assert} from 'node:assert';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as react from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
import * as icons from 'lucide-react';
function load(filename,deps={}) {
  const source=readFileSync(new URL('../../src/components/market/'+filename,import.meta.url),'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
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
// Owner, 26 Nov 2026: Malaysia and the UAE are hidden destinations; the fixture uses an approved one.
const row={serviceId:'info-saudi-factory-worker',country:'saudi-arabia',work:'factory-worker',opportunityType:'information',bn:'কারখানা কর্মী',en:'Factory worker',privateRate:'internal'};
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
test('records for hidden destinations are skipped without making the catalogue unavailable',()=>{
  const parsed=server.centralDirectory({agencies,offerings:[{...row,agency:'alislah'},{...row,serviceId:'info-malaysia-factory-worker',country:'malaysia',agency:'mahmuda'},{...row,serviceId:'info-uae-driver',country:'uae',agency:'alislah'}]});
  assert.deepEqual(parsed.offerings.map(offer=>offer.country),['saudi-arabia']);
  assert.equal(catalog.countries.some(country=>['malaysia','uae'].includes(country.id)),false);
  assert.throws(()=>server.centralDirectory({agencies,offerings:[{...row,agency:'alislah',country:'atlantis'}]}));
});
test('a previously published agency-specific service keeps its stable public ID and normal agency context',()=>{
  const parsed=server.centralDirectory({agencies,offerings:[{...row,agency:'alislah',work:'driving',opportunityType:undefined}]});
  const offer=parsed.offerings[0];assert.equal(offer.id,row.serviceId+'~alislah');assert.equal(catalog.offerContext(offer).agency,'alislah');
});

test('a travel organization can publish a reviewed service category outside the legacy job list',()=>{
  const agency={id:'travel-fixture',name:'Travel fixture',registration:'',type:'travel'};
  const service={agency:agency.id,serviceId:'fixture-tickets',country:'malaysia',work:'air-ticketing',
    opportunityType:'verified_service',bn:'বিমান টিকিট',en:'Air ticketing'};
  const parsed=server.centralDirectory({agencies:[agency],offerings:[service]});
  const offer=parsed.offerings[0];
  assert.equal(catalog.catalogWorkOptions(parsed.offerings)[0].en,service.en);
  assert.equal(catalog.offerContext(offer).agency,agency.id);
  assert.throws(()=>server.centralDirectory({agencies:[agency],offerings:[{...service,work:'../invalid'}]}));
});

test('the work list renders new published topics once and handles an empty Central catalogue',()=>{
  const params=new URLSearchParams();
  const market={t:(_bn,en)=>en,lang:'en',params,href:(path,values={})=>{
    const query=new URLSearchParams();
    for(const [key,value] of Object.entries(values))if(value)query.set(key,value);
    return query.size ? path+'?'+query : path;
  }};
  const platform={react,'react/jsx-runtime':jsxRuntime,'lucide-react':icons,'./catalog':catalog,
    './navigation':{useMarket:()=>market},'./discovery.module.css':{default:{}},
    'next/image':{default:()=>null},'next/link':{default:({children,href})=>react.createElement('a',{href},children)}};
  const publicCatalog=load('PublicCatalog.tsx',{...platform,'./PublicNavbarContext':load('PublicNavbarContext.tsx',platform)});
  const viewDeps={...platform,'./PublicCatalog':publicCatalog,'./MarketIcons':load('MarketIcons.tsx',platform)};
  const Jobs=load('DiscoveryJobs.tsx',{...viewDeps,'./DiscoveryShared':load('DiscoveryShared.tsx',viewDeps)}).default;
  const render=(offerings)=>renderToStaticMarkup(react.createElement(publicCatalog.PublicCatalogProvider,
    {catalog:server.centralDirectory({agencies,offerings})},react.createElement(Jobs)));
  const available=render(agencies.map(a=>({...row,agency:a.id})));
  assert.match(available,/aria-label="Factory worker"/);
  assert.match(available,/1 topic</);
  assert.equal((available.match(/<article/g)||[]).length,1);
  assert.doesNotMatch(available,/agency=|aria-label="Driving"/);
  const empty=render([]);
  assert.match(empty,/0 topics</);
  assert.match(empty,/No services match this selection/);
  assert.doesNotMatch(empty,/<article|aria-label="Driving"/);
  const travel={id:'travel-fixture',name:'Travel fixture',registration:'',type:'travel'};
  const air={...row,agency:travel.id,serviceId:'fixture-ticketing',work:'air-ticketing',opportunityType:'verified_service',bn:'বিমান টিকিট',en:'Air ticketing'};
  const mixed=server.centralDirectory({agencies:[...agencies,travel],offerings:[{...row,agency:'alislah'},air]});
  params.set('type','travel');
  const filtered=renderToStaticMarkup(react.createElement(publicCatalog.PublicCatalogProvider,{catalog:mixed},react.createElement(Jobs)));
  assert.match(filtered,/Published travel services/);
  assert.match(filtered,/aria-label="Air ticketing"/);
  assert.doesNotMatch(filtered,/alislah|aria-label="Factory worker"/);
  const demo=renderToStaticMarkup(react.createElement(publicCatalog.PublicCatalogProvider,
    {catalog:{...mixed,mode:'demo'}},react.createElement(Jobs)));
  assert.match(demo,/Travel service examples/);
  assert.doesNotMatch(demo,/Published travel services/);
  const Detail=load('DiscoveryService.tsx',{...viewDeps,'./DiscoveryShared':load('DiscoveryShared.tsx',viewDeps)}).default;
  const details=renderToStaticMarkup(react.createElement(publicCatalog.PublicCatalogProvider,{catalog:mixed},
    react.createElement(Detail,{offer:mixed.offerings[1]})));
  assert.match(details,/About the service/);
  assert.match(details,/\/agencies\/travel-fixture\?[^"#]+type=travel/);
  assert.doesNotMatch(details,/Skills &amp; experience|Factory worker/);
});
