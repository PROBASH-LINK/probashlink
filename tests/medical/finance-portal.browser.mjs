// Execute only in an isolated local browser-tree with its own synthetic database.
// The IPv4 preview must use PL_MEDICAL_LOCAL_DOCUMENT_FEE_MINOR=42500.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdirSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const origin='http://127.0.0.1:3000';
const output=process.env.MEDICAL_BROWSER_EVIDENCE;
assert.match(realpathSync(process.cwd()),/\/pl-s26-[^/]+\/browser-tree$/);
if(output)mkdirSync(output,{recursive:true});
const evidence={realLocalHttp:true,syntheticData:true,checks:[],layouts:[]};
async function context(browser,path) {
  const ctx=await browser.newContext({locale:'bn-BD',viewport:{width:390,height:844},permissions:['camera']});
  await ctx.route(/^(https?|wss?):\/\/(?!127\.0\.0\.1:3000(?:\/|$))/,r=>r.abort());
  await ctx.routeWebSocket(/webpack-hmr/,s=>s.onMessage(()=>{}));
  const p=await ctx.newPage();p.setDefaultTimeout(22000);await p.goto(origin+path);return p;
}
async function call(p,resource,value,status=200) {
  const get=typeof value==='string';
  const url=origin+'/api/medical/'+resource+(get?'?view='+value:'');
  const response=await p.request.fetch(url,{method:get?'GET':'POST',headers:{Origin:origin,'Sec-Fetch-Site':'same-origin'},
    ...(get?{}:{data:value})});
  const data=await response.json().catch(()=>null);
  assert.equal(response.status(),status,resource+' '+(value.action??value)+' '+data?.error);return data;
}
const mutate=(p,resource,action,values={})=>call(p,resource,{action,idempotencyKey:randomUUID(),...values});
const grant=(script,...roles)=>execFileSync(process.execPath,['--disable-warning=ExperimentalWarning','--disable-warning=MODULE_TYPELESS_PACKAGE_JSON','src/lib/medical/'+script,...roles],{encoding:'utf8'}).trim();
const button=(p,text)=>p.getByRole('button',{name:text,exact:true});
async function layout(p,scope) {
  for(const width of [320,390,768,1280]){
    await p.setViewportSize({width,height:844});const result=await p.evaluate(()=>({lang:document.querySelector('main')?.lang,
      width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
      unnamed:[...document.querySelectorAll('main input,main select')].filter(e=>e.offsetWidth&&!e.labels?.length).length}));
    assert.ok(result.scroll<=result.width,scope+' overflow at '+width);assert.equal(result.lang,'bn');assert.equal(result.unnamed,0);
    evidence.layouts.push({scope,width});
  }
  await p.setViewportSize({width:390,height:844});
  if(output)await p.screenshot({path:join(output,scope+'.png'),fullPage:true,animations:'disabled'});
}
async function order(p) {
  const {catalog}=await call(p,'customer','catalog');
  return (await mutate(p,'customer','create',{input:{name:'নমুনা গ্রাহক',mobile:'01000000000',division:'ঢাকা',district:'ঢাকা',
    locality:'সাভার',service:'center_visit',paymentChoice:'pay_later',priceVersion:catalog.version,termsAccepted:true}})).order;
}
async function operator(browser,role) {
  const p=await context(browser,'/medical/finance/'+(['manager','master'].includes(role)?role:'operations'));
  await p.getByLabel('অর্থ দায়িত্বের একবারের কোড').fill(grant('finance-session-invite.mjs',role));
  await button(p,'অর্থ বিভাগে প্রবেশ করুন').click();
  await p.getByRole('button',{name:'অর্থ সেশন শেষ করুন'}).waitFor();return p;
}
async function partnerAndReviewer(browser) {
  const m=await context(browser,'/medical/partners/manager'),p=await context(browser,'/medical/partners/dashboard');
  await call(m,'partner',{action:'manager',code:grant('partner-session-invite.mjs')});await call(p,'partner',{action:'start'});
  const {fixture}=await call(p,'partner','profile');const caps=['center_visit','document_collection'];
  const {profile}=await mutate(p,'partner','submit',{input:{...fixture,division:'Dhaka',district:'Dhaka',upazila:'সাভার',localArea:'নমুনা সেবা এলাকা',
    coverageDistricts:['Dhaka'],documents:{license:true,photo:true},termsVersion:'medical-partner-local-1',consent:true,requestedCapabilities:caps}});
  const expiresOn=new Date(Date.now()+90*86400000).toISOString().slice(0,10);
  for(const [action,reason,extra] of [['begin_review','review_started'],['verify_identity','fixture_identity_checked'],
    ['verify_license','fixture_license_checked',{expiresOn}],['verify_capabilities','fixture_service_evidence',{capabilities:caps,evidenceKinds:caps}],
    ['verify','verification_complete'],['approve','operations_approved']]){
    await mutate(m,'partner','review',{id:profile.id,review:{action,reason,...extra}});
  }
  await mutate(p,'partner','availability',{id:profile.id,availability:{available:true,capacity:3,opens:'00:00',closes:'24:00'}});
  await call(p,'partner',{action:'assignment_access'});await call(m,'partner',{action:'assignment_access'});
  return {p,m};
}
async function completeDocuments(p,m,id) {
  await mutate(m,'assignment','run');
  const {assignments}=await call(p,'assignment','partner');
  const {offerId}=assignments.find(a=>a.orderId===id)??{};assert.ok(offerId,'confirmed task belongs to tested partner');
  await mutate(p,'assignment','respond',{offerId,decision:'confirm',reason:'partner_confirmed'});
  await call(p,'partner',{action:'document_access'});
  await call(m,'partner',{action:'document_access',reviewCode:grant('partner-session-invite.mjs','--document-review')});
  for(const [i,kind] of ['passport_scan','passport_size_photo','guided_camera_photo'].entries()){
    let revision=1;
    if(kind==='guided_camera_photo') {
      const path=origin+'/medical/partners/documents/camera?offer='+offerId;
      await p.request.get(origin+'/medical/partners/guide-image');
      await p.bringToFront();await p.goto(path);
      const guide=p.getByRole('img',{name:/নমুনা ভঙ্গি/});await guide.waitFor();
      const enable=button(p,'ক্যামেরা চালু করুন'),take=button(p,'ছবি তুলুন');
      await enable.press('Enter');
      // First compilation can reload this local dev route and discard the in-memory
      // camera session. Restart only when the start control is actually visible.
      try {await take.waitFor({timeout:6000});}
      catch(e){if(!await enable.isVisible())throw e;await p.bringToFront();await enable.press('Enter');}
      await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='ছবি তুলুন'&&!b.disabled));
      await take.press('Enter');
      await button(p,'এই ছবি জমা দিন').press('Enter');
      await p.getByText('ছবির উৎস · নির্দেশিত ক্যামেরায় তোলা',{exact:true}).waitFor();
      const direct=(await call(p,'documents','partner')).tasks.find(t=>t.offerId===offerId).slots.find(s=>s.kind===kind);
      assert.equal(direct.revision,1);assert.equal(direct.source,'guided_camera');
      await mutate(m,'documents','review',{offerId,kind,revision:1,decision:'replace',reason:'correction_requested'});
      await p.reload();await guide.waitFor();await button(p,'গ্যালারি থেকে ছবি বাছুন').click();
      const sample=await p.request.get(origin+'/medical/partners/guide-image');
      assert.equal(sample.status(),200);assert.ok(sample.headers()['content-type'].startsWith('image/webp'));
      await p.getByLabel(/একই ভঙ্গির গ্যালারির নমুনা ছবি/).setInputFiles({name:'synthetic-guide.webp',mimeType:'image/webp',buffer:await sample.body()});
      await p.getByRole('img',{name:/গ্যালারি থেকে বাছাই করা নমুনা/}).waitFor();await layout(p,'guided-gallery');
      await button(p,'এই ছবি জমা দিন').click();
      await p.getByText('ছবির উৎস · গ্যালারি থেকে জমা',{exact:true}).waitFor();
      const gallery=(await call(p,'documents','partner')).tasks.find(t=>t.offerId===offerId).slots.find(s=>s.kind===kind);
      assert.equal(gallery.revision,2);assert.equal(gallery.source,'gallery');assert.equal(gallery.status,'verification_pending');revision=2;
      evidence.checks.push('same illustrated guide; fake camera direct revision then independently reviewed gallery replacement');
    } else {
      const up=await p.evaluate(async({i,kind,offerId})=>{
        const canvas=document.createElement('canvas');canvas.width=720;canvas.height=720;
        const ctx=canvas.getContext('2d');ctx.fillStyle=i?'#25684d':'#514364';ctx.fillRect(0,0,720,720);ctx.fillStyle='#fff';
        for(let x=15;x<710;x+=70)ctx.fillRect(x,20,24,605);ctx.font='30px sans-serif';ctx.fillText('SYNTHETIC '+kind,20,685);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9));
        const fd=new FormData();for(const [k,v] of Object.entries({action:'upload',offerId,kind,expectedRevision:'0',idempotencyKey:crypto.randomUUID()}))fd.set(k,v);
        fd.set('file',blob,'sample.jpg');const r=await fetch('/api/medical/documents',{method:'POST',body:fd});return {status:r.status,error:(await r.json()).error};
      },{i,kind,offerId});
      assert.equal(up.status,200,kind+' '+up.error);
    }
    const read=await mutate(m,'documents','access',{role:'manager',offerId,kind,revision,purpose:'document_review'});
    assert.equal((await m.request.post(origin+'/api/medical/documents',{headers:{Origin:origin,'Sec-Fetch-Site':'same-origin'},
      data:{action:'read',role:'manager',token:read.token}})).status(),200);
    await mutate(m,'documents','review',{offerId,kind,revision,decision:'verify',reason:'fixture_checks_completed'});
  }
}
async function propose(p,id,kind,amount,ref) {
  await button(p,'সর্বশেষ হিসাব দেখুন').click();
  const form=p.locator('form').filter({has:p.getByRole('heading',{name:'নতুন নমুনা প্রস্তাব'})});
  await form.getByLabel('প্রস্তাবের অর্ডার').selectOption(id);
  await form.getByRole('combobox',{name:/^কার্যক্রম/}).selectOption(kind);
  if(!['refund','settlement'].includes(kind))await form.getByLabel('নমুনা প্রমাণের রেফারেন্স').fill(ref);
  if(kind!=='settlement')await form.getByLabel('পরিমাণ (টাকা)').fill(amount);
  await form.getByLabel('প্রস্তাবের কারণ').selectOption('verified_sandbox_evidence');
  await form.getByRole('button',{name:'প্রস্তাব জমা দিন'}).click();
  const view=await waitView(p,'maker',v=>v.requests.some(r=>r.kind===kind&&r.orderId===id&&r.reference===ref));
  return view.requests.find(r=>r.kind===kind&&r.orderId===id&&r.reference===ref).id;
}
async function waitView(p,role,ready) {
  for(let i=0;i<35;i++){const view=await call(p,'finance',role);if(ready(view))return view;await new Promise(r=>setTimeout(r,180));}
  throw Error('Timed out waiting for '+role+' projection');
}
async function decide(p,role,id,buttonName,state) {
  await button(p,'সর্বশেষ হিসাব দেখুন').click();
  const record=p.locator('article').filter({hasText:id});
  await record.getByRole('button',{name:buttonName,exact:true}).click();
  await waitView(p,role,v=>v.requests.some(r=>r.id===id&&r.state===state));
}
async function run() {
  const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true,
    args:['--disable-background-networking','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',...(process.env.MEDICAL_FAKE_CAMERA?['--use-file-for-fake-video-capture='+process.env.MEDICAL_FAKE_CAMERA]:[])]});
  try {
    const {p,m}=await partnerAndReviewer(browser);
    const c=await context(browser,'/medical/customer'),other=await context(browser,'/medical/customer');
    await call(c,'customer',{action:'start'});await call(other,'customer',{action:'start'});
    const a=await order(c),b=await order(other);
    await c.goto(origin+'/medical/finance/customer');await c.getByText('যাচাইকৃত নমুনা পেমেন্টের রসিদ এখনও ইস্যু হয়নি।').waitFor();
    await button(c,'পরে পরিশোধ করুন').click();await c.getByText('এই অর্ডারে পরে পরিশোধের পছন্দ রাখা হয়েছে।').waitFor();
    await button(c,'এখন পরিশোধের নমুনা খুলুন').click();await button(c,'সফল পেমেন্ট অনুকরণ করুন').click();
    const receipt=(await waitView(c,'customer',v=>v.orders[0]?.receipt)).orders[0].receipt;
    await c.getByText(receipt.receiptRef,{exact:true}).waitFor();assert.equal(receipt.amountMinor,a.price.totalMinor);
    await c.reload();await c.getByText(receipt.receiptRef,{exact:true}).waitFor();assert.equal(await c.getByText(b.id,{exact:true}).count(),0);
    await c.emulateMedia({media:'print'});assert.equal(await c.getByRole('heading',{name:'নমুনা মানি রসিদ'}).isVisible(),true);
    await c.emulateMedia({media:'screen'});await layout(c,'customer-receipt');evidence.checks.push('same-order Pay Later -> Pay Now; one durable receipt; own scope; print CSS');
    await completeDocuments(p,m,a.id);
    await p.goto(origin+'/medical/finance/partner');await p.getByRole('heading',{name:'নিষ্পত্তির জন্য যোগ্য'}).waitFor();
    const payable=(await call(p,'finance','partner')).payables.find(r=>r.orderId===a.id);assert.equal(payable.amountMinor,42500);
    await layout(p,'partner-eligible');
    const maker=await operator(browser,'maker'),checker=await operator(browser,'checker'),poster=await operator(browser,'poster');
    const checks=[['medical_expense',a.id,'1250.50','DEMO-COST-'+randomUUID()],['appointment_expense',a.id,'100','DEMO-APPT-'+randomUUID()],
      ['settlement',a.id,'425',payable.reference],['refund',a.id,'300',receipt.receiptRef],['adjustment',b.id,'200','DEMO-CREDIT-'+randomUUID()]];
    for(const [kind,id,amount,ref] of checks) {
      const requestId=await propose(maker,id,kind,amount,ref);
      const pre=await call(poster,'finance','poster');assert.equal(pre.requests.find(r=>r.id===requestId).state,'proposed');
      await decide(checker,'checker',requestId,'প্রস্তাব অনুমোদন করুন','approved');
      await decide(poster,'poster',requestId,'অনুমোদিত প্রস্তাব পোস্ট করুন','posted');
      evidence.checks.push(kind+' posted via independent maker/checker/poster');
    }
    const rejected=await propose(maker,a.id,'medical_expense','500','DEMO-DECLINE-'+randomUUID());
    await decide(checker,'checker',rejected,'প্রস্তাব প্রত্যাখ্যান করুন','rejected');
    await p.reload();await p.getByRole('heading',{name:'নমুনা নিষ্পত্তি লিপিবদ্ধ'}).waitFor();
    const manager=await operator(browser,'manager'),master=await operator(browser,'master');
    for(const [page,role] of [[manager,'manager'],[master,'master']]) {
      const view=await call(page,'finance',role);const first=view.orders.find(r=>r.orderId===a.id),second=view.orders.find(r=>r.orderId===b.id);
      assert.equal(first.medicalExpenseMinor,125050);assert.equal(first.appointmentExpenseMinor,10000);assert.equal(first.refundedMinor,30000);
      assert.equal(second.creditedMinor,20000);assert.equal(second.outstandingMinor,b.price.totalMinor-20000);
      assert.ok(view.audit.length>0&&view.requests.some(r=>r.id===rejected&&r.state==='rejected'));
      await layout(page,role);
    }
    await layout(maker,'maker');await layout(checker,'checker');await layout(poster,'poster');await layout(p,'partner-settled');
    evidence.checks.push('eligible vs settled; rejection without posting; posted estimates separated; scoped manager and master views');
    const ownView=await call(c,'finance','customer');assert.equal(ownView.orders.length,1);assert.equal(ownView.orders[0].receipt.receiptRef,receipt.receiptRef);
    assert.deepEqual((await call(p,'finance','partner')).orders,[]);
    console.log(JSON.stringify(evidence));if(output)writeFileSync(join(output,'browser-results.json'),JSON.stringify(evidence,null,2));
  }finally{await browser.close();}
}
await run();
