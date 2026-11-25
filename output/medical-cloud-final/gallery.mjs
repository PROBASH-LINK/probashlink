// Builds index.html (the four-mode comparison gallery) from capture-report.json.
//   node output/medical-cloud-final/gallery.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = dirname(fileURLToPath(import.meta.url));
const report = JSON.parse(readFileSync(join(out, 'capture-report.json'), 'utf8'));
const mockups = ['orders', 'partners', 'assignment', 'appointments', 'requirements', 'verification'];
mkdirSync(join(out, 'reference'), { recursive: true });
for (const m of mockups) {
  const src = join(out, '..', 'medical-mockup-final', 'reference', `${m}-mock.png`);
  if (existsSync(src)) copyFileSync(src, join(out, 'reference', `${m}-mock.png`));
}
const names = {
  overview: ['Sector dashboard', 'সেক্টর ড্যাশবোর্ড'], customer: ['Customer portal (command view)', 'গ্রাহক পোর্টাল'],
  orders: ['Order management', 'অর্ডার ব্যবস্থাপনা'], partners: ['Diagnostic partners', 'ডায়াগনস্টিক পার্টনার'],
  assignment: ['Partner assignment', 'পার্টনার বরাদ্দ'], appointments: ['Appointments & booking', 'অ্যাপয়েন্টমেন্ট ও বুকিং'],
  requirements: ['Required documents', 'প্রয়োজনীয় নথি'], verification: ['Document verification', 'নথি যাচাই'],
  results: ['Processing & results', 'প্রক্রিয়া ও ফলাফল'], complaints: ['Complaints & escalation', 'অভিযোগ ও এস্কেলেশন'],
  'portal-customer': ['Customer portal', 'গ্রাহক পোর্টাল'], 'portal-partner-apply': ['Partner application', 'পার্টনার আবেদন'],
  'portal-partner-dashboard': ['Partner dashboard', 'পার্টনার ড্যাশবোর্ড'], 'portal-partner-manager': ['Partner manager', 'পার্টনার ব্যবস্থাপনা'],
  'portal-finance': ['Finance & settlement', 'অর্থ ও নিষ্পত্তি'], 'portal-operations': ['Sector manager operations', 'সেক্টর ম্যানেজার কার্যক্রম'],
  'portal-marketing': ['Marketing & WhatsApp', 'মার্কেটিং ও হোয়াটসঅ্যাপ'],
};
const order = Object.keys(names);
const modes = [['bn', 'light', 'বাংলা · লাইট'], ['bn', 'dark', 'বাংলা · ডার্ক'], ['en', 'light', 'English · Light'], ['en', 'dark', 'English · Dark']];
const shot = (name, lang, theme, device) => report.captured.find((c) => c.name === name && c.lang === lang && c.theme === theme && c.device === device);
const fig = (src, caption) => src
  ? `<figure><a href="${src}" target="_blank" rel="noopener"><img loading="lazy" src="${src}" alt="${caption}"></a><figcaption>${caption}</figcaption></figure>`
  : `<figure class="missing"><div>—</div><figcaption>${caption}</figcaption></figure>`;
const sections = order.filter((n) => report.captured.some((c) => c.name === n)).map((n) => {
  const [en, bn] = names[n];
  const mock = mockups.includes(n) ? fig(`reference/${n}-mock.png`, 'মূল মকআপ · Original mockup') : '';
  const desktop = modes.map(([l, t, label]) => fig(shot(n, l, t, 'desktop')?.file, `${label} · ডেস্কটপ`)).join('');
  const mobile = modes.map(([l, t, label]) => fig(shot(n, l, t, 'mobile')?.file, `${label} · মোবাইল`)).join('');
  return `<section id="${n}"><h2>${bn} <small>${en}</small></h2>${mock ? `<div class="mock">${mock}</div>` : ''}
<h3>ডেস্কটপ · 1672 × 941</h3><div class="grid">${desktop}</div><h3>মোবাইল · 390 × 844</h3><div class="grid phone">${mobile}</div></section>`;
}).join('\n');
const index = order.filter((n) => report.captured.some((c) => c.name === n)).map((n) => `<a href="#${n}">${names[n][1]}</a>`).join('');
const palette = [
  ['Header deep blue (slip)', '#103F88', '#0C2A5C'], ['Bright blue', '#0B6DD1', '#2563EB'], ['Cyan accent', '#43D3EC', '#43D3EC'],
  ['Primary action', '#103F88', '#2158C4'], ['Canvas', '#F2F8FC', '#0B1526'], ['Card', '#FFFFFF', '#13213A'],
  ['Ice blue surface', '#E6F4FC', '#1A2C4A'], ['Primary text', '#183745', '#F1F6FB'], ['Secondary text', '#546C79', '#BCCBD8'],
  ['Divider', '#DCEAF2', '#2A3F5F'], ['Success', '#047857', '#34D399'], ['Warning', '#8A4B00', '#FBBF24'], ['Critical', '#B91C32', '#F87171'],
].map(([n, l, d]) => `<tr><td>${n}</td><td><i style="background:${l}"></i>${l}</td><td><i style="background:${d}"></i>${d}</td></tr>`).join('');
writeFileSync(join(out, 'index.html'), `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Medical চার মোড তুলনা</title><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet">
<style>
:root{--bg:#f1f5f9;--card:#fff;--ink:#182230;--muted:#4b5b70;--line:#e2e8f0;--teal:#103f88}
@media (prefers-color-scheme:dark){:root{--bg:#0f172a;--card:#1e293b;--ink:#f8fafc;--muted:#cbd5e1;--line:#334155;--teal:#8ab8ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 'Hind Siliguri',system-ui,sans-serif}
header{background:linear-gradient(108deg,#103f88,#0b6dd1);color:#fff;padding:24px 16px}header h1{margin:0;font-size:clamp(22px,3vw,34px)}header p{margin:4px 0 0;opacity:.92}
nav{position:sticky;top:0;z-index:2;display:flex;gap:6px;overflow-x:auto;padding:10px 16px;background:var(--card);border-bottom:1px solid var(--line)}
nav a{white-space:nowrap;padding:4px 10px;border-radius:99px;border:1px solid var(--line);color:var(--ink);text-decoration:none;font-size:14px}
main{max-width:1500px;margin:0 auto;padding:16px}section{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;margin:0 0 20px}
h2{margin:0 0 8px}h2 small{color:var(--muted);font-weight:400;font-size:15px}h3{font-size:15px;color:var(--muted);margin:14px 0 8px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}.grid.phone{grid-template-columns:repeat(auto-fill,minmax(160px,1fr))}
.mock{max-width:620px}figure{margin:0}figure img{width:100%;display:block;border-radius:10px;border:1px solid var(--line)}
figcaption{font-size:13px;color:var(--muted);margin-top:4px}.missing div{display:grid;place-items:center;aspect-ratio:16/9;border:1px dashed var(--line);border-radius:10px}
table{border-collapse:collapse;width:100%;max-width:640px}td{padding:6px 8px;border-bottom:1px solid var(--line);font-size:14px}td i{display:inline-block;width:16px;height:16px;border-radius:4px;margin-right:8px;vertical-align:-3px;border:1px solid #0003}
</style></head><body><header><h1>মেডিকেল কমান্ড সেন্টার · চার মোডের তুলনা</h1>
<p>রঙ: মালিকের medical-slip.pdf অনুযায়ী গাঢ় নীল · বাংলা/ইংরেজি × লাইট/ডার্ক · লোকাল প্রিভিউর কৃত্রিম নমুনা · কোনো ব্যক্তিগত তথ্য নেই। ছবিতে ক্লিক করলে পূর্ণ আকারে খুলবে।</p></header>
<nav>${index}<a href="#palette">রঙের তালিকা</a></nav><main>${sections}
<section id="palette"><h2>ডিজাইন টোকেন <small>medical-slip.pdf থেকে মাপা (মালিকের সিদ্ধান্ত, ২৬ নভেম্বর)</small></h2>
<table><tr><td><b>টোকেন</b></td><td><b>লাইট</b></td><td><b>ডার্ক</b></td></tr>${palette}</table>
<p>বাংলা ফন্ট: Hind Siliguri · ইংরেজি ফন্ট: Plus Jakarta Sans</p></section></main></body></html>`);
console.log('gallery written with', report.captured.length, 'screenshots');
