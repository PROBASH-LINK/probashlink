// In-process transport only. The worker's five URLs resolve to independent disposable PostgreSQL stores.
import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {projectRefs,runQueue} from '../../src/lib/lead-routing/projection-worker.mjs';
import {readAssigned,requestAssignedReply} from '../../src/lib/lead-routing/database.mjs';

const account='1316430438228100', samePeer='15550101234';
const sources=async(db,dir,names)=>{
  for(const file of names)await db.exec(await readFile(new URL('../../supabase/'+dir+'/'+file+'.sql',import.meta.url),'utf8'));
};
const roles='create role anon;create role authenticated;create role service_role;';
const one=async(db,sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];

test('same customer with five separate selected inquiries projects each conversation, body and notice only to its own agency',async()=>{
  const central=new PGlite(), stores=new Map(), subjects=new Map(), leads=new Map(), cases=Object.keys(projectRefs);
  const env={LEAD_ROUTING_WORKER_ENABLED:'true',PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'};
  const destination=agency=>({database:stores.get(agency),ref:projectRefs[agency]});
  const authorization="create schema auth;create schema app_private;create function auth.uid() returns uuid language sql as $$ select null::uuid $$;create function app_private.session_is_active() returns boolean language sql as $$ select false $$;";
  try{
    await central.exec(roles+authorization);
    await sources(central,'migrations',['202611180002_lead_routing_authority','202611180003_lead_delivery','202611180004_wa_ingress',
      '202611180005_lead_projection_worker','202611180006_controlled_reply','20261119090100_inquiry_routing','20261119090500_peer_claim_conflict']);
    await central.exec("update lead_routing.ingress_control set new_peer_lane='central'");
    for(const [position,agency] of cases.entries()){
      const target=new PGlite(),ref=projectRefs[agency],actor=randomUUID();
      stores.set(agency,target);subjects.set(agency,actor);env['LEAD_ROUTING_'+agency.toUpperCase()+'_WORKER_KEY']=randomUUID();
      await target.exec(roles);
      await sources(target,'destination-migrations',['202611180001_lead_inbox','202611180002_lead_projection_worker','202611180003_staff_lead_inbox','202611180004_verified_reply','20261119090200_routing_inquiry_media']);
      await target.query('insert into lead_inbox.installation values(true,$1,$2)',[agency,ref]);
      await target.query("insert into lead_inbox.staff values($1,'1',$2,now()+interval '1 day',true)",[agency,actor]);
      await central.query("insert into lead_routing.agency values($1,$2,true,true,now()+interval '1 day',null)",[agency,position]);
      await central.query("insert into lead_routing.staff values($1,'1',1,$2,now()+interval '1 day',true,true,now()+interval '1 day','Staff',true,true,false,false)",[agency,actor]);
      await central.query("insert into lead_routing.campaign_agency values('employment',$1,true)",[agency]);
      await central.query("insert into lead_routing.intake_choice(campaign,topic,customer_text,preferred_agency,enabled) values('employment',$1,$2,$3,true)",
        ['job-'+position,'Synthetic job '+position,agency]);
      const receipt=['wamid.fixture.'+agency,JSON.stringify({text:'Synthetic job '+position,type:'text'})];
      for(let replay=0;replay<2;replay++) assert.equal(await one(central,'select public.app_route_bound_whatsapp($1,$2,$3,$4,$5)',[account,receipt[0],samePeer,'2026-01-01T12:00:00Z',receipt[1]]),'central');
      leads.set(agency,await one(central,'select conversation from lead_routing.event where provider_event=$1',[receipt[0]]));
    }
    // The only allowed HTTP operations are translated to SQL here. No network or credentials are loaded.
    const transport=async(url,init)=>{
      const {hostname,pathname}=new URL(url);
      const agency=cases.find(candidate=>hostname===projectRefs[candidate]+'.supabase.co');
      const args=JSON.parse(init.body);
      assert.ok(agency);assert.equal(init.headers.apikey,env['LEAD_ROUTING_'+agency.toUpperCase()+'_WORKER_KEY']);
      const op=pathname.split('/').at(-1);
      if(op==='routing_worker_receive'){
        const sql='select public.routing_worker_receive($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)';
        // Lost delivery ACK: perform the same committed destination operation a second time.
        const target=stores.get(agency),values=Object.values(args);
        const first=await one(target,sql,values);assert.deepEqual(await one(target,sql,values),first);
        return Response.json(first);
      }
      assert.equal(agency,'alislah');
      if(op==='routing_worker_claim')return Response.json((await central.query('select * from public.routing_worker_claim()')).rows);
      assert.equal(op,'routing_worker_finish');
      return Response.json(await one(central,'select public.routing_worker_finish($1,$2,$3,$4)',Object.values(args)));
    };
    assert.equal((await runQueue(env,transport)).applied,5);
    assert.equal((await runQueue(env,transport)).applied,0);
    for(const [position,agency] of cases.entries()){
      const target=stores.get(agency),owner=subjects.get(agency),id=leads.get(agency);
      const foreign=subjects.get(cases[(position+1)%cases.length]);
      const projected=await target.query('select conversation,provider_event from lead_inbox.message');
      assert.deepEqual(projected.rows,[{conversation:id,provider_event:'wamid.fixture.'+agency}]);
      assert.equal(await one(target,'select count(*)::int from lead_inbox.notice'),1);
      assert.equal((await readAssigned(central,destination,owner,id))[0].body,'Synthetic job '+position);
      await assert.rejects(readAssigned(central,destination,foreign,id),/ASSIGNED_STAFF_REQUIRED/);
      await assert.rejects(requestAssignedReply(central,destination,foreign,id,randomUUID(),'Synthetic reply'),/ASSIGNED_STAFF_REQUIRED/);
      const request=randomUUID();
      for(let repeat=0;repeat<2;repeat++)await requestAssignedReply(central,destination,owner,id,request,'Synthetic reply');
      assert.equal(await one(target,'select count(*)::int from lead_inbox.reply_intent'),1);
    }
  }finally{for(const db of stores.values())await db.close();await central.close();}
});

test('explicit Central communication mode prevents legacy claims before credential lookup or network activity', async () => {
  for (const settings of [
    {PROBASHLINK_COMMUNICATION_MODE:'central'},
    {PROBASHLINK_DATABASE_MODE:'central'},
    {PROBASHLINK_COMMUNICATION_MODE:'central', PROBASHLINK_DASHBOARD_READ_MODE:'central-read-only'},
  ]) {
    await assert.rejects(runQueue({...settings, LEAD_ROUTING_WORKER_ENABLED:'true'}, () => assert.fail('unexpected transport')), /WORKER_DISABLED/);
  }
});
