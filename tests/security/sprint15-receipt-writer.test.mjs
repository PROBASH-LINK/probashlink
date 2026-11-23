import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {masterId} from '../fixtures/sprint12-master.mjs';
import {signInCentral} from '../fixtures/sprint13-central.mjs';
import {seedSprint15,financeId} from '../fixtures/sprint15-staff.mjs';
import {cashAccount,installReceiptWriter} from '../fixtures/sprint15-receipt-writer.mjs';

const source=process.env.SPRINT15_RECEIPT_SOURCE;
const keys=['finance.receipt.view','finance.receipt.create','finance.payment.verify','finance.payment.approve'];
const scalar=async(db,sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const options=db=>scalar(db,"select public.s15_staff_receipt_options('finance_staff','alislah','',0,20)");
const post=(db,request,expected,amount='123.45',id='1502',confirmed=true)=>scalar(db,
  "select public.s15_staff_receipt_create('finance_staff','alislah',$1,$2,$3,$4,$5,$6)",[id,cashAccount,request,amount,expected,confirmed]);
async function authorize(db,permissions) {
  await signInCentral(db,masterId);
  const res=await scalar(db,"select public.s11_set_agency_grant($1,'finance_staff','alislah','active',$2,null,true)",[financeId,permissions]);
  assert.equal(res.ok,true,JSON.stringify(res));
  await signInCentral(db,financeId);
}

// The archived dependency is optional in CI. The acceptance run supplies the pinned source directory.
test('staff wrapper and original cash-receipt writer post and journal once, with independent powers',
  {skip:source?false:'Set SPRINT15_RECEIPT_SOURCE to the reviewed receipt release db directory'}, async()=>{
  const db=new PGlite();
  try{
    await seedSprint15(db);
    await installReceiptWriter(db,source,financeId);
    await authorize(db,keys);
    const enabled=await options(db);
    assert.equal(enabled.available,true,JSON.stringify(enabled));
    const bound=enabled.passports.find(row=>row.id==='1502');
    assert.ok(bound?.revision&&enabled.accounts.some(a=>a.id===cashAccount));
    assert.ok(!enabled.passports.some(row=>row.id==='1501'));
    const request=randomUUID();
    async function balance(){await db.exec('reset role');return Number(await scalar(db,'select due from public.passport_list where id=1502'));}
    const before=await balance();
    for(const missing of ['finance.receipt.create','finance.payment.verify','finance.payment.approve']){
      await authorize(db,keys.filter(k=>k!==missing));
      await assert.rejects(post(db,request,bound.revision),e=>e.code==='42501');
    }
    await authorize(db,keys);
    for(const args of [['1.234'],['0'],['-1'],['NaN'],['10000000001'],['1000000'],[String(before)],['10.00','1501'],['10.00','1502',false]])
      await assert.rejects(post(db,request,bound.revision,...args));
    assert.equal(await balance(),before);
    await signInCentral(db,financeId);
    await post(db,request,bound.revision);
    await post(db,request,bound.revision);
    await assert.rejects(post(db,request,bound.revision,'124.45'));
    await assert.rejects(post(db,randomUUID(),bound.revision));
    assert.equal(await balance(),before-123.45);
    const ledger=await db.query(`select p.receipt_id,p.actor_id,p.gross_minor,p.charge_minor,j.amount_minor,r.status
      from receipt_accounts_private.receipt_posts p join receipt_accounts_private.journal j using(receipt_id)
      join public.money_receipts r on r.id=p.receipt_id where p.request_id=$1`,[request]);
    assert.equal(ledger.rows.length,1);
    assert.equal(ledger.rows[0].status,'Approved');
    assert.equal(ledger.rows[0].actor_id,financeId);
    assert.equal(Number(ledger.rows[0].amount_minor),12345);
    assert.equal(Number(ledger.rows[0].gross_minor),12345);
    assert.equal(Number(ledger.rows[0].charge_minor),0);
    assert.equal(Number(await scalar(db,"select count(*) from receipt_accounts_private.audit where request_id=$1 and action='receipt_posted'",[request])),1);
    assert.equal(Number(await scalar(db,"select count(*) from public.app_record_ownership where table_name='money_receipts' and record_id=$1 and assigned_user_id=$2 and verified_at is not null",[String(ledger.rows[0].receipt_id),financeId])),1);
  }finally{await db.close();}
});
