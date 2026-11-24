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
const agency = { id: 'fixture-agency', name: 'Example & Example Agency' };
const country = { id: 'saudi-arabia', bn: 'সৌদি আরব', en: 'Saudi Arabia' };
const work = { id: 'driving', bn: 'ড্রাইভিং ও পরিবহন', en: 'Driving & transport' };
const service = { id: 'fixture-service', bn: 'পরিবহন সেবা', en: 'Road service', country: country.id, work: work.id, agency: agency.id };
const catalog = { countries: [country], works: [work], agencies: [agency], offerings: [service] };

function renderReview(contact, params = { service: service.id }, lang = 'bn') {
  const navigation = {useMarket: () => ({t: (bn,en) => lang === 'bn' ? bn : en, href: path => path, lang, params: new URLSearchParams(params)})};
  const {default: Contact} = load('src/components/market/SupportContact.tsx', {
    './catalog': {...catalog, matchesOffering: (row, values) => Object.entries(values).every(([key, value]) => !value || row[key] === value)},
    './PublicCatalog': {usePublicCatalog: () => ({...catalog, central:false})},
    './MarketplaceInquiryForm': load('src/components/market/MarketplaceInquiryForm.tsx', {'./navigation':navigation}),
    './MarketContactContext': {useMarketContact: () => contact},
    './navigation': navigation,
    './SupportCommon': {PreviewLabel: () => null, SupportCrumb: () => null},
    './MarketIcons': {WhatsAppMark: () => null},
    './support.module.css': {default: {}},
    'next/link': { default: props => React.createElement('a', props) },
  });
  return renderToStaticMarkup(React.createElement(Contact));
}

const binding = {channel:'whatsapp', account_id:'1316430438228100', enabled:true, verified_at:'fixture', webhook_verified_at:'fixture'};

const reviewMarketplaceContext = (event, verifiedBinding, publicCatalog) => review(event, verifiedBinding, publicCatalog, binding.account_id);

test('the retired public contact page directs all contexts to the agency directory in the selected language', () => {
  const first = projectPublicContact('+12025550147', '+1 202-555-0147', 'Example inbox A', [binding.account_id]);
  const changed = projectPublicContact('+12025550148', first.display, 'Example inbox B', [binding.account_id]);
  assert.equal(changed.display,'+12025550148');
  for(const invalid of [undefined,'','no-phone','00123','1316430438228100','1388377416316756','+12025550149']) {
    assert.equal(projectPublicContact(invalid,undefined,'Example account',[binding.account_id,'1388377416316756','12025550149']),null);
  }
  const sources = [{}, {country:country.id}, {work:work.id}, {agency:agency.id}, {service:service.id},
    {country:country.id,work:work.id,agency:agency.id,service:service.id,staff:'fake',ref:'fake',ownership:'transfer'}];
  for (const params of sources) {
    for(const locale of ['bn','en']) {
      for(const settings of [first,changed,null]) {
        const html=renderReview(settings,params,locale);
        assert.ok(html.includes(locale==='bn'?'পুরোনো অনলাইন অনুসন্ধান ও চ্যাট সেবা বন্ধ।':'The previous online inquiry and chat service is closed.'));
        assert.ok(html.includes(locale==='bn'?'এজেন্সিগুলো দেখুন':'View agencies'));
        assert.deepEqual([...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map(match=>match[1]),['/agencies']);
        assert.doesNotMatch(html,/wa[.]me|textarea|<form|Example inbox|1202555014|fake|1316430438228100/);
      }
    }
  }
});

test('Co. & Inbox accepts only the bound event; editable marketplace text remains a preference for confirmation', async()=>{
  // Customers may still have a previously shared contact message after the public form was retired.
  const clean=['PROBASH LINK','দেশ: '+country.bn,'কাজের ধরন: '+work.bn,'সেবা: '+service.bn,'পছন্দের এজেন্সি: '+agency.name].join('\n');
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
