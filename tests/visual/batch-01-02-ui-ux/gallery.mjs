// Builds index.html — the Batch 01 & 02 before/after, four-mode comparison gallery —
// from before/capture-report.json and after/capture-report.json.
//   node tests/visual/batch-01-02-ui-ux/gallery.mjs [--dir=output/batch-01-02-ui-ux]
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map(a => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || 'true']; }));
const out = resolve(args.dir ?? 'output/batch-01-02-ui-ux');
const load = name => existsSync(join(out, name, 'capture-report.json')) ? JSON.parse(readFileSync(join(out, name, 'capture-report.json'), 'utf8')) : {captured: [], problems: []};
const before = load('before'), after = load('after');

const names = {
  login: ['Sign in', 'সাইন ইন', 'Sprint 01 · Security'],
  'my-workspaces': ['My workspaces / permissions', 'আমার কর্মক্ষেত্র ও অনুমতি', 'Sprint 11 · Access control'],
  'master-overview': ['Master · Executive overview', 'মাস্টার · নির্বাহী সারসংক্ষেপ', 'Sprint 12 · Master Dashboard'],
  'master-administration': ['Master · Administration', 'মাস্টার · প্রশাসন', 'Sprint 12'],
  'master-agencies': ['Master · Agency management', 'মাস্টার · এজেন্সি ব্যবস্থাপনা', 'Sprint 03 / 12'],
  'master-users': ['Master · Users & permissions', 'মাস্টার · ব্যবহারকারী ও অনুমতি', 'Sprint 04 / 12'],
  'master-audit': ['Master · Audit & security', 'মাস্টার · অডিট ও নিরাপত্তা', 'Sprint 12 / 17'],
  'master-control': ['Master · Control center', 'মাস্টার · নিয়ন্ত্রণ কেন্দ্র', 'Sprint 09 (fixture redirects to overview)'],
  'master-companies': ['Master · Agencies & inbox', 'মাস্টার · এজেন্সি ও ইনবক্স', 'Sprint 03 (fixture redirects)'],
  'master-finance': ['Master · Finance', 'মাস্টার · অর্থ ও হিসাব', 'Sprint 02 (fixture redirects)'],
  'central-overview': ['Central · Overview', 'সেন্ট্রাল · সারসংক্ষেপ', 'Sprint 13'],
  'central-finance': ['Central · Finance', 'সেন্ট্রাল · আর্থিক তথ্য', 'Sprint 02 / 13'],
  'central-tasks': ['Central · Tasks', 'সেন্ট্রাল · কাজ', 'Sprint 13'],
  'agency-overview': ['Agency Admin · Overview', 'এজেন্সি অ্যাডমিন · সারসংক্ষেপ', 'Sprint 14'],
  'agency-staff': ['Agency Admin · Staff', 'এজেন্সি অ্যাডমিন · কর্মী', 'Sprint 04 / 14'],
  'agency-recruitment': ['Agency Admin · Recruitment', 'এজেন্সি অ্যাডমিন · নিয়োগ ও প্রসেসিং', 'Sprint 05 / 14'],
  'agency-finance': ['Agency Admin · Finance', 'এজেন্সি অ্যাডমিন · আর্থিক তথ্য', 'Sprint 06 / 14'],
  'staff-finance-overview': ['Finance Staff · Overview', 'অর্থ বিভাগের কর্মী · সারসংক্ষেপ', 'Sprint 15'],
  'staff-finance-receipts': ['Finance Staff · Money receipts', 'অর্থ বিভাগের কর্মী · মানি রসিদ', 'Sprint 06 / 15'],
  'staff-operations-passport': ['Operations Staff · Passports', 'অপারেশন কর্মী · পাসপোর্ট', 'Sprint 05 / 15'],
  'staff-operations-tasks': ['Operations Staff · Tasks', 'অপারেশন কর্মী · কাজ', 'Sprint 07 / 15'],
  'staff-leader-team': ['Team Leader · Team', 'টিম লিডার · দল', 'Sprint 07 / 15'],
  'marketing-overview': ['Marketing · Overview', 'মার্কেটিং · সারসংক্ষেপ', 'Sprint 16'],
  'marketing-leads': ['Marketing · Leads', 'মার্কেটিং · লিড', 'Sprint 16'],
  'audit-center': ['Audit Center', 'অডিট কেন্দ্র', 'Sprint 17'],
  'audit-center-master': ['Audit Center · Master scope', 'অডিট কেন্দ্র · মাস্টার পরিসর', 'Sprint 17'],
  'workflow-center': ['Workflow & Approval Center', 'কাজ ও অনুমোদন কেন্দ্র', 'Sprint 18'],
  'workflow-center-finance': ['Workflow · Finance Staff', 'কাজ ও অনুমোদন · অর্থ বিভাগের কর্মী', 'Sprint 18'],
};
const order = Object.keys(names).filter(n => after.captured.some(c => c.name === n) || before.captured.some(c => c.name === n));
const modes = [['bn', 'light', 'বাংলা · লাইট'], ['bn', 'dark', 'বাংলা · ডার্ক'], ['en', 'light', 'English · Light'], ['en', 'dark', 'English · Dark']];
const shot = (set, name, lang, theme, device) => set.captured.find(c => c.name === name && c.lang === lang && c.theme === theme && c.device === device);
const fig = (dir, c, caption) => c
  ? `<figure${c.horizontalOverflow ? ' class="warn"' : ''}><a href="${dir}/${c.file}" target="_blank" rel="noopener" data-full="${dir}/${c.file}"><img loading="lazy" src="${dir}/${c.file}" alt="${caption}"></a><figcaption>${caption}${c.horizontalOverflow ? ' · overflow!' : ''}</figcaption></figure>`
  : `<figure class="missing"><div>—</div><figcaption>${caption}</figcaption></figure>`;
const esc = v => String(v).replace(/[&<>]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[ch]));
const sections = order.map(n => {
  const [en, bn, sprint] = names[n];
  const originals = [['en', 'desktop', 'Original · English · Desktop'], ['bn', 'desktop', 'Original · বাংলা · Desktop'], ['en', 'mobile', 'Original · Mobile']]
    .map(([l, d, cap]) => fig('before', shot(before, n, l, 'light', d), cap)).join('');
  const desktop = modes.map(([l, t, label]) => fig('after', shot(after, n, l, t, 'desktop'), `${label} · ডেস্কটপ 1440`)).join('');
  const mobile = modes.map(([l, t, label]) => fig('after', shot(after, n, l, t, 'mobile'), `${label} · মোবাইল 390`)).join('');
  return `<section id="${n}"><h2>${esc(bn)} <small>${esc(en)} · ${esc(sprint)}</small></h2>
<h3>আগের ডিজাইন · Original</h3><div class="grid three">${originals}</div>
<h3>নতুন ডিজাইন · ডেস্কটপ 1440 × 900</h3><div class="grid">${desktop}</div>
<h3>নতুন ডিজাইন · মোবাইল 390 × 844</h3><div class="grid phone">${mobile}</div></section>`;
}).join('\n');
const index = order.map(n => `<a href="#${n}">${esc(names[n][1])}</a>`).join('');
const palette = [
  ['Royal Navy · brand, rail, ink', '#0B1533', '#060C22 (rail)'], ['Electric Cyan · accent', '#00C8E8', '#00C8E8'], ['Deep blue · primary action', '#103F88', '#00C8E8 (primary)'],
  ['Bright blue · info / hero end', '#0B6DD1', '#6AA8FF'], ['Cool Silver · lines / muted on navy', '#A6BED1', '#34457A'], ['Canvas', '#F3F6FA', '#0A1128'], ['Card', '#FFFFFF', '#111B3A'],
  ['Raised', '#E9EFF6', '#182452'], ['Primary text', '#0B1533', '#F5F8FC'], ['Secondary text', '#4B5B75', '#B9C7DA'], ['Divider', '#DCE4EE', '#233061'],
  ['Success', '#047857', '#34D399'], ['Warning', '#9A4F00', '#FBBF24'], ['Critical', '#B91C32', '#F87171'], ['Violet', '#6D28D9', '#C4B5FD'],
].map(([n, l, d]) => `<tr><td>${n}</td><td><i style="background:${l.split(' ')[0]}"></i>${l}</td><td><i style="background:${d.split(' ')[0]}"></i>${d}</td></tr>`).join('');
const problems = [...before.problems.map(p => 'before · ' + p), ...after.problems.map(p => 'after · ' + p)];
writeFileSync(join(out, 'index.html'), `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PROBASH LINK · Batch 01 & 02 · চার মোড তুলনা</title><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet">
<style>
:root{--bg:#f3f6fa;--card:#fff;--ink:#0b1533;--muted:#4b5b75;--line:#dce4ee;--brand:#103f88;--accent:#00c8e8}
*{box-sizing:border-box}body{margin:0;font:15px/1.6 'Hind Siliguri',system-ui,sans-serif;background:var(--bg);color:var(--ink)}
header{background:#0b1533;color:#f5f8fc;padding:28px clamp(16px,4vw,48px)}header h1{margin:0;font-size:clamp(22px,3vw,34px)}header p{margin:6px 0 0;color:#a6bed1}
nav.index{display:flex;flex-wrap:wrap;gap:6px;padding:14px clamp(16px,4vw,48px);background:var(--card);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5}
nav.index a{font-size:13px;padding:6px 10px;border:1px solid var(--line);border-radius:999px;color:var(--brand);text-decoration:none}nav.index a:hover{border-color:var(--brand)}
main{padding:12px clamp(16px,4vw,48px) 60px;display:grid;gap:40px}section{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px}
h2{margin:0 0 6px;font-size:22px}h2 small{display:block;color:var(--muted);font-weight:400;font-size:14px}h3{margin:20px 0 10px;font-size:15px;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.grid.three{grid-template-columns:repeat(3,minmax(0,1fr))}.grid.phone{grid-template-columns:repeat(4,minmax(0,1fr))}
figure{margin:0;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#f7f9fc}figure a{display:block;aspect-ratio:16/10;overflow:hidden;background:#e9eff6}
.phone figure a{aspect-ratio:9/16}figure img{width:100%;height:100%;object-fit:cover;object-position:top;display:block;transition:transform .2s}figure a:hover img{transform:scale(1.02)}
figcaption{padding:8px 10px;font-size:12px;color:var(--muted)}figure.warn figcaption{color:#b91c32;font-weight:600}figure.missing div{display:grid;place-items:center;aspect-ratio:16/10;color:#a6bed1;font-size:24px}
table{border-collapse:collapse;width:100%;max-width:760px}td{padding:8px 10px;border-bottom:1px solid var(--line);font-size:14px}td i{display:inline-block;width:16px;height:16px;border-radius:5px;margin-right:8px;vertical-align:-3px;border:1px solid #0b153322}
dialog{border:0;padding:0;max-width:96vw;max-height:96vh;background:#0b1533;border-radius:12px}dialog img{max-width:96vw;max-height:92vh;display:block;object-fit:contain}dialog::backdrop{background:#0b1533cc}
.meta{color:var(--muted);font-size:13px}.problems{font-size:13px;color:#b91c32}
@media(max-width:1000px){.grid,.grid.three,.grid.phone{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style></head><body>
<header><h1>PROBASH LINK · Batch 01 & 02 · World-class enterprise UI/UX</h1><p>আগের ডিজাইন বনাম নতুন ডিজাইন · বাংলা/English × Light/Dark · ডেস্কটপ ও মোবাইল · কৃত্রিম fixture তথ্য (কোনো গ্রাহক, পাসপোর্ট বা আর্থিক তথ্য নেই)</p>
<p class="meta">before: ${esc(before.capturedAt ?? '—')} (${before.captured.length} shots) · after: ${esc(after.capturedAt ?? '—')} (${after.captured.length} shots)</p></header>
<nav class="index">${index}</nav>
<main>
<section><h2>ব্র্যান্ড প্যালেট <small>Royal Navy · Electric Cyan · Pure White · Cool Silver, medical-slip deep→bright blue as secondary accent</small></h2>
<table><tr><td></td><td><b>Light</b></td><td><b>Dark</b></td></tr>${palette}</table>
${problems.length ? `<h3>Capture notes</h3><ul class="problems">${problems.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}</section>
${sections}
</main>
<dialog id="zoom"><img alt=""></dialog>
<script>
const dlg=document.getElementById('zoom'),img=dlg.querySelector('img');
document.querySelectorAll('figure a[data-full]').forEach(a=>a.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey)return;e.preventDefault();img.src=a.dataset.full;dlg.showModal();}));
dlg.addEventListener('click',()=>dlg.close());
</script></body></html>`);
console.log('gallery written', join(out, 'index.html'), order.length, 'pages');
