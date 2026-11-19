import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import {createJiti} from 'jiti';
const jiti=createJiti(import.meta.url,{alias:{'@':path.resolve('src')}});
const {validNotificationSnapshot}=await jiti.import('../../src/lib/mobile/notifications.ts');
for(const company of ['alislah','thawabet','srp','mahmuda','ayman']){
 test(company+' notification snapshots are bound to the caller’s authorized company list',()=>{
  const foreign=company==='alislah'?'mahmuda':'alislah';
  const value={company,companies:[company],userId:'example',complete:true,revision:'1234567890123456',generatedAt:'2026-11-20T00:00:00Z',since:'2026-11-01T00:00:00Z',counts:{leads:0,messages:0,notices:0,total:0},targets:[]};
  const valid=(overrides={},expected=company)=>validNotificationSnapshot({...value,...overrides},'example',expected,[company]);
  assert.equal(valid(),true);
  assert.equal(valid({company:null},null),true);
  assert.equal(valid({companies:[company,foreign]}),false);
  assert.equal(valid({companies:[foreign]}),false);
  assert.equal(valid({companies:[]}),false);
  assert.equal(valid({companies:[company,company]}),false);
  assert.equal(valid({userId:'other'}),false);
  const target={company:foreign,kind:'lead',id:'13',unread:false};
  assert.equal(valid({targets:[target]}),true);
  assert.equal(valid({targets:[{...target,unread:true}]}),false);
 });
}
