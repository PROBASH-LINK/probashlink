import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {read,projects} from '../fixtures/native-operations-project.mjs';

const migration = '20261119034500_distinct_website_inquiries.sql';
for (const c of ['mahmuda','ayman']) {
  test(c+' two explicit inquiries preserve distinct leads, messages, owners and retry identity',async()=>{
    const db=new PGlite();
    const ns=c+'_private';
    try {
      await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA lead_inbox; CREATE SCHEMA ai_private; CREATE SCHEMA auth; CREATE SCHEMA extensions; CREATE SCHEMA '+c+'; CREATE SCHEMA '+ns);
      await db.exec("CREATE TABLE lead_inbox.installation(singleton boolean,agency text,project_ref text); CREATE FUNCTION extensions.gen_random_uuid() RETURNS uuid LANGUAGE sql AS 'SELECT gen_random_uuid()'; CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('role','service_role')$$");
      await db.query('INSERT INTO lead_inbox.installation VALUES(true,$1,$2)',[c,projects[c].projectRef]);
      const data=read(c+'/20261118184959_company_business_tables.sql');
      const tables=['leads','conversations','staff_list','messages','memberships','staff_notifications','assignment_cursor','website_intake_requests'];
      for(const m of data.matchAll(/CREATE TABLE "([^"]+)"\."([^"]+)" \([\s\S]*?\n\);/g)){
        if(tables.includes(m[2])) await db.exec(m[0]+' ALTER TABLE '+m[1]+'.'+m[2]+' ENABLE ROW LEVEL SECURITY');
      }
      await db.exec('ALTER TABLE '+ns+'.website_intake_requests ADD PRIMARY KEY(request_id)');
      const pure=read(c+'/20261118184958_company_scalar_helpers.sql').match(/EXECUTE \$install\$(CREATE FUNCTION ai_private\.customer_chat_phone[\s\S]*?)\$install\$/)[1];
      await db.exec(pure);
      await db.exec(read(c+'/20261119020000_owned_website_intake.sql'));
      await db.exec(read(c+'/20261119021900_closed_native_website_intake.sql'));
      await db.exec(read(c+'/'+migration)); await db.exec(read(c+'/'+migration));
      const checks=(await db.query(read(c+'/verify/'+migration))).rows;
      assert.ok(checks.length===3&&checks.every(r=>r.definition_matches&&r.grants_match&&r.project_matches&&r.visitor_column));
      // Eligible principals are controlled fixtures. Keep the application ingest and assignment code intact.
      await db.exec("CREATE OR REPLACE FUNCTION ai_private.customer_chat_eligible(p_company text) RETURNS SETOF jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('id',i,'username','agent'||i,'phone','0170000000'||i) FROM generate_series(1,2)i$$");
      await db.query('INSERT INTO ai_private.customer_chat_config(company,enabled) VALUES($1,true)',[c]);
      await db.exec('INSERT INTO '+ns+'.assignment_cursor(singleton) VALUES(true)');
      const mobile='01788888888', visitor='a'.repeat(64);
      const one=randomUUID(),two=randomUUID();
      const send=(id,body)=>db.query('SELECT public.app_'+c+'_website_intake($1,$2,$3,$4,$5,true,$6) result',[id,visitor,'Fixture',mobile,body,'inquiry']);
      assert.equal((await send(one,'First inquiry')).rows[0].result.routing_state,'assigned');
      assert.equal((await send(two,'Second inquiry')).rows[0].result.routing_state,'assigned');
      assert.equal((await send(one,'First inquiry')).rows[0].result.routing_state,'assigned');
      await assert.rejects(send(one,'Changed body'),/REQUEST_CONFLICT/);
      const rows=(await db.query('SELECT i.request_id,i.conversation_id,c.lead_id,l.assigned_to,m.content FROM '+ns+'.website_intake_requests i JOIN '+ns+'.conversations c ON c.id=i.conversation_id JOIN '+ns+'.messages m ON m.id=i.message_id AND m.conversation_id=c.id JOIN '+c+'.leads l ON l.id=c.lead_id ORDER BY l.id')).rows;
      assert.equal(rows.length,2);
      assert.notEqual(rows[0].conversation_id,rows[1].conversation_id);
      assert.notEqual(rows[0].lead_id,rows[1].lead_id);
      assert.deepEqual(rows.map(r=>r.assigned_to),['agent1','agent2']);
      assert.match(rows[0].content,/First inquiry$/);assert.match(rows[1].content,/Second inquiry$/);
      assert.equal((await db.query('SELECT count(*)::int n FROM ai_private.customer_chat_assignment_audit')).rows[0].n,2);
      const loose=randomUUID(),message=randomUUID();
      await db.query('INSERT INTO '+ns+".conversations(id,channel,account_id,phone_number) VALUES($1,'whatsapp','local',$2)",[loose,mobile]);
      await db.query('INSERT INTO '+ns+".messages(id,conversation_id,sender_type,content) VALUES($1,$2,'customer','Followup')",[message,loose]);
      const ambiguous=await db.query('SELECT ai_private.customer_chat_ingest($1,$2,$3,true) result',[c,loose,message]);
      assert.equal(ambiguous.rows[0].result.review,true);
      const reviewed=await db.query('SELECT assigned_staff,lead_id,assignment_issue FROM '+ns+'.conversations WHERE id=$1',[loose]);
      assert.deepEqual(reviewed.rows,[{assigned_staff:null,lead_id:null,assignment_issue:'INQUIRY_CONTEXT_REQUIRED'}]);
      assert.equal((await db.query('SELECT count(*)::int n FROM '+c+'.leads')).rows[0].n,2);
      await assert.rejects(db.query('SELECT ai_private.customer_chat_ingest($1,$2,$3,true)',[c==='mahmuda'?'ayman':'mahmuda',loose,message]),/WRONG_INQUIRY_COMPANY/);
    } finally {await db.close();}
  });
}
