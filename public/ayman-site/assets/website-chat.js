/* AYMAN public chat with authenticated visitor audio. The server owns the HttpOnly session cookie.
 * Drafts stay in memory; never persist personal text or create browser tokens. */
(() => {
  'use strict';
  if (document.documentElement.dataset.company !== 'ayman' || globalThis.AymanWebsiteSession) return;
  const company = 'ayman';
  let initialized = false, bootstrap = null, queue = Promise.resolve();
  const serial = operation => {
    const result = queue.then(operation, operation);
    queue = result.catch(() => {});
    return result;
  };
  function validated(data) {
    if (!data || data.success !== true || data.company !== company || !Array.isArray(data.messages)) throw Error('CHAT_NOT_CONFIRMED');
    const ids = new Set(), messages = [];
    for (const message of data.messages) {
      if (!message || typeof message.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(message.id) || typeof message.content !== 'string' || typeof message.sender_type !== 'string') throw Error('CHAT_NOT_CONFIRMED');
      if (ids.has(message.id)) continue;
      ids.add(message.id);
      const audioSource = `/api/website-chat/media/${message.id}?company=${company}`;
      const audio = message.message_type === 'audio' && message.audio_source === audioSource;
      messages.push({id: message.id, content: message.content, sender_type: message.sender_type,
        ...(audio ? {message_type: 'audio', audio_source: audioSource} : {})});
    }
    return {messages};
  }
  async function post(body) {
    const response = await fetch('/api/website-chat', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({...body, company}), signal: AbortSignal.timeout(75000),
    });
    const data = await response.json();
    if (!response.ok) throw Error('CHAT_NOT_CONFIRMED');
    return validated(data);
  }
  // Shared by the application forms and widget. Only one first-session read can
  // mint the cookie; intake/message requests wait for it to finish successfully.
  function ensure() {
    if (initialized) return Promise.resolve(null);
    if (!bootstrap) bootstrap = serial(() => post({action: 'read'})).then(data => {
      initialized = true;
      return data;
    }).finally(() => { bootstrap = null; });
    return bootstrap;
  }
  globalThis.AymanWebsiteSession = Object.freeze({ensure});
  async function read() {
    return await ensure() || await serial(() => post({action: 'read'}));
  }
  async function send(entry) {
    await ensure();
    return serial(() => post({action: 'message', request_id: entry.id, text: entry.text}));
  }
  function mount() {
    if (document.getElementById('ayman-website-chat')) return;
    const node = (tag, className, text) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text) element.textContent = text;
      return element;
    };
    const root = node('div', 'ayman-chat'); root.id = 'ayman-website-chat'; root.lang = 'bn';
    const panel = node('section', 'ayman-chat-panel'); panel.id = 'ayman-chat-panel'; panel.hidden = true;
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'আয়মান অফিসের সঙ্গে চ্যাট');
    const header = node('header', 'ayman-chat-header');
    const title = node('div'); title.append(node('strong', '', 'FLY AYMAN'), node('span', '', 'অফিসের সঙ্গে চ্যাট'));
    const close = node('button', 'ayman-chat-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'চ্যাট বন্ধ করুন');
    header.append(title, close);
    const log = node('div', 'ayman-chat-messages'); log.id = 'ayman-chat-messages'; log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite'); log.setAttribute('aria-relevant', 'additions');
    const intro = node('p', 'ayman-chat-intro', 'কাজ, ভিসা বা আবেদন বিষয়ে আপনার প্রশ্ন লিখুন। অফিসের উত্তর এলে এখানে দেখা যাবে।');
    log.append(intro);
    const status = node('p', 'ayman-chat-status'); status.id = 'ayman-chat-status'; status.setAttribute('role', 'status');
    const refresh = node('button', 'ayman-chat-refresh', 'আবার দেখুন'); refresh.type = 'button'; refresh.hidden = true;
    const form = node('form', 'ayman-chat-composer');
    const label = node('label', 'ayman-chat-label', 'আপনার মেসেজ'); label.htmlFor = 'ayman-chat-draft';
    const draft = node('textarea'); draft.id = 'ayman-chat-draft'; draft.rows = 2; draft.maxLength = 1900; draft.placeholder = 'আপনার প্রশ্ন লিখুন'; draft.setAttribute('aria-describedby', 'ayman-chat-status');
    const submit = node('button', 'ayman-chat-send', 'পাঠান'); submit.type = 'submit'; submit.disabled = true;
    form.append(label, draft, submit);
    const footer = node('footer', 'ayman-chat-footer');
    const whatsapp = node('a', '', 'WhatsApp-এ যোগাযোগ'); whatsapp.href = 'https://wa.me/966562522994'; whatsapp.target = '_blank'; whatsapp.rel = 'noopener noreferrer';
    const privacy = node('a', '', 'গোপনীয়তা'); privacy.href = '/ayman/privacy-policy';
    footer.append(whatsapp, privacy);
    panel.append(header, log, status, refresh, form, footer);
    const launcher = node('button', 'ayman-chat-launcher', 'চ্যাট করুন'); launcher.type = 'button'; launcher.setAttribute('aria-controls', panel.id); launcher.setAttribute('aria-expanded', 'false');
    root.append(panel, launcher); document.body.append(root);
    let open = false, ready = false, busy = false, pending = null, loading = null, timer = null, lastMessages = '';
    function controls() {
      draft.disabled = busy || !ready;
      draft.readOnly = Boolean(pending);
      submit.disabled = busy || !ready || (!pending && !draft.value.trim());
      submit.textContent = busy ? 'পাঠানো হচ্ছে…' : pending ? 'একই মেসেজ আবার পাঠান' : 'পাঠান';
      refresh.disabled = busy || Boolean(loading);
    }
    function render(data) {
      const signature = JSON.stringify(data.messages);
      if (signature === lastMessages) return;
      lastMessages = signature;
      const rows = data.messages.map(message => {
        const row = node('div', message.sender_type === 'customer' ? 'ayman-chat-message ayman-chat-outgoing' : 'ayman-chat-message ayman-chat-incoming');
        row.append(node('small', '', message.sender_type === 'customer' ? 'আপনি' : message.sender_type === 'ai' ? 'AI' : 'অফিস'));
        if (message.message_type === 'audio') {
          const audio = node('audio', 'ayman-chat-audio'); audio.controls = true; audio.preload = 'none';
          audio.src = message.audio_source; audio.setAttribute('aria-label', 'অফিসের ভয়েস মেসেজ');
          const note = node('p', 'ayman-chat-audio-status'); note.setAttribute('role', 'status');
          const retry = node('button', 'ayman-chat-refresh', 'ভয়েস আবার লোড করুন'); retry.type = 'button'; retry.hidden = true;
          audio.addEventListener('error', () => { note.textContent = 'ভয়েস লোড হয়নি। আবার চেষ্টা করুন বা লিখিত উত্তর চান।'; retry.hidden = false; });
          audio.addEventListener('loadedmetadata', () => { note.textContent = ''; retry.hidden = true; });
          retry.addEventListener('click', () => { note.textContent = 'ভয়েস লোড হচ্ছে…'; audio.load(); });
          row.append(audio, note, retry);
        } else row.append(node('p', '', message.content === '[audio]' ? 'ভয়েস মেসেজ এখন পাওয়া যাচ্ছে না। আবার দেখুন অথবা লিখিত উত্তর চান।' : message.content));
        return row;
      });
      log.replaceChildren(...(rows.length ? rows : [intro]));
      log.scrollTop = log.scrollHeight;
    }
    async function load() {
      if (busy || loading) return loading;
      if (!ready) status.textContent = 'চ্যাট খোলা হচ্ছে…';
      loading = read().then(data => {
        ready = true; render(data);
        if (!pending) status.textContent = '';
        refresh.hidden = Boolean(pending);
      }).catch(() => {
        if (!pending) status.textContent = 'চ্যাট খোলা যাচ্ছে না। আবার চেষ্টা করুন।';
        refresh.hidden = false;
      }).finally(() => { loading = null; controls(); });
      controls();
      return loading;
    }
    function toggle(value) {
      open = value; panel.hidden = !open; launcher.setAttribute('aria-expanded', String(open));
      if (timer) clearInterval(timer); timer = null;
      if (open) {
        close.focus(); void load();
        timer = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 15000);
      } else launcher.focus();
    }
    launcher.addEventListener('click', () => toggle(!open));
    close.addEventListener('click', () => toggle(false));
    panel.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); toggle(false); } });
    refresh.addEventListener('click', () => { void load(); });
    draft.addEventListener('input', controls);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || !ready) return;
      const text = pending ? pending.text : draft.value.trim();
      if (!text || text.length > 1900) return;
      pending = pending || {id: crypto.randomUUID(), text};
      draft.value = pending.text; busy = true; status.textContent = ''; refresh.hidden = true; controls();
      try {
        const data = await send(pending);
        render(data); pending = null; draft.value = '';
        status.textContent = 'মেসেজ গ্রহণ করা হয়েছে। অফিসের উত্তর এলে এখানে দেখা যাবে।';
      } catch {
        status.textContent = 'পাঠানো নিশ্চিত হয়নি। লেখা রাখা আছে; আবার চেষ্টা করলে একই মেসেজের ফল যাচাই হবে।';
      } finally { busy = false; controls(); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
