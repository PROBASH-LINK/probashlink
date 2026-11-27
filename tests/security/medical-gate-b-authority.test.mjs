import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { medicalPostgresConfigured, withMedicalPostgres } from './medical-postgres-fixture.mjs';

const sql = (path) => readFile(new URL(path, import.meta.url), 'utf8');
test('Central Medical authority resolves a live subject, company, order, institution and explicit staff purpose',
  { skip: !medicalPostgresConfigured && 'Requires native disposable PostgreSQL' }, async () => {
    await withMedicalPostgres(2, async ([admin, user]) => {
      await admin.query(await sql('../fixtures/medical-gate-b-authority.sql'));
      await admin.query(await sql('../../docs/medical/gate-b-authority.sql'));
      const [order, foreign, customer, partner, other, manager, master, institution, assignment, session] =
        Array.from({ length: 10 }, randomUUID);
      const company = 'alislah';
      for (const actor of [customer,partner,other,manager,master]) {
        await admin.query('insert into auth.users values($1,now(),null,false,null)',[actor]);
      }
      await admin.query('insert into auth.sessions values($1,$2,null)',[session,customer]);
      await admin.query('insert into customer_private.accounts values($1,$2,true),($3,$4,true)',[customer,company,other,'srp']);
      await admin.query("insert into central_services_private.orders(id,company,cycle,service,is_current) values($1,$2,1,'medical',true),($3,'srp',1,'medical',true)",[order,company,foreign]);
      const bind = (c,o,actor) => admin.query('insert into medical_authority.order_binding(company,order_id,cycle,customer,evidence_id) values($1,$2,1,$3,$4)',[c,o,actor,randomUUID()]);
      await assert.rejects(bind(company,order,other),{code:'23514'});
      await bind(company,order,customer);
      await bind('srp',foreign,other);
      await assert.rejects(bind(company,order,customer),{code:'23505'});
      await admin.query('insert into medical_authority.institution(company,id,evidence_id) values($1,$2,$3)',[company,institution,randomUUID()]);
      await admin.query("insert into medical_authority.partner_member(company,institution,subject,expires_at,evidence_id) values($1,$2,$3,now()+interval '1 hour',$4)",[company,institution,partner,randomUUID()]);
      await admin.query("insert into medical_authority.assignment(company,order_id,id,institution,expires_at) values($1,$2,$3,$4,now()+interval '1 hour')",[company,order,assignment,institution]);
      await admin.query('insert into app_private.fixture_staff values($1,false),($2,true)',[manager,master]);
      await admin.query("insert into app_private.s11_role_grants values($1,'operations_staff','active',null)",[manager]);
      await admin.query("insert into app_private.s11_agency_grants values($1,$2,'operations_staff','active',null)",[manager,company]);
      await admin.query('insert into medical_authority.manager values(true,$1)',[manager]);
      await admin.query("insert into medical_authority.staff_grant(company,subject,purpose,evidence_id,expires_at) values($1,$2,'manager',$3,now()+interval '1 hour')",[company,manager,randomUUID()]);
      const exp = Math.floor(Date.now()/1000)+1200;
      const claims = (sub,expire=exp) => user.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub,session_id:session,role:'authenticated',aal:'aal1',exp:expire})]);
      const login = async (actor) => {
        await admin.query('update auth.sessions set user_id=$1,not_after=null where id=$2',[actor,session]);
        await claims(actor);
      };
      const scope = async (c,o,purpose) => (await user.query('select public.medical_order_scope($1,$2,$3) value',[c,o,purpose])).rows[0].value;
      await user.query('set role authenticated');
      await assert.rejects(user.query('select * from medical_authority.order_binding'),{code:'42501'});
      await assert.rejects(user.query('select * from medical_authority.has_staff(null,null,null)'),{code:'42501'});
      await login(customer);
      assert.equal(await scope(company,order,'customer'),'MED-'+order);
      assert.equal(await scope('srp',foreign,'customer'),null);
      assert.equal(await scope('srp',order,'customer'),null);
      await claims(other);
      assert.equal(await scope('srp',foreign,'customer'),null);
      await claims(customer,1);
      assert.equal(await scope(company,order,'customer'),null);
      await login(partner);
      assert.equal(await scope(company,order,'partner'),'MED-'+order);
      await admin.query('update medical_authority.assignment set revoked_at=now() where id=$1',[assignment]);
      assert.equal(await scope(company,order,'partner'),null);
      await login(manager);
      assert.equal(await scope(company,order,'manager'),'MED-'+order);
      assert.equal(await scope('srp',foreign,'manager'),null);
      assert.equal(await scope(company,order,'poster'),null);
      assert.equal(await scope(company,order,'clinical'),null);
      await admin.query("update app_private.s11_agency_grants set state='revoked'");
      assert.equal(await scope(company,order,'manager'),null);
      await login(master);
      assert.equal(await scope('srp',foreign,'master'),'MED-'+foreign);
      await admin.query("update central_services_private.orders set service='visa' where id=$1",[foreign]);
      assert.equal(await scope('srp',foreign,'master'),null);
      await login(customer);
      await admin.query("update auth.sessions set not_after=now()-interval '1 second'");
      assert.equal(await scope(company,order,'customer'),null);
      await login(customer);
      await admin.query('delete from auth.sessions');
      assert.equal(await scope(company,order,'customer'),null);
      await user.query('reset role; set role anon');
      await assert.rejects(scope(company,order,'customer'),{code:'42501'});
    });
  });
