(() => {
  'use strict';
  const element = id => document.getElementById(id);
  const en = document.documentElement.lang === 'en';
  const controls = element('controls');
  if (!controls) return;
  const sample = controls.dataset.sample === 'true';
  const endpoint = controls.dataset.endpoint;
  if (!sample && !/^\/api\/ksa\/pickup-photo\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(endpoint)) return;
  const input = element('photo-file');
  const preview = element('preview');
  const submit = element('submit');
  const cancel = element('clear');
  const status = element('status');
  const refresh = element('refresh');
  const requestOptions = {cache:'no-store', credentials:'same-origin', redirect:'error', referrerPolicy:'no-referrer'};
  const progress = JSON.parse(controls.dataset.groupLabels || '{}');
  let selectedFile = null;
  let previewUrl = '';
  let selection = 0;
  let sending = false;
  let locked = false;

  function message(text, isError = false) {
    status.textContent = text;
    status.className = isError ? 'error' : '';
  }

  function releaseSelection() {
    selection++;
    selectedFile = null;
    preview.removeAttribute('src');
    preview.hidden = cancel.hidden = true;
    submit.disabled = true;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
  }

  function finish(result) {
    if (!result || result.uploaded !== true || result.received !== true) return false;
    locked = true;
    releaseSelection();
    controls.hidden = true;
    element('photo-note').hidden = true;
    input.value = '';
    message((en?'Photo submitted. Passenger pickup confirmed. ':'ছবি জমা হয়েছে। যাত্রী রিসিভ নিশ্চিত হয়েছে। ')+(Object.hasOwn(progress,result.groupStatus) ? progress[result.groupStatus] : (en?'Group status is unavailable.':'গ্রুপে পাঠানোর অবস্থা এখনও পাওয়া যায়নি।')));
    refresh.hidden = false;
    return true;
  }

  function invalidLink() {
    locked = true;
    releaseSelection();
    controls.hidden = true;
    message((en?'This photo link is no longer active. Open the latest arrival reminder.':'এই সফরের ছবি জমার লিংকটি আর কার্যকর নেই। সর্বশেষ রিসিভের বার্তা খুলুন।'), true);
  }

  function imageType(bytes) {
    if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
    if ([137,80,78,71,13,10,26,10].every((value,index) => bytes[index] === value)) return 'image/png';
    const text = String.fromCharCode(...bytes);
    return text.startsWith('RIFF') && text.slice(8,12) === 'WEBP' ? 'image/webp' : '';
  }

  async function uploadImage(file, image, type) {
    const limit = 3 * 1024 * 1024;
    if (type && file.size <= limit && image.naturalWidth * image.naturalHeight <= 40_000_000) {
      return file.type === type ? file : new File([file], 'pickup-photo', {type});
    }
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('format');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    canvas.width = canvas.height = 1;
    if (!jpeg || !jpeg.size || jpeg.size > limit) throw Error('format');
    return new File([jpeg], 'pickup-photo.jpg', {type:'image/jpeg'});
  }

  input.addEventListener('change', async () => {
    const file = input.files[0];
    releaseSelection();
    message('');
    if (!file || locked || sending) return;
    const version = selection;
    let candidateUrl = '';
    try {
      if (!file.size || file.type === 'image/svg+xml' || /\.svgz?$/i.test(file.name)) throw Error('format');
      const head = new Uint8Array(await file.slice(0,64).arrayBuffer());
      if (new TextDecoder().decode(head).trimStart().startsWith('<')) throw Error('format');
      const type = imageType(head);
      if (version !== selection) return;
      candidateUrl = URL.createObjectURL(file);
      const image = new Image();
      image.src = candidateUrl;
      await image.decode();
      if (version !== selection) return;
      if (!image.naturalWidth || !image.naturalHeight) throw Error('format');
      const upload = await uploadImage(file, image, type);
      if (version !== selection) return;
      if (upload !== file) {
        URL.revokeObjectURL(candidateUrl);
        candidateUrl = URL.createObjectURL(upload);
      }
      previewUrl = candidateUrl;
      candidateUrl = '';
      selectedFile = upload;
      preview.src = previewUrl;
      preview.hidden = cancel.hidden = false;
      submit.disabled = sample;
    } catch {
      if (version === selection) message((en?'This photo could not be opened. Choose another one.':'ছবিটি খুলছে না। অন্য একটি ছবি বেছে নিন।'),true);
    } finally {
      if (candidateUrl) URL.revokeObjectURL(candidateUrl);
    }
  });

  cancel.addEventListener('click', () => {
    if (sending) return;
    releaseSelection();
    input.value = '';
    message('');
    input.focus();
  });

  async function recoverStatus() {
    try {
      const response = await fetch(endpoint,requestOptions);
      if (response.status === 404 || response.status === 403) { invalidLink(); return; }
      if (response.ok && finish(await response.json())) return;
    } catch { /* The user can recheck the same link when the connection returns. */ }
    message((en?'Submission could not be confirmed. Check the latest status or submit the same photo again.':'ছবি জমা হয়েছে কি না নিশ্চিত করা যায়নি। সর্বশেষ অবস্থা দেখুন অথবা একই ছবি আবার জমা দিন।'),true);
    refresh.hidden = false;
  }

  submit.addEventListener('click', async () => {
    if (sample || locked || sending || !selectedFile) return;
    sending = true;
    submit.disabled = cancel.disabled = input.disabled = true;
    message((en?'Submitting photo…':'ছবি জমা হচ্ছে…'));
    const form = new FormData();
    form.set('photo',selectedFile);
    try {
      const response = await fetch(endpoint,{...requestOptions,method:'POST',body:form});
      if (response.status === 404 || response.status === 403) { invalidLink(); return; }
      if ([400,413,415,422].includes(response.status)) {
        releaseSelection();input.value = '';
        message((en?'This photo could not be submitted. Choose another one.':'ছবিটি জমা দেওয়া যায়নি। অন্য একটি ছবি বেছে নিন।'),true);
        return;
      }
      if (!response.ok || !finish(await response.json())) await recoverStatus();
    } catch { await recoverStatus(); }
    finally {
      sending = false;
      if (!locked) {input.disabled = cancel.disabled = false;submit.disabled = !selectedFile;}
    }
  });
  window.addEventListener('pagehide', releaseSelection);
})();
