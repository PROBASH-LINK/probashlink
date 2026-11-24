import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {seedSprint18,signInWorkflow,setWorkflowGrant,masterId,agencyAdminId,financeId} from '../fixtures/sprint18-workflows.mjs';
import {cashAccount,installReceiptWriter} from '../fixtures/sprint15-receipt-writer.mjs';

const source=process.env.SPRINT15_RECEIPT_SOURCE;
const agency='alislah',maker='finance_staff',verifier='agency_admin',approver='master_admin';
const scalar=async(db,sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];

test('receipt workflow requires three current people before one explicit, atomic and attributable native posting',
  {skip:source?false:'Provide the reviewed native receipt migration directory'},async()=>{
    const db=new PGlite();
    const sign=id=>signInWorkflow(db,id);
    const read=(role,view,module=null)=>scalar(db,'select public.s18_workflow_read($1,$2,$3,null,$4,0,25,null)',[role,agency,view,module]);
    const command=(role,body)=>scalar(db,'select public.s18_workflow_action($1,$2,$3::jsonb)',[role,agency,{confirmed:true,requestId:randomUUID(),...body}]);
    const keys=async id=>{await db.exec('reset role');return scalar(db,'select permissions from app_private.s11_agency_grants where user_id=$1 and agency_id=$2',[id,agency]);};
    const ledger=async id=>{
      await db.exec('reset role');
      return (await db.query(`select j.amount_minor,p.actor_id from receipt_accounts_private.receipt_posts p
        join receipt_accounts_private.journal j using(receipt_id) where p.request_id=(select posting_request from app_private.s18_receipt_terms where task_id=$1)`,[id])).rows;
    };
    try{
      await seedSprint18(db);await installReceiptWriter(db,source,financeId);
      const base=await keys(agencyAdminId),checker=[...new Set([...base,'finance.view','finance.receipt.view','finance.payment.verify','finance.payment.approve','workflow.approve'])];
      await sign(masterId);await setWorkflowGrant(db,agencyAdminId,verifier,checker);
      await sign(financeId);
      const subject=(await read(maker,'sources','finance')).items.find(x=>x.id==='1502');
      const options=await scalar(db,"select public.s15_staff_receipt_options('finance_staff','alislah','1502',0,1)");
      assert.ok(subject&&options.available&&options.accounts.some(x=>x.id===cashAccount));
      const receipt={accountId:cashAccount,amount:'123.45',revision:options.passports[0].revision};
      const create={action:'create',assigneeId:financeId,assigneeRole:maker,priority:'normal',recordId:subject.id,sourceRevision:subject.revision,module:'finance',receipt};
      await assert.rejects(command(maker,{...create,receipt:{...receipt,amount:options.passports[0].due.toString()}}),e=>e.code==='22023');
      const created=await command(maker,create),id=created.id;
      await db.exec('reset role');
      const privateNonce=await scalar(db,'select posting_request from app_private.s18_receipt_terms where task_id=$1',[id]);
      assert.notEqual(privateNonce,id);await sign(financeId);
      assert.ok(!JSON.stringify(await read(maker,'mine')).includes(privateNonce));
      let version=created.version;
      const advance=async(role,action)=>{const result=await command(role,{id,version,action});version=result.version;return result;};
      await advance(maker,'accept');await advance(maker,'submit');
      await assert.rejects(advance(maker,'verify'));assert.deepEqual(await ledger(id),[]);
      await sign(agencyAdminId);
      const terms=(await read(verifier,'approvals')).items.find(x=>x.id===id)?.receipt;
      assert.equal(terms?.amount,'123.45');assert.equal(terms.accountId,null);
      await advance(verifier,'verify');await assert.rejects(advance(verifier,'approve'));
      await sign(masterId);await advance(approver,'approve');
      assert.deepEqual(await ledger(id),[]);
      // A newer applicant balance invalidates approved terms; the failed command writes no journal.
      await db.exec('begin');
      await db.query('update public.passport_list set due=due-1,paid=paid+1 where id=1502');
      await sign(financeId);await assert.rejects(advance(maker,'execute'),e=>['40001','42501'].includes(e.code));
      await db.exec('rollback');assert.deepEqual(await ledger(id),[]);
      await sign(masterId);await setWorkflowGrant(db,agencyAdminId,verifier,checker.filter(k=>k!=='workflow.approve'));
      await sign(financeId);await assert.rejects(advance(maker,'execute'));assert.deepEqual(await ledger(id),[]);
      await sign(masterId);await setWorkflowGrant(db,agencyAdminId,verifier,checker);
      await sign(financeId);
      const post={id,version,action:'execute',requestId:randomUUID()};
      const posted=await command(maker,post);assert.equal(posted.status,'completed');
      assert.equal((await command(maker,post)).replayed,true);
      await assert.rejects(command(maker,{...post,requestId:randomUUID()}));
      const journal=await ledger(id);assert.equal(journal.length,1);assert.equal(journal[0].actor_id,financeId);
      assert.equal(Number(journal[0].amount_minor),12345);
      const trail=(await db.query("select action,actor from app_private.s18_history where task_id=$1 and action in ('submit','verify','approve','execute') order by version",[id])).rows;
      assert.deepEqual(trail.map(x=>[x.action,x.actor]),[['submit',financeId],['verify',agencyAdminId],['approve',masterId],['execute',financeId]]);
    }finally{await db.close();}
});
