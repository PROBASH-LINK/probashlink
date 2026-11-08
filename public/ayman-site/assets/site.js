/* Ayman company inquiry/application intake. No applicant data is stored in browser storage. */
(() => {
  'use strict';
  const jobs = {1:'Food Delivery',2:'Coffee Shop & Restaurant',3:'Warehouse Logistics',4:'General Cleaner',5:'Skilled Welder',6:'AC & Fridge Technician',7:'Forklift Operator',8:'Professional Tailor',9:'Food Packaging',10:'Istera Guesthouse Visa'};
  const pending = new WeakMap();
  const copy = {
    bn:{sending:'অফিসে পাঠানো হচ্ছে…',success:'আপনার অনুরোধ আয়মান ট্যুরস অ্যান্ড ট্রাভেলসের অফিসে পাঠানো হয়েছে। অফিস আপনার সঙ্গে যোগাযোগ করবে।',retry:'পাঠানো নিশ্চিত হয়নি। একই অনুরোধ আবার পাঠান। আপনার তথ্য এই পেজে রাখা আছে।',invalid:'অনুরোধ গ্রহণ করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।',retryButton:'একই অনুরোধ আবার পাঠান',done:'অনুরোধ পাঠানো হয়েছে',found:'টি সার্কুলার পাওয়া গেছে',none:'এই অনুসন্ধানে কোনো সার্কুলার পাওয়া যায়নি। অন্য শব্দ বা পেশা নির্বাচন করুন।'},
    en:{sending:'Sending to the office…',success:'Your request has been sent to the AYMAN TOURS & TRAVELS office. The office will contact you.',retry:'Delivery is not confirmed. Retry the same request. Your information remains on this page.',invalid:'The request was not accepted. Check your details and try again.',retryButton:'Retry the same request',done:'Request sent',found:'job openings found',none:'No openings match this search. Try another term or category.'},
    ar:{sending:'جارٍ الإرسال إلى المكتب…',success:'تم إرسال طلبك إلى مكتب أيمن للسياحة والسفر. سيتواصل المكتب معك.',retry:'لم يتم تأكيد الإرسال. أعد إرسال الطلب نفسه. تبقى معلوماتك في هذه الصفحة.',invalid:'لم يتم قبول الطلب. تحقق من البيانات وحاول مرة أخرى.',retryButton:'إعادة إرسال الطلب نفسه',done:'تم إرسال الطلب',found:'وظائف متاحة',none:'لا توجد وظائف مطابقة. جرّب كلمة أو فئة أخرى.'},
  };
  const words = () => copy[document.documentElement.lang] || copy.bn;
  const clean = (value, length=100) => String(value || '').trim().replace(/\s+/g,' ').slice(0,length);
  const phone = value => clean(value,20).replace(/[০-৯٠-٩۰-۹]/g, x => String(['০১২৩৪৫৬৭৮৯','٠١٢٣٤٥٦٧٨٩','۰۱۲۳۴۵۶۷۸۹'].find(digits=>digits.includes(x)).indexOf(x))).replace(/[()\s-]/g,'');
  const requestId = () => crypto.randomUUID();
  function snapshot(form) {
    const data = new FormData(form), kind = form.dataset.aymanForm;
    const name = clean(data.get('candidate_name') || data.get('name'));
    const mobile = phone(data.get('phone'));
    const fields = [];
    const title = kind==='application' ? 'চাকরির আবেদন' : kind==='status' ? 'আবেদনের স্ট্যাটাস আপডেটের অনুরোধ' : 'ওয়েবসাইট থেকে যোগাযোগ';
    fields.push(`AYMAN TOURS & TRAVELS — ${title}`,`নাম: ${name}`,`মোবাইল: ${mobile}`);
    if (kind==='application') {
      fields.push(`পেশা: ${jobs[String(data.get('job_post_id'))] || 'সাধারণ আবেদন'}`);
      for (const [key,label] of [['age','বয়স'],['whatsapp','WhatsApp'],['district','জেলা'],['passport_status','পাসপোর্টের অবস্থা'],['previous_saudi_experience','সৌদি অভিজ্ঞতা'],['english_arabic_level','ভাষার দক্ষতা']]) {
        const value=clean(data.get(key)); if(value) fields.push(`${label}: ${value}`);
      }
      fields.push(`ড্রাইভিং লাইসেন্স: ${data.has('has_driving_license')?'হ্যাঁ':'না'}`);
      if(data.get('skills_summary'))fields.push(`অভিজ্ঞতা: ${clean(data.get('skills_summary'),600)}`);
    } else if(kind==='inquiry') {
      if(data.get('subject'))fields.push(`বিষয়: ${clean(data.get('subject'))}`);
      if(data.get('message'))fields.push(clean(data.get('message'),600));
    }
    return {name,mobile,kind,consent:data.has('consent'),text:fields.join('\n').slice(0,1900),id:requestId()};
  }
  async function send(state) {
    let response;
    try {
      // Share the first HttpOnly chat session before intake can mint another cookie.
      if (typeof globalThis.AymanWebsiteSession?.ensure !== 'function') throw new Error('CHAT_SESSION_NOT_READY');
      await globalThis.AymanWebsiteSession.ensure();
      response = await fetch('/api/website-chat', {
        method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({company:'ayman',action:'intake',request_id:state.id,name:state.name,mobile:state.mobile,consent:state.consent,kind:state.kind,text:state.text}),
        signal:AbortSignal.timeout(75000),
      });
      const result = await response.json();
      if (!response.ok || result.success !== true || result.company !== 'ayman' || result.receipt_id !== state.id || !['assigned','pending'].includes(result.routing_state)) {
        const error = new Error('Not confirmed');
        // Only an explicit client rejection before lead acceptance permits editing.
        error.rejected = response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429;
        throw error;
      }
      return result;
    } catch(error) { throw error; }
  }
  function initialize() {
    // Anonymous, allowlisted fees only. A failed refresh leaves clearly indicative prices.
    if(typeof ayPricingState!=='undefined'&&typeof ayPriceFallback!=='undefined'){
      fetch('/api/ayman-pricing',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)})
        .then(async response=>{
          if(!response.ok)return;
          const data=await response.json(),keys=Object.keys(ayPriceFallback);
          if(!data||Array.isArray(data)||typeof data.policyVersion!=='string'||!data.policyVersion||data.policyVersion.length>100)return;
          if(Object.keys(data).some(key=>key!=='policyVersion'&&!keys.includes(key)))return;
          if(keys.some(key=>typeof data[key]!=='number'||!Number.isFinite(data[key])||data[key]<=0||data[key]>10000000))return;
          ayPricingState.fees=Object.fromEntries(keys.map(key=>[key,data[key]]));ayPricingState.verified=true;
          window.dispatchEvent(new CustomEvent('ayman-pricing-updated'));
        }).catch(()=>{});
    }
    const chosenJob=new URLSearchParams(location.search).get('job_id');
    if(Object.prototype.hasOwnProperty.call(jobs,chosenJob))document.querySelectorAll('select[name="job_post_id"]').forEach(select=>select.value=chosenJob);
    document.querySelectorAll('form[data-ayman-form]').forEach(form => {
      if(form.dataset.aymanForm==='filter')return;
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const submit=form.querySelector('button[type="submit"]'), status=form.querySelector('[data-form-status]');
        if(submit.disabled || !form.reportValidity())return;
        const state=pending.get(form)||snapshot(form); pending.set(form,state);
        const controls=[...form.querySelectorAll('input,select,textarea')];
        controls.forEach(el=>el.disabled=true); submit.disabled=true;
        status.classList.remove('hidden'); status.dataset.state='pending'; status.textContent=words().sending;
        try {
          const result=await send(state);
          const pendingCopy={bn:'আপনার অনুরোধ অফিসের ইনবক্সে গ্রহণ করা হয়েছে। দায়িত্বপ্রাপ্ত স্টাফ নির্ধারণের অপেক্ষায় আছে।',en:'Your request has been received in the office inbox and is awaiting staff assignment.',ar:'تم استلام طلبك في صندوق المكتب وهو بانتظار تعيين الموظف المسؤول.'};
          status.dataset.state='success'; status.textContent=result.routing_state==='assigned'?words().success:(pendingCopy[document.documentElement.lang]||pendingCopy.bn);
          submit.textContent=words().done; pending.delete(form);
        } catch(error) {
          const rejected=error.rejected===true;
          if(rejected){controls.forEach(el=>el.disabled=false);pending.delete(form);}
          status.dataset.state='error';status.textContent=rejected?words().invalid:words().retry;
          submit.disabled=false;submit.textContent=words().retryButton;
        }
      });
    });
    const filter=document.querySelector('#job-filter');
    if(filter){
      const search=filter.elements.namedItem('search'),category=filter.elements.namedItem('category');
      const query=new URLSearchParams(location.search);search.value=clean(query.get('search'));category.value=query.get('category')||'all';
      if(!category.value)category.value='all';
      const update=()=>{
        const needle=search.value.trim().toLocaleLowerCase(), selected=category.value;
        let count=0;
        document.querySelectorAll('[data-job-card]').forEach(card=>{
          const show=(!needle||card.textContent.toLocaleLowerCase().includes(needle))&&(selected==='all'||card.dataset.jobCategory===selected);
          card.hidden=!show;if(show)count++;
        });
        document.querySelector('#job-filter-status').textContent=count?`${count} ${words().found}`:words().none;
      };
      filter.addEventListener('submit',event=>{event.preventDefault();update();});update();
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize);else initialize();
})();
