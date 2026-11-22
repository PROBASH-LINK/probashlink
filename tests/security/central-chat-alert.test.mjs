import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {unreadTotalIncreased} from '../../src/lib/live-chat/notification-sound.ts';

test('a Central assignment or message alerts only when the same reader gains unread messages',()=>{
  const rows=[{id:'11',unread:2,lastAt:'2026-11-21T10:00:00Z'}];
  const staff={owner:'reader:staff:false:all',total:2,rows};
  assert.equal(unreadTotalIncreased(null,staff),false,'first load is silent');
  assert.equal(unreadTotalIncreased(staff,{...staff,total:3}),true,'new assignment or customer message');
  assert.equal(unreadTotalIncreased(staff,{...staff,total:2}),false,'refresh without news');
  assert.equal(unreadTotalIncreased(staff,{...staff,total:0,rows:[{...rows[0],unread:0}]}),false,'reading a chat');
  assert.equal(unreadTotalIncreased(staff,{owner:'reader:agency:false:all',total:9}),false,'changed scope');
  assert.equal(unreadTotalIncreased(staff,{owner:'other:staff:false:all',total:9}),false,'changed account');
  assert.equal(unreadTotalIncreased(staff,{owner:'reader:staff:true:all',total:9}),false,'changed ownership filter');
  assert.equal(unreadTotalIncreased(staff,{owner:'reader:staff:false:more',total:9}),false,'loaded more rows');
  // The total alone can hide news: one chat read while another receives a message.
  assert.equal(unreadTotalIncreased({...staff,total:3,rows:[rows[0],{id:'12',unread:1,lastAt:'2026-11-21T10:05:00Z'}]},
    {...staff,total:3,rows:[{...rows[0],unread:3},{id:'12',unread:0,lastAt:'2026-11-21T10:05:00Z'}]}),true,'an existing chat gained unread');
  assert.equal(unreadTotalIncreased({...staff,total:3,rows:[rows[0],{id:'12',unread:1,lastAt:'2026-11-21T10:05:00Z'}]},
    {...staff,total:3,rows:[{...rows[0],unread:0},{id:'13',unread:3,lastAt:'2026-11-21T10:09:00Z'}]}),true,'a newer chat with unread appeared');
  assert.equal(unreadTotalIncreased({...staff,total:3,rows:[rows[0],{id:'12',unread:1,lastAt:'2026-11-21T10:05:00Z'}]},
    {...staff,total:3,rows:[{...rows[0],unread:2},{id:'10',unread:1,lastAt:'2026-11-21T09:00:00Z'}]}),false,'an older chat scrolled into view');
});

test('main CHATS feeds the Central unread rows into the same alert as native chats, whichever panel is open',async()=>{
  const source=await readFile(new URL('../../src/components/live-chat/ChatWorkspace.tsx',import.meta.url),'utf8');
  assert.match(source,/useMahmudaChatFeed\(!companyAccessError\?centralChats:undefined,/);
  assert.match(source,/rows:centralUnreadRows\.map\(row=>\(\{id:row\.id,unread:row\.unread,lastAt:row\.lastAt\}\)\)/);
  assert.match(source,/if\(unreadTotalIncreased\(centralUnreadSnapshot\.current,next\)\)playChatAlert\(\);/);
  assert.match(source,/centralChats\.actor\+':'\+centralChats\.scope\+':'\+\(centralFiltersMatch&&inboxFilter==='mine'\)\+':'\+\(centralFeed\.page\?\.next\?'more':'all'\)/);
});
