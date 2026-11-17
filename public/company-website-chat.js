(()=>{
 'use strict';
 if(!['thawabetra.com','www.thawabetra.com'].includes(location.hostname)||location.protocol!=='https:')return;
 const root=document.createElement('div');root.className='company-web-chat';root.lang='bn';
 // All markup is fixed application content; messages are rendered with textContent below.
 root.innerHTML='<section hidden aria-label="THAWABET website chat"><header><div><strong>THAWABET</strong><small>Customer chat · AI ও অফিসের টিম</small></div><button type="button" data-close aria-label="চ্যাট বন্ধ করুন">×</button></header><div data-history role="log" aria-live="polite"></div><p data-error role="status" hidden></p><form><input maxlength="1900" aria-label="মেসেজ" placeholder="আপনার প্রশ্ন লিখুন"><button type="submit" aria-label="মেসেজ পাঠান">➤</button></form></section><button type="button" data-open aria-expanded="false">চ্যাট করুন</button>';
 document.body.append(root);const panel=root.querySelector('section'),input=root.querySelector('input'),form=root.querySelector('form'),history=root.querySelector('[data-history]'),error=root.querySelector('[data-error]'),send=form.querySelector('button'),launcher=root.querySelector('[data-open]');let pending=null,busy=false,reader=null;
 const notice=text=>{error.textContent=text;error.hidden=!text;};
 const render=messages=>{
  // Keep existing audio nodes connected while polling, so listening is not reset.
  const existing=new Map(Array.from(history.children).filter(node=>node.dataset.messageId).map(node=>[node.dataset.messageId,node]));
  const wanted=new Set(messages.map(message=>String(message.id)));
  for(const child of Array.from(history.children))if(!child.dataset.messageId||!wanted.has(child.dataset.messageId))child.remove();
  if(!messages.length){const p=document.createElement('p');p.textContent='আসসালামু আলাইকুম। আপনার প্রশ্ন লিখুন। পাসপোর্ট কপি, OTP বা payment তথ্য এখানে পাঠাবেন না।';history.append(p);}
  for(const message of messages){
   const key=String(message.id),isAudio=message.message_type==='audio'&&typeof message.audio_source==='string'&&message.audio_source.startsWith('/api/website-chat/media/');
   let div=existing.get(key);
   if(div&&isAudio&&div.dataset.audioSource===message.audio_source)continue;
   if(!div){div=document.createElement('div');div.dataset.messageId=key;history.append(div);}
   div.replaceChildren();div.className=message.sender_type==='customer'?'outgoing':'incoming';
   if(message.sender_type==='ai'){const label=document.createElement('small');label.textContent='AI';div.append(label);}
   if(isAudio){const audio=document.createElement('audio');audio.controls=true;audio.preload='none';audio.src=message.audio_source;audio.setAttribute('aria-label','অফিসের ভয়েজ মেসেজ');audio.style.maxWidth='100%';div.dataset.audioSource=message.audio_source;div.append(audio);}
   else{delete div.dataset.audioSource;div.append(document.createTextNode(String(message.content||'')));}
  }
  history.scrollTop=history.scrollHeight;
 };
 const api=async(body,signal)=>{const response=await fetch('/api/website-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,company:'thawabet'}),cache:'no-store',signal});const value=await response.json();if(!response.ok||!value.success||value.company!=='thawabet')throw Error('CHAT_UNAVAILABLE');return value;};
 const read=async()=>{if(panel.hidden||busy)return;reader?.abort();reader=new AbortController();try{const value=await api({action:'read'},reader.signal);if(!busy){render(value.messages);notice('');}}catch(e){if(e.name!=='AbortError')notice('চ্যাট খোলা যাচ্ছে না। আবার খুলে চেষ্টা করুন।');}};
 launcher.addEventListener('click',()=>{panel.hidden=!panel.hidden;launcher.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden){void read();input.focus();}});root.querySelector('[data-close]').addEventListener('click',()=>{panel.hidden=true;reader?.abort();launcher.setAttribute('aria-expanded','false');launcher.focus();});
 form.addEventListener('submit',async event=>{event.preventDefault();const text=input.value.trim();if(busy||!text)return;if(pending&&pending.text!==text){notice('আগের মেসেজের ফল যাচাই করতে আগে সেই মেসেজটিই আবার চেষ্টা করুন।');return;}pending||={id:crypto.randomUUID(),text};busy=true;input.disabled=true;send.disabled=true;reader?.abort();notice('');try{const value=await api({action:'message',request_id:pending.id,text:pending.text},AbortSignal.timeout(75000));render(value.messages);pending=null;input.value='';}catch{notice('ফল নিশ্চিত হয়নি। লেখা রাখা আছে; আবার চেষ্টা করলে একই মেসেজ যাচাই হবে।');}finally{busy=false;input.disabled=false;send.disabled=false;input.focus();}});
 setInterval(()=>{if(document.visibilityState==='visible')void read();},15000);
})();
