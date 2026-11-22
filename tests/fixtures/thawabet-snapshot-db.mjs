import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const file = path => readFile(new URL('../../'+path,import.meta.url),'utf8');
const fingerprint = '7706653922824905954';
const uuid = (group, number) => group+'0000000-0000-4000-8000-'+String(number).padStart(12,'0');
const subject = number => uuid('a',number);
const chat = number => uuid('c',number);
const message = number => uuid('d',number);
const sha = input => createHash('sha256').update(input).digest('hex');

export async function createThawabetSnapshotFixture({extraRows=0,withHeldChat=false,beforePrepare,db=new PGlite()}={}) {
  try {
    const scalar = async (sql,args=[]) => (await db.query(sql,args)).rows[0]?.v;
    const batchId=uuid('b',1);
    let ownershipSha256;
    const today='2026-11-19T11:28:13.567768Z';
    const actors=Object.fromEntries([['admin',1],['staff',2],['other',3]].map(([kind,n])=>[kind,{
      subject:subject(n),staffId:n,role:kind==='admin'?'admin':'staff',username:'fixture-'+kind,
    }]));
    const leadIds={staff:101,other:201,unknown:301,unassigned:302};
    const conversationIds=Object.fromEntries(['staff','other','unknown','unassigned','conflict','unverifiedParent'].map((k,i)=>[k,chat(i+1)]));
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema lead_inbox; create table lead_inbox.installation(singleton boolean,agency text,project_ref text);
      insert into lead_inbox.installation values(true,'thawabet','yuiwevtkskpnadgxshoz');`);
    const localFingerprint=await scalar('select system_identifier::text as v from pg_control_system()');
    const stage=await file('supabase/destination-migrations/thawabet/20261119165600_inbox_private_copy.sql');
    await db.exec(stage.replaceAll(fingerprint,localFingerprint));
    const destinationDdl=await file('supabase/destination-migrations/thawabet/20261119191000_snapshot_inbox_reader.sql');
    // Only the explicit quarantine test replaces one immutable review marker with
    // the SHA-256 of a fictional conversation. All other runs install the exact SQL.
    const marker='02e5f1b788942484d8cf8fae78275bad94cfc2cb264b6649dd307bbd7f63ee6f';
    if(withHeldChat && destinationDdl.split(marker).length!==2)throw Error('Expected exactly one reviewed digest literal');
    await db.exec(withHeldChat?destinationDdl.replace(marker,sha('thawabet-read-20261119/'+chat(8))):destinationDdl);
    const row=(id,username,name)=>({id,assigned_to:username,name,mobile:'00000424242',status:'New',created_at:today,city:'Fixture City',target_country:'Malaysia'});
    const conv=(id,username,lead_id,name)=>({id,assigned_staff:username,lead_id,contact_name:name,
      phone_number:'00000424242',channel:'whatsapp',created_at:today,last_message_at:today,last_message:'Fixture text',unread_count:1});
    const rows={
      staff_refs:[...Object.values(actors).map(({staffId:id,username})=>({id,username})),{id:4,username:'unresolved'}],
      leads:[row(101,actors.staff.username,'THAWABET fixture lead A'),row(201,actors.other.username,'THAWABET fixture lead B'),
        row(301,'unresolved','QUARANTINE'),row(302,null,'UNASSIGNED')],
      conversations:[conv(chat(1),actors.staff.username,101,'THAWABET fixture chat A'),conv(chat(2),actors.other.username,201,'THAWABET fixture chat B'),
        conv(chat(3),'unresolved',301,'QUARANTINE'),conv(chat(4),null,null,'UNASSIGNED'),conv(chat(5),actors.staff.username,201,'CONFLICT'),
        conv(chat(6),actors.staff.username,301,'UNVERIFIED PARENT')],
      messages:Array.from({length:6},(_,i)=>({id:message(i+1),conversation_id:chat(i+1),sender_type:'staff',sender_name:'Fixture',
        message_type:'text',content:'Fixture history '+(i+1),created_at:today,status:'read'})),
      lead_call_logs:[{id:11,lead_id:101,actor_id:actors.staff.subject,staff_username:actors.staff.username,call_status:'Reached',created_at:today,note:'Fixture follow-up'},
        {id:12,lead_id:301,actor_id:actors.staff.subject,staff_username:actors.staff.username,created_at:today,note:'QUARANTINED CALL'}],
    };
    if(withHeldChat) {
      leadIds.heldParent=401;conversationIds.held=chat(8);
      rows.leads.push(row(401,actors.staff.username,'Certified standalone lead'));
      rows.conversations.push(conv(chat(8),actors.staff.username,401,'Synthetic held chat'));
      rows.messages.push({id:message(8),conversation_id:chat(8),sender_type:'staff',content:'Synthetic held child',created_at:today});
    }
    for(let i=0;i<extraRows;i++){
      const n=1000+i;
      rows.leads.push(row(n,actors.staff.username,'Searchable lead '+i));
      rows.conversations.push(conv(chat(n),actors.staff.username,n,'Searchable chat '+i));
      rows.messages.push({id:message(n),conversation_id:chat(1),sender_type:'customer',message_type:'text',content:'Fixture page '+i,created_at:today});
    }
    rows.messages.push({id:message(7),conversation_id:chat(1),sender_type:'staff',content:'https://example.invalid/private/file',created_at:today,status:'sent'});
    const manifest={};
    for (const [kind,list] of Object.entries(rows)){
      const columns=await scalar('select thawabet_inbox_copy.columns_for($1) as v',[kind]);
      rows[kind]=list.map(item=>({...Object.fromEntries(columns.map(c=>[c,null])),...item}));
      manifest[kind]=await scalar(`select jsonb_build_object('count',count(*),'sha256',encode(sha256(convert_to(coalesce(
        string_agg(encode(sha256(convert_to(r::text,'UTF8')),'hex'),'' order by (r->>'id') collate "C"),''),'UTF8')),'hex')) as v
        from jsonb_array_elements($1::jsonb) r`,[JSON.stringify(rows[kind])]);
    }
    await scalar("select thawabet_inbox_copy.begin_batch($1,'7699971176371556995','synthetic', $2,$3) as v",[batchId,today,manifest]);
    for(const [kind,list] of Object.entries(rows)) {
      for (let i=0;i<list.length;i+=500) await scalar('select thawabet_inbox_copy.load_page($1,$2,$3) as v',[batchId,kind,JSON.stringify(list.slice(i,i+500))]);
    }
    await scalar('select thawabet_inbox_copy.finish_batch($1) as v',[batchId]);
    await db.query('insert into thawabet_snapshot.release(batch_id,manifest,ownership_sha256) values($1,$2,$3)',[batchId,manifest,'0'.repeat(64)]);
    for(const actor of Object.values(actors)) {
      await db.query("insert into thawabet_snapshot.owner_identity values($1,$2,$3,$4,$5,now()+interval '1 hour')",
        [batchId,actor.staffId,actor.subject,actor.username,sha('synthetic roster evidence '+actor.staffId)]);
      await db.query("insert into thawabet_snapshot.actor_grant values($1,$2,$3,$4,$5,$6,now()+interval '1 hour')",
        [batchId,actor.subject,actor.staffId,actor.role,actor.username,sha('synthetic least privilege approval '+actor.staffId)]);
    }
    ownershipSha256=await scalar('select thawabet_snapshot.reviewed_digest($1) as v',[batchId]);
    await db.query('update thawabet_snapshot.release set ownership_sha256=$2 where batch_id=$1',[batchId,ownershipSha256]);
    if(beforePrepare)await beforePrepare({db,batchId,ownershipSha256});
    await scalar('select thawabet_snapshot.prepare($1) as v',[batchId]);
    await db.query("update thawabet_snapshot.release set enabled_until=now()+interval '1 hour' where batch_id=$1",[batchId]);
    // Serialize explicit SQL transactions even when parallel local HTTP requests share this fixture.
    let pending=Promise.resolve();
    function read(actor,operation,args={}){
      const call=pending.then(async()=>{
        await db.exec('begin read only; set local role service_role');
        try{
          return await scalar('select public.thawabet_snapshot_readonly($1,$2,$3,$4,$5) as v',
            [actor.subject,actor.role,String(actor.staffId),operation,{p_ownership_sha256:ownershipSha256,...args}]);
        }finally{await db.exec('rollback');}
      });
      pending=call.catch(()=>{});
      return call;
    }
    return {db,actors,leadIds,conversationIds,batchId,ownershipSha256,read,close:()=>db.close()};
  }catch(error){await db.close();throw error;}
}
