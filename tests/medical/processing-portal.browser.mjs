// Uses a disposable, exact-commit checkout with a loopback-only preview and fresh browser contexts.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdirSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';

const {chromium}=createRequire(import.meta.url)('playwright-core');
const origin='http://127.0.0.1:3000';
const ordersPage='/medical/customer?view=orders';
const stages=['আবেদন সম্পন্ন','মেডিকেল প্রক্রিয়াধীন','ফলাফলের অপেক্ষায়','ফলাফল প্রকাশিত'];
const output=process.env.MEDICAL_BROWSER_EVIDENCE;
assert.match(realpathSync(process.cwd()),/\/pl-s27-[^/]+\/browser-tree$/);
if(output)mkdirSync(output,{recursive:true});
const evidence={source:'real local HTTP',synthetic:true,checks:[],layouts:[]};

async function newPage(browser) {
  const context=await browser.newContext({locale:'bn-BD',viewport:{width:390,height:844}});
  await context.route(/^(?:https?|wss?):\/\/(?!127\.0\.0\.1:3000(?:\/|$))/,r=>r.abort());
  await context.routeWebSocket(/webpack-hmr/,socket=>socket.onMessage(()=>{}));
  const page=await context.newPage();page.setDefaultTimeout(16000);return page;
}
async function api(page,queryOrBody,code=200) {
  const url=origin+'/api/medical/customer';
  const get=typeof queryOrBody==='string';
  const res=await page.request.fetch(url+(get?'?'+queryOrBody:''),{
    method:get?'GET':'POST',headers:{Origin:origin,'Sec-Fetch-Site':'same-origin'},...(get?{}:{data:queryOrBody}),
  });
  const body=await res.json().catch(()=>null);
  assert.equal(res.status(),code,(get?queryOrBody.split('&')[0]:queryOrBody.action)+' '+body?.error);
  assert.match(res.headers()['cache-control']??'',/no-store/i);
  return body;
}
async function createOwnOrder(page) {
  await api(page,{action:'start'});const {catalog}=await api(page,'view=catalog');
  const {order}=await api(page,{action:'create',idempotencyKey:randomUUID(),input:{name:'নমুনা গ্রাহক',mobile:'01000000000',
    division:'ঢাকা',district:'ঢাকা',locality:'সাভার',service:'center_visit',paymentChoice:'pay_later',priceVersion:catalog.version,termsAccepted:true}});
  return order;
}
async function layout(page,label) {
  for(const width of [320,390,768,1280]){
    await page.setViewportSize({width,height:844});
    const result=await page.evaluate(()=>({viewport:innerWidth,content:document.documentElement.scrollWidth,
      language:document.querySelector('main')?.lang,unlabelled:[...document.querySelectorAll('main input,main select')].filter(el=>el.offsetWidth&&!el.labels?.length).length}));
    assert.equal(result.language,'bn');assert.ok(result.content<=result.viewport,label+' overflow '+width);assert.equal(result.unlabelled,0);
    evidence.layouts.push({label,width});
  }
  await page.setViewportSize({width:390,height:844});
  if(output)await page.screenshot({path:join(output,label+'.png'),fullPage:true,animations:'disabled'});
}

async function run() {
  const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true,args:['--disable-background-networking']});
  try {
    const customer=await newPage(browser),other=await newPage(browser),guest=await newPage(browser);
    const order=await createOwnOrder(customer),foreign=await createOwnOrder(other);
    await customer.goto(origin+ordersPage);
    const main=customer.locator('main[lang="bn"]');
    await main.getByRole('heading',{name:'মেডিকেল অগ্রগতি',exact:true}).waitFor();
    const actual=main.getByRole('list',{name:'অর্ডারের মেডিকেল অগ্রগতি',exact:true});
    assert.equal(await actual.locator('[aria-current="step"]').count(),1);
    assert.ok((await actual.locator('[aria-current="step"]').innerText()).includes(stages[0]));
    for(const label of stages)assert.equal(await actual.getByText(label,{exact:true}).count(),1);
    assert.equal(await main.getByRole('button',{name:'নমুনা ফলাফল দেখুন',exact:true}).count(),0);
    await main.getByText(order.id,{exact:true}).waitFor();
    assert.equal(await main.getByText(foreign.id,{exact:true}).count(),0);
    // Keep existing customer money and document tracking reachable in the combined view.
    await main.getByText('পেমেন্ট অপেক্ষমাণ',{exact:true}).first().waitFor();
    await main.locator('dt').filter({hasText:/^নথি সংগ্রহ$/}).waitFor();
    const finance=main.getByRole('link',{name:'আমার পেমেন্ট ও রসিদ',exact:true});
    assert.equal(await finance.getAttribute('href'),'/medical/finance/customer');
    const support=main.getByRole('link',{name:'অফিসিয়াল WhatsApp সহায়তা',exact:true});
    assert.equal(await support.getAttribute('href'),'https://wa.me/8801321586501');
    assert.ok(await support.getAttribute('referrerpolicy')==='no-referrer' || (await support.getAttribute('rel')??'').split(/\s+/).includes('noreferrer'));
    await main.getByRole('region',{name:'আমার অর্ডার',exact:true}).getByRole('button',{name:'সাহায্য নিন',exact:true}).waitFor();
    await layout(customer,'ordinary-order');
    evidence.checks.push('Owned ordinary order remains at application completed; all four labels present; payment, documents and existing support retained',
      'Official WhatsApp destination and no-referrer verified from markup without opening or sending');
    await main.getByRole('button',{name:'চার ধাপের নমুনা দেখুন',exact:true}).click();
    const select=main.getByLabel('নমুনার ধাপ');
    const values=['application_completed','processing','awaiting_result','result_published'];
    assert.deepEqual(await select.locator('option').evaluateAll(options=>options.map(o=>({id:o.value,label:o.textContent.trim()}))),values.map((id,k)=>({id,label:stages[k]})));
    for(const [i,value] of values.entries()) {
      await select.selectOption(value);
      const sampleSteps=main.getByRole('list',{name:'নমুনা মেডিকেল অগ্রগতি',exact:true});
      assert.equal(await sampleSteps.locator('[aria-current="step"]').innerText(),stages[i]);
      const result=main.getByRole('button',{name:'নমুনা ফলাফল দেখুন',exact:true});
      if(i<3) assert.equal(await result.count(),0);
      else {
        const response=customer.waitForResponse(r=>r.url().includes('/api/medical/customer?')&&new URL(r.url()).searchParams.get('view')==='result'&&r.request().method()==='GET');
        await result.click();
        const received=await response;assert.equal(received.status(),200);
        const query=new URL(received.url()).searchParams;assert.equal(query.get('id'),order.id);assert.equal(query.get('sample'),'published');
        await main.getByRole('heading',{name:'নমুনা ফলাফল',exact:true}).waitFor();
        await layout(customer,'published-example');
      }
      assert.ok((await actual.locator('[aria-current="step"]').innerText()).includes(stages[0]));
    }
    evidence.checks.push('All four sample stages selectable; published-only safe preview fetched for the owner; sample leaves the actual order at stage one');
    const resultQuery=(id,sample)=>'view=result&id='+encodeURIComponent(id)+(sample?'&sample='+sample:'');
    const positive=await api(customer,resultQuery(order.id,'published'));
    assert.deepEqual(positive,{result:{kind:'synthetic',orderId:order.id}});
    for(const [page,id,sample,code] of [[customer,order.id,null,404],[customer,order.id,'private',404],
      [guest,order.id,'published',401],[other,order.id,'published',404],[customer,foreign.id,'published',404]]) {
      const denied=await api(page,resultQuery(id,sample),code);assert.deepEqual(Object.keys(denied),['error']);
    }
    for (const malformed of [resultQuery(order.id,'published')+'&sample=private',resultQuery(order.id,'published')+'&id='+foreign.id,
      resultQuery(order.id,'published')+'&role=master']) {
      assert.deepEqual(Object.keys(await api(customer,malformed,400)),['error']);
    }
    await select.selectOption('processing');
    assert.equal(await main.getByRole('heading',{name:'নমুনা ফলাফল',exact:true}).count(),0);
    await api(customer,{action:'end'});
    await api(customer,resultQuery(order.id,'published'),401);
    await customer.reload();
    assert.equal(await customer.getByRole('heading',{name:'নমুনা ফলাফল',exact:true}).count(),0);
    evidence.checks.push('Private, no-evidence, anonymous, wrong-owner and revoked-session reads denied; success and denials return no-store',
      'Switching away from published stage removes preview; signing out and reopening does not restore it');
    if(output)writeFileSync(join(output,'browser-results.json'),JSON.stringify(evidence,null,2)+'\n');
    console.log(JSON.stringify(evidence));
  } finally {await browser.close();}
}
await run();
