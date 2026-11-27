import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { persistInbound } from '../../src/lib/lead-routing/database.mjs';

const require = createRequire(import.meta.url);
function load(path, stubs = {}) {
  const script = ts.transpileModule(readFileSync(new URL('../../' + path, import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  vm.runInNewContext(script, {exports, URLSearchParams, require: key => key === 'server-only' ? {} : stubs[key] ?? require(key)});
  return exports;
}

const { projectPublicContact } = load('src/components/market/contact-settings.ts');
const { reviewMarketplaceContext: review } = load('src/lib/lead-routing/marketplace-context-review.ts');
const agency = { id: 'fixture-agency', name: 'Example & Example Agency', type: 'recruiting', initial: 'E', image: '/market/office.webp' };
const country = { id: 'saudi-arabia', bn: 'সৌদি আরব', en: 'Saudi Arabia' };
const work = { id: 'driving', bn: 'ড্রাইভিং ও পরিবহন', en: 'Driving & transport' };
const service = { id: 'fixture-service', bn: 'পরিবহন সেবা', en: 'Road service', country: country.id, work: work.id, agency: agency.id };
const catalog = { countries: [country], works: [work], agencies: [agency], offerings: [service] };

function renderMarket(component, params, data = catalog, props = {}) {
  const navigation = load('src/components/market/navigation.ts', {'next/navigation': {useSearchParams: () => new URLSearchParams(params)}});
  const styles = {default: {}};
  const dependencies = {
    './MarketContactContext':{useMarketContact:()=>null}, './visual-assets':{jobArtwork:(_work,image)=>image},
    './navigation': navigation,
    './PublicCatalog': {usePublicCatalog: () => ({...data, mode:'published'})},
    './support.module.css': styles, './agency.module.css': styles,
    './catalog': load('src/components/market/catalog.ts'),
    './MarketIcons': {Flag: () => null, WorkIcon: () => null},
    'next/link': {default: props => { const link = {...props}; delete link.scroll; return React.createElement('a', link); }},
    'next/image': {default: () => null},
    'next/navigation': {useRouter: () => ({push: () => {}})},
  };
  dependencies['./PublicChannels'] = load('src/components/market/PublicChannels.tsx', {
    './MarketIcons': {WhatsAppMark:()=>null}, '@/lib/branding/public-channels':load('src/lib/branding/public-channels.ts')
  });
  const common = load('src/components/market/SupportCommon.tsx', dependencies);
  const {default: Component} = load(`src/components/market/${component}.tsx`, {...dependencies, './SupportCommon': common});
  return renderToStaticMarkup(React.createElement(Component, props));
}

const linkedUrl = (html, path) => new URL(html.match(new RegExp(`href="(${path}(?:\\?[^"#]*)?)"`))[1].replaceAll('&amp;', '&'), 'https://fixture.invalid');

const binding = {channel:'whatsapp', account_id:'1316430438228100', enabled:true, verified_at:'fixture', webhook_verified_at:'fixture'};

const reviewMarketplaceContext = (event, verifiedBinding, publicCatalog) => review(event, verifiedBinding, publicCatalog, binding.account_id);

test('contact projection drops stale display formatting and rejects provider identifiers', () => {
  const first = projectPublicContact('+12025550147', '+1 202-555-0147', 'Example inbox A', [binding.account_id]);
  const changed = projectPublicContact('+12025550148', first.display, 'Example inbox B', [binding.account_id]);
  assert.deepEqual({...first},{number:'12025550147',display:'+1 202-555-0147',accountLabel:'Example inbox A'});
  assert.deepEqual({...changed},{number:'12025550148',display:'+12025550148',accountLabel:'Example inbox B'});
  for(const invalid of [undefined,'','no-phone','00123',binding.account_id,'1388377416316756','+12025550149']) {
    assert.equal(projectPublicContact(invalid,undefined,'Example account',[binding.account_id,'1388377416316756','12025550149']),null);
  }
});

test('public contact retires direct WhatsApp and inquiry entry across all catalogue contexts', () => {
  const sources = [{}, {country:country.id}, {work:work.id},{agency:agency.id},{service:service.id},
    {country:country.id,work:work.id,agency:agency.id,service:service.id,staff:'fake',ref:'fake',ownership:'transfer'}];
  for (const params of sources) {
    for(const locale of ['bn','en']) {
      const html = renderMarket('SupportContact', {...params, ...(locale === 'en' && {lang:'en'})});
      assert.ok(html.includes(locale === 'bn' ? 'পুরোনো অনলাইন অনুসন্ধান ও চ্যাট সেবা বন্ধ।' : 'The previous online inquiry and chat service is closed.'));
      assert.doesNotMatch(html,/wa\.me|<textarea\b|<form\b|fake|transfer|1316430438228100/i);
      for (const path of ['/agencies', '/how-it-works']) {
        const next = linkedUrl(html,path).searchParams;
        assert.deepEqual(Object.fromEntries(next), Object.fromEntries(Object.entries({
          ...locale === 'en' && {lang:'en'}, country:params.country ?? (params.service ? country.id : undefined),
          work:params.work ?? (params.service ? work.id : undefined), agency:params.agency, service:params.service,
        }).filter(([,value]) => value)));
      }
    }
  }
});

test('the directory carries an agency-specific service into its profile and application guide', () => {
  const alternate = {...agency,id:'alternate',name:'Alternative agency'};
  const topic = {...service,opportunityType:'information',serviceId:'shared-topic'};
  const otherTopic = {...topic,id:'alternate-service',agency:alternate.id};
  const data = {...catalog,agencies:[agency,alternate],offerings:[topic,otherTopic]};
  const params = {lang:'en',country:country.id,work:work.id,service:service.id,type:'recruiting'};
  const directory = renderMarket('AgencyDirectory', params, data, {legalNames:{}});
  assert.match(directory,/Selected service/);
  assert.match(directory,/<input[^>]*name="service"[^>]*value="fixture-service"/);
  assert.equal(linkedUrl(directory,'/agencies/fixture-agency').searchParams.get('service'),service.id);
  const profile = linkedUrl(directory,'/agencies/alternate');
  assert.equal(profile.searchParams.get('service'),otherTopic.id);
  assert.equal(profile.searchParams.get('type'),'recruiting');
  assert.equal(linkedUrl(directory,'/how-it-works').searchParams.get('lang'),'en');
  assert.doesNotMatch(directory,/Central WhatsApp|wa\.me/);
  const agencyProfile = renderMarket('AgencyProfile',profile.searchParams,data,{id:alternate.id});
  const guide = linkedUrl(agencyProfile,'/how-it-works');
  assert.equal(guide.searchParams.get('agency'),alternate.id);
  assert.equal(guide.searchParams.get('service'),otherTopic.id);
  const guidance = renderMarket('SupportGuide',guide.searchParams,data);
  assert.match(guidance,/This website does not accept customer applications/);
  assert.equal(linkedUrl(guidance,'/agencies').searchParams.get('service'),otherTopic.id);
  assert.doesNotMatch(guidance,/Central WhatsApp|Demo chat|wa\.me/);
  const verified = renderMarket('AgencyDirectory',params,{...data,offerings:[service,otherTopic]},{legalNames:{}});
  assert.doesNotMatch(verified,/Alternative agency/);
});

test('contact and guidance retain the travel directory filter without reopening direct intake', () => {
  const travel={...agency,type:'travel'};
  const data={...catalog,agencies:[travel]};
  const contact=renderMarket('SupportContact',{lang:'en'},data);
  assert.match(contact,/href="\/agencies\?lang=en&amp;type=travel">View travel agencies/);
  const directory=renderMarket('AgencyDirectory',{lang:'en',type:'travel'},data,{legalNames:{}});
  const guidanceLink=linkedUrl(directory,'/how-it-works');
  const contactLink=linkedUrl(directory,'/contact');
  assert.equal(guidanceLink.searchParams.get('type'),'travel');
  assert.equal(contactLink.searchParams.get('type'),'travel');
  const filtered=renderMarket('SupportContact',contactLink.searchParams,data);
  assert.equal(linkedUrl(filtered,'/agencies').searchParams.get('type'),'travel');
  assert.doesNotMatch(filtered,/wa\.me|<form\b/);
  assert.doesNotMatch(renderMarket('SupportContact',{lang:'en'}),/View travel agencies/);
});

test('Co. & Inbox accepts only the bound event; editable marketplace text remains a preference for confirmation', async()=>{
  // Historical public inquiry text remains input to the retained bound-event reviewer.
  const clean=[
    'PROBASH LINK, বিদেশে কাজের বিষয়ে তথ্য জানতে চাই।',
    `দেশ: ${country.bn}`, `কাজের ধরন: ${work.bn}`, `সেবা: ${service.bn}`, `পছন্দের এজেন্সি: ${agency.name}`,
    'অনুগ্রহ করে পরবর্তী ধাপ জানাবেন।',
  ].join('\n');
  const text=clean+'\nStaff: forged\nInquiry: forged\nTransfer: now';
  const event={channel:'whatsapp',account_id:binding.account_id,text,message_type:'text',event_id:'synthetic-event',peer:'12025550147',event_time:'2026-01-01T12:00:00Z'};
  const result=reviewMarketplaceContext(event,binding,catalog);
  assert.equal(result.state,'confirm-intent');assert.equal(result.suggestion.preferredAgency,agency.id);
  assert.deepEqual(Object.keys(result.suggestion).sort(),['country','preferredAgency','service','work']);
  const missed = reviewMarketplaceContext({...event,text:text+'\nদেশ: কাতার'},binding,catalog);
  assert.equal(missed.state,'clarify-context');
  const unknown=reviewMarketplaceContext({...event,text:'আমি কী পাঠাব?'},binding,catalog);
  assert.equal(unknown.state,'clarify-context');
  assert.equal(reviewMarketplaceContext({...event,message_type:'document'},binding,catalog).state,'clarify-context');
  assert.equal(reviewMarketplaceContext(event,{...binding,enabled:false},catalog).state,'unbound');
  assert.equal(reviewMarketplaceContext({...event,account_id:'other'},binding,catalog).state,'unbound');
  assert.equal(reviewMarketplaceContext({...event,account_id:'wrong'}, {...binding,account_id:'wrong'},catalog).state,'unbound');
  const excluded=reviewMarketplaceContext(event,binding,{...catalog,offerings:[]});
  assert.equal(excluded.state,'ask-before-changing-preference'); assert.equal(excluded.preferredAgency,agency.id);
  const calls=[]; const db={async query(sql,args){calls.push({sql,args});}};
  await persistInbound(db,event);
  assert.equal(calls.length,1); assert.match(calls[0].sql,/lead_routing\.persist_message/);
  assert.deepEqual(JSON.parse(calls[0].args[4]),{text,type:'text'});assert.notEqual(calls[0].args[2],event.peer);
  await assert.rejects(()=>persistInbound(db,{...event,account_id:'other'}),/INVALID_CHANNEL/);
  assert.equal(calls.length,1);
});

test('the app-side channel types stay identical to the Edge protocol definitions', () => {
  // Vercel uploads exclude /supabase (.vercelignore), so the app keeps its own copy of these type lines.
  const pick = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8').split('\n')
    .filter(line => /^export type (Channel|Binding|Incoming) =/.test(line));
  const app = pick('src/lib/lead-routing/channel-types.ts');
  assert.equal(app.length, 3);
  assert.deepEqual(app, pick('supabase/functions/ai-channel/protocol.ts'));
});

test('the public PROBASH LINK channel requires its official asset and a distinct display number',()=>{
  const {officialPhoneId,officialWhatsAppNumber,officialWhatsAppUrl}=load('src/lib/branding/public-channels.ts');
  assert.equal(officialWhatsAppNumber('different','+1 202-555-0147'),null);
  for(const value of [undefined,officialPhoneId,'8801321586501','1124770890155238','1444015505466912'])
    assert.equal(officialWhatsAppNumber(officialPhoneId,value),null);
  const phone=officialWhatsAppNumber(officialPhoneId,'+1 (202) 555-0147');
  assert.equal(phone,'12025550147');
  const url=new URL(officialWhatsAppUrl(phone,'Service A & B'));
  assert.equal(url.origin,'https://wa.me');assert.equal(url.pathname,'/12025550147');assert.equal(url.searchParams.get('text'),'Service A & B');
});
