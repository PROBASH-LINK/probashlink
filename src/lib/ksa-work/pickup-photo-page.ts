import 'server-only';
import {randomBytes} from 'node:crypto';
import {tripHeaders} from './trip-access';

type PhotoContext = {
  passengerName: string;
  passportNumber: string | null;
  representative: string;
  canUpload: boolean;
  uploaded: boolean;
  received: boolean;
  arrivalAt: string | null;
  groupStatus: string | null;
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[char]!);

const style = `
*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;padding:16px;background:radial-gradient(ellipse at 25% 15%,#f3f1fb,transparent 56%),#edf1f7;color:#1a2d46;font:15px/1.55 system-ui,sans-serif}
main{width:min(100%,404px);border:1px solid #d6ddec;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 17px 45px #222e4e1c,0 3px 9px #24345512,inset 0 1px #fff}
header{display:flex;align-items:center;justify-content:space-between;padding:15px 19px;background:linear-gradient(110deg,#eee8fb,#edf0ff 55%,#e4f3fc);border-bottom:1px solid #dde3ef;box-shadow:inset 0 1px #fff9}h1{font-size:19px;line-height:1.4;margin:0}header small{font-size:11px;color:#626c81}section{padding:17px 19px 18px}.person{display:flex;align-items:baseline;gap:8px;overflow-wrap:anywhere;margin:0 0 13px}.person span{font-size:12px;color:#626c80}.person strong{font-size:15px}
button,.choose,a{font:inherit}button,.choose{border:1px solid #cfd8e6;border-radius:8px;min-height:41px;padding:7px 12px;cursor:pointer}button{background:#fff;color:#29405c}button.primary{color:#fff;background:linear-gradient(135deg,#4a4e8f,#305d86);border-color:#485d85;box-shadow:inset 0 1px #ffffff35,0 2px 5px #3a4a711e}button:disabled{cursor:default;opacity:.5}
.choose{display:flex;align-items:center;gap:8px;justify-content:center;border-style:dashed;color:#3d4d73;background:linear-gradient(105deg,#f9faff,#f4f7fc);box-shadow:inset 0 1px #fff}.choose svg{width:17px;height:17px}.native{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.native:focus-visible+.choose,button:focus-visible,a:focus-visible{outline:2px solid #536fb1;outline-offset:3px}.native:disabled+.choose{opacity:.65;cursor:default}
.actions{display:flex;justify-content:flex-end;gap:6px;margin-top:10px}.selected{display:block;width:100%;max-height:32vh;object-fit:contain;border-radius:8px;margin-top:10px;background:#f3f5f8}footer{padding:12px 19px 13px;border-top:1px solid #e1e7ef;background:linear-gradient(105deg,#f7f5fc,#f3f8fb);font-size:12px;color:#4d596b}#status:not(:empty),.notice{margin:10px 0 0;font-size:14px}.error{color:#952e37}a{display:inline-block;margin-top:8px;color:#3e5180}p:empty{display:none}[hidden]{display:none!important}`;
const photoNote = 'ছবি জমা দিলে যাত্রী রিসিভ নিশ্চিত হবে। ছবিটি AL ISLAH Staff Group-এ যাবে।';
const groupLabels: Record<string,string> = {
    pending:'AL ISLAH Staff Group-এ পাঠানোর অপেক্ষায়।',
    sending:'AL ISLAH Staff Group-এ ছবি পাঠানো হচ্ছে।',
    accepted:'গ্রুপে পাঠানোর অনুরোধ WhatsApp গ্রহণ করেছে।',
    failed:'গ্রুপে ছবি পাঠানো যায়নি।',
    unknown:'গ্রুপে ছবিটি পৌঁছেছে কি না এখনও নিশ্চিত হয়নি।',
};

const captions = {
  bn:{title:'রিসিভের ছবি',sample:'নমুনা',passenger:'যাত্রী',passport:'পাসপোর্ট নম্বর',missing:'পাওয়া যায়নি',note:photoNote,choose:'ছবি বেছে নিন',selected:'বেছে নেওয়া ছবি',cancel:'বাতিল',submit:'ছবি জমা দিন',saved:'ছবি জমা হয়েছে।',received:'যাত্রী রিসিভ নিশ্চিত হয়েছে।',unverified:'রিসিভের অবস্থা যাচাই করা যায়নি।',none:'গ্রুপে পাঠানোর অবস্থা এখনও পাওয়া যায়নি।',before:'রিসিভের বার্তা কার্যকর হলে ছবি দেওয়া যাবে।',arrival:'যাত্রীর নির্ধারিত আগমন (সৌদি সময়)',done:'যাত্রী রিসিভ আগেই নিশ্চিত হয়েছে।',refresh:'সর্বশেষ অবস্থা দেখুন'},
  en:{title:'Pickup photo',sample:'Sample',passenger:'Passenger',passport:'Passport number',missing:'Unavailable',note:'Submitting a photo confirms receipt of the passenger. The photo will go to AL ISLAH Staff Group.',choose:'Choose photo',selected:'Selected photo',cancel:'Cancel',submit:'Submit photo',saved:'Photo submitted.',received:'Passenger pickup confirmed.',unverified:'Pickup status could not be verified.',none:'Group status is unavailable.',before:'You can submit a photo when the arrival reminder is active.',arrival:'Scheduled arrival (Saudi time)',done:'Passenger pickup was already confirmed.',refresh:'Check latest status'}
};
const englishGroupLabels:Record<string,string>={pending:'Queued for AL ISLAH Staff Group.',sending:'Sending to AL ISLAH Staff Group.',accepted:'WhatsApp accepted the group send request.',failed:'The photo could not be sent to the group.',unknown:'Delivery to the group has not been confirmed.'};
export function renderPickupPhotoPage(context: PhotoContext, token: string | null,lang:'bn'|'en'='bn') {
  const sample = token === null;
  const t=captions[lang], groups=lang==='en'?englishGroupLabels:groupLabels;
  const pagePath='/trip/alislah/pickup-photo/'+(token?encodeURIComponent(token):'sample');
  const other=lang==='bn'?'en':'bn';
  const canSubmit = !sample && context.canUpload && !context.uploaded;
  const nonce = randomBytes(16).toString('base64');
  const label = escapeHtml(context.passengerName || t.missing);
  let controls: string;
  if (context.uploaded) {
    const receipt = context.received ? t.received : t.unverified;
    controls = '<p class="notice" role="status">'+t.saved+' '+receipt+'</p><p>'+(context.groupStatus && Object.hasOwn(groups,context.groupStatus)?groups[context.groupStatus]:t.none)+'</p>';
  } else if (!sample && !canSubmit) {
    const arrival = context.arrivalAt ? new Date(context.arrivalAt) : null;
    const when = arrival && Number.isFinite(arrival.getTime()) ? new Intl.DateTimeFormat(lang==='bn'?'bn-BD':'en-GB',{timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short'}).format(arrival) : '';
    controls = '<p class="notice">'+t.before+(when?' '+t.arrival+' · '+escapeHtml(when):'')+'</p>';
  } else {
    controls = `<div id="controls"${sample ? ' data-sample="true"' : ''}${canSubmit ? ` data-endpoint="/api/ksa/pickup-photo/${encodeURIComponent(token!)}" data-group-labels="${escapeHtml(JSON.stringify(groups))}"` : ''}>
      <input id="photo-file" class="native" type="file" accept="image/*" aria-label="${t.choose}">
      <label class="choose" for="photo-file"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="m8 6 2-3h4l2 3"/><circle cx="12" cy="13" r="3"/></svg>${t.choose}</label>
      <img id="preview" class="selected" alt="${t.selected}" hidden>
      <div class="actions"><button type="button" id="clear" hidden>${t.cancel}</button><button type="button" id="submit" class="primary" disabled>${t.submit}</button></div>
    </div>`;
  }
  const body = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>${t.title} · AL ISLAH</title><style>${style}</style></head><body><main>
    <header><div><small>AL ISLAH${sample?' · '+t.sample:''}</small><h1>${t.title}</h1></div><a href="${pagePath}?lang=${other}" lang="${other}" rel="noreferrer">${other==='bn'?'বাংলা':'English'}</a></header><section>
    <p class="person"><span>${t.passenger}</span><strong>${label}</strong></p>
    <p class="person"><span>${t.passport}</span><bdi>${escapeHtml(context.passportNumber||t.missing)}</bdi></p>
    ${context.received&&!context.uploaded?'<p class="notice">'+t.done+'</p>':''}
    ${controls}<p id="status" role="status" aria-live="polite"></p>
    ${!sample?`<a id="refresh" href="${pagePath}?lang=${lang}" rel="noreferrer"${context.uploaded?'':' hidden'}>${t.refresh}</a>`:''}</section>
    ${!context.uploaded?`<footer id="photo-note">${t.note}</footer>`:''}
    ${canSubmit||sample?`<script nonce="${nonce}" src="/ksa-pickup-photo.js" defer></script>`:''}</main></body></html>`;
  return new Response(body,{headers:{...tripHeaders,'Content-Type':'text/html; charset=utf-8','Content-Language':lang,
    'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; img-src blob:; script-src 'nonce-${nonce}'; connect-src ${sample?"'none'":"'self'"}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`}});
}
