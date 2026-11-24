import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJiti} from 'jiti';
const jiti=createJiti(import.meta.url,{alias:{'@':new URL('../../src',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')}});
const {staffNavItems,staffHref}=await jiti.import('../../src/components/staff-dashboard/navigation.ts');
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
for(const company of ['alislah','thawabet','srp','mahmuda','ayman']){
 test(company+' Staff reuses its own existing leads, inbox, follow-ups and tasks routes',()=>{
  const items=staffNavItems(company,'synthetic-staff');
  for(const id of ['today','leads','inbox','followups'])assert.ok(items.some(i=>i.id===id));
  assert.equal(new Set(items.map(i=>i.id)).size,items.length);
  for(const item of items){const href=staffHref(company,item.id,undefined,'synthetic-staff');assert.ok(href.startsWith('/management/'));assert.ok(!href.includes('/admin'));if(company!=='alislah'&&['leads','inbox','followups'].includes(item.id))assert.ok(href.startsWith('/management/agencies/'+company+'?'));}
  const leads=new URL(staffHref(company,'leads','123'), 'http://localhost');
  assert.equal(leads.searchParams.get('view'),'leads');assert.equal(leads.searchParams.get('lead'),'123');
  assert.equal(staffHref(company,'leads','../other'),null);
 });
}
test('Calls uses the existing permitted Al Islah page; unsupported company call routes are not invented',()=>{
 assert.equal(staffHref('alislah','calls'),'/management/dashboard/whatsapp-calls');
 for(const c of ['srp','mahmuda','ayman','thawabet'])assert.equal(staffHref(c,'calls'),null);
});
test('Staff embedding does not replace other-role or Master layouts',()=>{
 assert.doesNotMatch(read('src/app/management/dashboard/LegacyWorkspace.tsx'),/return <main id="command-main"/);
 assert.match(read('src/app/management/dashboard/LegacyWorkspace.tsx'),/return <CommandShell profile=\{profile\}/);
 assert.match(read('src/components/companies/CompanyWorkspace.tsx'),/profile.role==='Staff'&&!embedded\?<Shell/);
 assert.match(read('src/components/live-chat/ChatWorkspace.tsx'),/data-staff-embedded=\{staffRuntime\?\.profile.role==='Staff'\|\|undefined\}/);
});
