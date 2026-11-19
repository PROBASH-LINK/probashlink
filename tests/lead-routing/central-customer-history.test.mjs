import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { setup } from './central-marketplace-fixture.mjs';

test('explicit website inquiries are replay-safe and each assignee sees only their own customer history', async () => {
  const db = new PGlite();
  try {
    const users = await setup(db);
    const session = 'b'.repeat(64);
    const submit = async (id, agency, { country = 'saudi', work = 'drive', service = 'driver', separate = true, parent = null } = {}) => {
      const result = await db.query('select public.app_marketplace_web_inquiry($1,$2,$3,$4,$5,$6,$7,$8,false,$9) as receipt',
        [session,id,country,work,service,agency,'A customer question',parent,separate]);
      return result.rows[0].receipt;
    };
    const requestIds = Array.from({length:4}, () => randomUUID());
    await db.exec('set role service_role');
    for (const [index,id] of requestIds.entries()) {
      const agency = index === 3 ? 'agency-seven' : 'agency-six';
      assert.deepEqual(await submit(id,agency), {receipt:id,state:'assigned'});
      assert.deepEqual(await submit(id,agency), {receipt:id,state:'assigned'});
    }
    const generic = { country:null,work:null,service:null };
    assert.equal((await submit(randomUUID(),null,generic)).state,'review');
    assert.equal((await submit(randomUUID(),null,generic)).state,'review');
    await assert.rejects(submit(requestIds[0],'agency-six',{separate:false}), e => e.code === '23505');
    await assert.rejects(submit(randomUUID(),'agency-six',{parent:requestIds[0]}), e => e.code === '22023');
    await db.exec('reset role');
    const { rows:inquiries } = await db.query('select id::text,agency,staff from lead_routing.conversation order by id');
    assert.equal(inquiries.length,6);
    assert.deepEqual(inquiries.map(i => [i.agency,i.staff]),[
      ['agency-six','one'],['agency-six','two'],['agency-six','one'],['agency-seven','one'],[null,null],[null,null],
    ]);
    const { rows:identities } = await db.query('select count(*)::int as total from lead_routing.marketplace_customer_identity');
    assert.deepEqual(identities,[{total:1}]);
    await db.exec('set role authenticated');
    const selectOwner = (agency,staff) => db.query("select set_config('test.subject',$1,false)",[users[agency+staff]]);
    const read = async (agency,id, before=null) => (await db.query(
      'select public.app_marketplace_customer_profile($1,$2,$3) as profile',[agency,id,before])).rows[0].profile;
    await selectOwner('agency-six','one');
    const own = await read('agency-six',inquiries[0].id);
    assert.match(own.customer,/^[a-f0-9]{64}$/);
    assert.equal(own.channel,'website');
    assert.deepEqual(own.inquiries.map(i=>i.id),[inquiries[2].id,inquiries[0].id]);
    assert.equal((await read('agency-six',inquiries[2].id)).customer,own.customer);
    assert.deepEqual((await read('agency-six',inquiries[2].id,inquiries[2].id)).inquiries.map(i=>i.id),[inquiries[0].id]);
    await assert.rejects(read('agency-six',inquiries[1].id),e=>e.code==='42501');
    await assert.rejects(read('agency-seven',inquiries[3].id),e=>e.code==='42501');
    await assert.rejects(db.query('select * from lead_routing.marketplace_customer_identity'),e=>e.code==='42501');
    await selectOwner('agency-seven','one');
    const other = await read('agency-seven',inquiries[3].id);
    assert.notEqual(other.customer,own.customer);
    assert.deepEqual(other.inquiries.map(i=>i.id),[inquiries[3].id]);
    await db.exec('reset role');
    await db.exec("update lead_routing.marketplace_member set active=false where agency='agency-seven' and staff='one'");
    await db.exec('set role authenticated');
    await assert.rejects(read('agency-seven',inquiries[3].id),e=>e.code==='42501');
  } finally {
    await db.close();
  }
});

test('unconfirmed preferences stay queued and a verified catalog selection completes the original inquiry', async () => {
  const db = new PGlite();
  try {
    await setup(db);
    const session='d'.repeat(64), initial=randomUUID();
    const web = async (id, country, work, service, parent=null) => (await db.query(
      'select public.app_marketplace_web_inquiry($1,$2,$3,$4,$5,null,$6,$7,false,false) as r',
      [session,id,country,work,service,'Job information',parent])).rows[0].r;
    await db.exec('set role service_role');
    assert.equal((await web(initial,'saudi',null,null)).state,'review');
    assert.equal((await web(randomUUID(),'saudi','drive','driver',initial)).state,'assigned');
    const unknown=randomUUID();
    assert.equal((await web(unknown,'unlisted-country','unlisted-job',null)).state,'review');
    assert.equal((await web(randomUUID(),'unlisted-country','unlisted-job',null,unknown)).state,'review');
    await assert.rejects(web(randomUUID(),'unlisted-country','unlisted-job','driver'),e=>e.code==='22023');
    await assert.rejects(web(randomUUID(),'saudi','drive','driver',unknown),e=>e.code==='22023');
    const inbound=async (event,body) => (await db.query('select public.app_marketplace_whatsapp($1,$2,$3,now(),$4) as lane',
      ['1316430438228100',event,'000001111111',{text:body,type:'text'}])).rows[0].lane;
    assert.equal(await inbound('wamid.initial','Hello'),'central');
    assert.equal(await inbound('wamid.clarify','Can you help with a job?'),'central');
    assert.equal(await inbound('wamid.selection','PL-INQUIRY saudi drive driver agency-seven'),'central');
    await db.exec('reset role');
    const {rows}=await db.query(`select i.channel,i.country,i.work,c.staff,c.pending_reason,
      (select count(*)::int from lead_routing.event e where e.conversation=c.id) as messages
      from lead_routing.marketplace_inquiry i join lead_routing.conversation c on c.id=i.conversation order by c.id`);
    assert.deepEqual(rows,[
      {channel:'website',country:'saudi',work:'drive',staff:'one',pending_reason:null,messages:2},
      {channel:'website',country:'unlisted-country',work:'unlisted-job',staff:null,pending_reason:'inquiry_context_required',messages:2},
      {channel:'whatsapp',country:'saudi',work:'drive',staff:'one',pending_reason:null,messages:3},
    ]);
    assert.equal((await db.query('select count(*)::int as n from lead_routing.marketplace_customer_identity')).rows[0].n,2);
    assert.equal((await db.query('select count(*)::int as n from public.routing_worker_claim()')).rows[0].n,0);
  } finally {
    await db.close();
  }
});
