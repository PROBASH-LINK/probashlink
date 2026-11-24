import 'server-only';
import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {validMetaSignature} from '../security/secrets';
import {applyDeliveryReceipt} from './customer-events';
import {validRequestKey} from './customer-order';
import {communicationCheck as check,CommunicationError,noticePath,noticeTemplate,noticeTemplates,
  routeMedicalInquiry,type CommunicationActor,type CommunicationSection,type CommunicationView,type ComplaintView,type MessageStatus,
  type NoticeKind,type RoutingReply} from './communication-policy';
import {communicationSourceNotices,customerOwnsCommunicationOrder,localCommunicationDb,localCommunicationFile,scopedSupportCases,type LocalDb} from './communication-sources';

export {CommunicationError};
export type {CommunicationActor,CommunicationSection,CommunicationView,RoutingReply} from './communication-policy';
const minute=60_000,day=24*60*minute;
const sha=(v:string|Uint8Array)=>createHash('sha256').update(v).digest('hex');
const ref=(v:string)=>sha(v).slice(0,24);
const iso=(n:number)=>new Date(n).toISOString();
const id=(prefix:string)=>prefix+'-'+randomUUID();
const code=(x:unknown):x is string=>typeof x==='string'&&/^[a-zA-Z0-9_.:-]{1,180}$/.test(x);
const counterpart=(org:string)=>'fixture-contact-'+ref(org);
const scenarios=['inquiry','service_opt_in','marketing_opt_in','opt_out','complaint','critical_complaint','customer_confirmed'];
const states=['delivered','read','failed'] as const;
const ddl=`
CREATE TABLE IF NOT EXISTS comm_key(singleton INTEGER PRIMARY KEY CHECK(singleton=1),value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS comm_policy(org TEXT PRIMARY KEY,attempts INTEGER NOT NULL DEFAULT 3,
 gap_minutes INTEGER NOT NULL DEFAULT 1,per_day INTEGER NOT NULL DEFAULT 4,review_minutes INTEGER,critical_minutes INTEGER);
CREATE TABLE IF NOT EXISTS comm_limits(bucket TEXT PRIMARY KEY,since INTEGER NOT NULL,uses INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS comm_consent(org TEXT NOT NULL,person TEXT NOT NULL,service INTEGER NOT NULL DEFAULT 0,
 marketing INTEGER NOT NULL DEFAULT 0,opted_out INTEGER NOT NULL DEFAULT 0,last_inbound INTEGER NOT NULL,last_event TEXT NOT NULL,last_stop INTEGER,PRIMARY KEY(org,person));
CREATE TABLE IF NOT EXISTS comm_seen(id TEXT PRIMARY KEY,fingerprint TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS comm_commands(org TEXT NOT NULL,actor TEXT NOT NULL,key TEXT NOT NULL,fingerprint TEXT NOT NULL,PRIMARY KEY(org,actor,key));
CREATE TABLE IF NOT EXISTS comm_events(id TEXT PRIMARY KEY,org TEXT NOT NULL,person TEXT,kind TEXT NOT NULL,
 status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,reason TEXT,source TEXT NOT NULL,order_ref TEXT,
 message TEXT UNIQUE,created INTEGER NOT NULL,next INTEGER NOT NULL,sent INTEGER,UNIQUE(org,source,kind));
CREATE INDEX IF NOT EXISTS comm_dispatch ON comm_events(org,status,next);
CREATE TABLE IF NOT EXISTS comm_cases(id TEXT PRIMARY KEY,org TEXT NOT NULL,person TEXT NOT NULL,source TEXT NOT NULL,order_ref TEXT,
 category TEXT NOT NULL,priority TEXT NOT NULL,state TEXT NOT NULL,assignee TEXT,due INTEGER,created INTEGER NOT NULL,UNIQUE(org,source));
CREATE TABLE IF NOT EXISTS comm_audit(id INTEGER PRIMARY KEY,org TEXT NOT NULL,target TEXT NOT NULL,action TEXT NOT NULL,actor TEXT NOT NULL,at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS comm_alerts(org TEXT NOT NULL,kind TEXT NOT NULL,source TEXT NOT NULL,PRIMARY KEY(org,kind,source));`;
function object(input:unknown):Record<string,unknown>{check(input&&typeof input==='object'&&!Array.isArray(input));return input as Record<string,unknown>;}
function exact(v:Record<string,unknown>,...keys:string[]){check(keys.length===Object.keys(v).length&&keys.every(k=>Object.hasOwn(v,k)));}
function guard(a:CommunicationActor,write=false){
  check(a&&a.sector==='medical'&&code(a.subject)&&code(a.organization)&&['marketing','manager','master'].includes(a.role),'forbidden',403);
  if(write)check(a.role!=='marketing','forbidden',403);
}
function audit(db:LocalDb,org:string,target:string,action:string,actor:string,at:number){
  db.prepare('INSERT INTO comm_audit(org,target,action,actor,at) VALUES(?,?,?,?,?)').run(org,target,action,actor,at);
}
const alert=(db:LocalDb,org:string,kind:string,source:string)=>db.prepare('INSERT OR IGNORE INTO comm_alerts VALUES(?,?,?)').run(org,kind,source);
function limit(db:LocalDb,key:string,max:number,now:number){
  const cutoff=now-minute;
  check(db.prepare(`INSERT INTO comm_limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET
    uses=CASE WHEN since<=? THEN 1 ELSE uses+1 END,since=CASE WHEN since<=? THEN excluded.since ELSE since END
    WHERE since<=? OR uses<? RETURNING uses`).get(key,now,cutoff,cutoff,cutoff,max),'rate_limited',429);
}
function policy(db:LocalDb,org:string){db.prepare('INSERT OR IGNORE INTO comm_policy(org) VALUES(?)').run(org);return db.prepare('SELECT * FROM comm_policy WHERE org=?').get(org)!;}
function heldReason(db:LocalDb,org:string,person:string|null,event:NoticeKind,now:number){
  if(!person)return 'recipient_unverified';
  const c=db.prepare('SELECT * FROM comm_consent WHERE org=? AND person=?').get(org,person);
  if(!c||c.opted_out)return c?.opted_out?'opted_out':'consent_required';
  const template=noticeTemplate(event);
  if(c[template.consent]!==1)return 'consent_required';
  if(template.category==='marketing'&&template.approval!=='simulated_approved')return 'template_pending';
  if(now-Number(c.last_inbound)>=day&&template.approval!=='simulated_approved')return 'template_pending';
  return null;
}
function enqueue(db:LocalDb,org:string,person:string|null,kind:NoticeKind,source:string,order:string|null,actor:string,now:number){
  const reason=heldReason(db,org,person,kind,now),eid=id('NOTICE');
  const inserted=db.prepare(`INSERT OR IGNORE INTO comm_events(id,org,person,kind,status,reason,source,order_ref,created,next)
    VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING id`).get(eid,org,person,kind,reason?'held':'queued',reason,source,order,now,now);
  if(inserted)audit(db,org,eid,reason?'notice_held':'notice_queued',actor,now);
}
function openCase(db:LocalDb,org:string,person:string,source:string,order:string|null,category:string,priority:'normal'|'critical',now:number){
  const p=policy(db,org),minutes=priority==='critical'?p.critical_minutes:p.review_minutes,caseId=id('CASE');
  const created=db.prepare('INSERT OR IGNORE INTO comm_cases VALUES(?,?,?,?,?,?,?,\'open\',NULL,?,?) RETURNING id')
    .get(caseId,org,person,source,order,category,priority,minutes===null?null:now+Number(minutes)*minute,now);
  if(created){
    audit(db,org,caseId,'opened','verified_source',now);alert(db,org,'customer_complaint',caseId);
    if(priority==='critical')alert(db,org,'owner_attention',caseId);
  }
}
type Options={fixtureSecret?:string};
export function createMedicalCommunicationStore(directory:string,clock:()=>number=Date.now,options:Options={}){
  const path=localCommunicationFile(directory,'communication.sqlite',true)!;
  if(options.fixtureSecret!==undefined)check(/^[\da-f]{64}$/.test(options.fixtureSecret));
  function tx<T>(fn:(db:LocalDb,now:number)=>T){
    const db=localCommunicationDb(path,false);
    try{db.exec(ddl);db.exec('BEGIN IMMEDIATE');const result=fn(db,clock());db.exec('COMMIT');return result;}finally{db.close();}
  }
  function key(db:LocalDb){
    if(options.fixtureSecret)return options.fixtureSecret;
    db.prepare('INSERT OR IGNORE INTO comm_key VALUES(1,?)').run(randomBytes(32).toString('hex'));
    return String(db.prepare('SELECT value FROM comm_key WHERE singleton=1').get()!.value);
  }
  function ingest(db:LocalDb,now:number,raw:Uint8Array,signature:string|null){
    check(raw instanceof Uint8Array&&raw.length>0&&raw.length<=4096,'invalid_payload',400);
    check(validMetaSignature(raw,signature,key(db)),'untrusted_webhook',401);
    let b:Record<string,unknown>;
    try{b=object(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)));}catch{throw new CommunicationError('invalid_payload',400);}
    exact(b,'channel','account','sector','org','person','id','time','kind','value','reference');
    check(b.channel==='official_meta_whatsapp'&&b.account==='medical-local-fixture'&&b.sector==='medical'&&code(b.org)&&b.person===counterpart(b.org),'invalid_binding',403);
    check(code(b.id)&&Number.isSafeInteger(b.time)&&Math.abs(now-Number(b.time))<=5*minute,'expired_event',409);
    const org=b.org,person=String(b.person),fingerprint=sha(raw),prior=db.prepare('SELECT fingerprint FROM comm_seen WHERE id=?').get(b.id);
    if(prior){check(prior.fingerprint===fingerprint,'replay_conflict',409);return;}
    limit(db,'inbound/'+org,120,now);
    if(b.kind==='inbound'){
      check(typeof b.value==='string'&&scenarios.includes(b.value));
      check(b.value==='customer_confirmed'?code(b.reference):b.reference===null);
      const previous=db.prepare('SELECT last_inbound,last_stop FROM comm_consent WHERE org=? AND person=?').get(org,person);
      check(!previous||Number(b.time)>=Number(previous.last_inbound),'stale_event',409);
      if(b.value==='service_opt_in'||b.value==='marketing_opt_in')
        check(previous?.last_stop==null||Number(b.time)>Number(previous.last_stop),'stale_consent',409);
      db.prepare(`INSERT INTO comm_consent(org,person,last_inbound,last_event) VALUES(?,?,?,?) ON CONFLICT(org,person)
        DO UPDATE SET last_inbound=MAX(last_inbound,excluded.last_inbound),last_event=excluded.last_event`).run(org,person,Number(b.time),b.id);
      if(b.value==='service_opt_in'||b.value==='marketing_opt_in'){
        const field=b.value==='service_opt_in'?'service':'marketing';
        db.prepare(`UPDATE comm_consent SET ${field}=1,opted_out=0 WHERE org=? AND person=?`).run(org,person);
      }
      if(b.value==='opt_out'){
        db.prepare('UPDATE comm_consent SET service=0,marketing=0,opted_out=1,last_stop=? WHERE org=? AND person=?').run(Number(b.time),org,person);
        db.prepare("UPDATE comm_events SET status='held',reason='opted_out' WHERE org=? AND person=? AND status IN('queued','retry')").run(org,person);
      }
      if(b.value==='complaint'||b.value==='critical_complaint')
        openCase(db,org,person,b.id,null,'service',b.value==='complaint'?'normal':'critical',now);
      if(b.value==='customer_confirmed'){
        const closed=db.prepare("UPDATE comm_cases SET state='closed' WHERE org=? AND person=? AND id=? AND state='awaiting_customer' RETURNING id").get(org,person,String(b.reference));
        check(closed,'confirmation_unavailable',409);audit(db,org,String(b.reference),'customer_confirmed','verified_customer',now);
        db.prepare('DELETE FROM comm_alerts WHERE org=? AND source=?').run(org,String(b.reference));
      }
      audit(db,org,b.id,'inbound.'+b.value,'verified_fixture_contact',now);
    }else{
      check(b.kind==='delivery'&&states.includes(b.value as typeof states[number])&&code(b.reference));
      const row=db.prepare('SELECT id,message,status FROM comm_events WHERE org=? AND person=? AND message=?').get(org,person,b.reference);
      check(row,'not_found',404);
      const old=row.status as 'submitted'|'delivered'|'read'|'failed'|'accepted';
      const state=applyDeliveryReceipt({providerMessageId:String(row.message),state:old==='accepted'?'submitted':old},
        {verified:true,providerMessageId:b.reference,state:b.value as typeof states[number]});
      if(state!=='submitted'&&state!==old){
        db.prepare('UPDATE comm_events SET status=?,reason=? WHERE id=?').run(state,state==='failed'?'fixture_delivery_failure':null,row.id);
        audit(db,org,String(row.id),'delivery.'+state,'synthetic_webhook',now);
        if(state==='failed')alert(db,org,'communication_failed',String(row.id));
        else db.prepare("DELETE FROM comm_alerts WHERE org=? AND kind='communication_failed' AND source=?").run(org,row.id);
      }
    }
    db.prepare('INSERT INTO comm_seen VALUES(?,?)').run(b.id,fingerprint);
  }
  function simulate(db:LocalDb,actor:CommunicationActor,now:number,kind:string,value:string,reference:string|null,commandKey:string){
    const payload={channel:'official_meta_whatsapp',account:'medical-local-fixture',sector:'medical',org:actor.organization,person:counterpart(actor.organization),
      id:'fixture-event-'+ref(JSON.stringify([actor.organization,actor.subject,commandKey])),time:now,kind,value,reference};
    const raw=Buffer.from(JSON.stringify(payload));ingest(db,now,raw,'sha256='+createHmac('sha256',key(db)).update(raw).digest('hex'));
  }
  function processOne(db:LocalDb,org:string,outcome:string,actor:string,now:number){
    const p=policy(db,org);
    const row=db.prepare("SELECT * FROM comm_events WHERE org=? AND status IN ('queued','retry') AND next<=? ORDER BY created,rowid LIMIT 1").get(org,now);
    if(!row)return;
    const reason=heldReason(db,org,row.person===null?null:String(row.person),row.kind as NoticeKind,now);
    if(reason){db.prepare("UPDATE comm_events SET status='held',reason=? WHERE id=?").run(reason,row.id);audit(db,org,String(row.id),'held.'+reason,actor,now);return;}
    const cadence=db.prepare('SELECT MAX(sent) AS last,COUNT(*) AS n,MIN(sent) AS first FROM comm_events WHERE org=? AND person=? AND sent>?').get(org,row.person,now-day)!;
    const next=Math.max(cadence.last===null?0:Number(cadence.last)+Number(p.gap_minutes)*minute,
      Number(cadence.n)>=Number(p.per_day)?Number(cadence.first)+day:0);
    if(next>now){db.prepare("UPDATE comm_events SET status='retry',reason='frequency_limit',next=? WHERE id=?").run(next,row.id);return;}
    const attempts=Number(row.attempts)+1;
    const failed=outcome==='permanent_failure'||(outcome==='transient_failure'&&attempts>=Number(p.attempts));
    const status=outcome==='accepted'?'accepted':failed?'failed':'retry';
    db.prepare('UPDATE comm_events SET status=?,attempts=?,reason=?,message=?,sent=?,next=? WHERE id=?')
      .run(status,attempts,status==='accepted'?null:'fixture_'+outcome,status==='accepted'?id('SIM-WA'):null,status==='accepted'?now:null,now+Math.min(30,2**attempts)*minute,row.id);
    audit(db,org,String(row.id),'worker.'+status,actor,now);
    if(failed)alert(db,org,'communication_failed',String(row.id));
  }
  function projection(db:LocalDb,a:CommunicationActor,section:CommunicationSection,now:number):CommunicationView{
    const org=a.organization,canManage=a.role!=='marketing';
    check(section==='routing'||section==='automation'||section==='complaints');
    if(section==='complaints')check(canManage,'forbidden',403);
    const counts={queued:0,accepted:0,delivered:0,read:0,failed:0,held:0,complaints:0};
    for(const row of db.prepare('SELECT status,COUNT(*) AS n FROM comm_events WHERE org=? GROUP BY status').all(org)){
      const status=row.status==='retry'?'queued':String(row.status);
      if(Object.hasOwn(counts,status))counts[status as keyof typeof counts]+=Number(row.n);
    }
    counts.complaints=Number(db.prepare("SELECT COUNT(*) AS n FROM comm_cases WHERE org=? AND state<>'closed'").get(org)!.n);
    const c=db.prepare('SELECT service,marketing,opted_out FROM comm_consent WHERE org=? AND person=?').get(org,counterpart(org));
    const events=canManage&&section==='automation'?db.prepare(`SELECT id,kind,status,attempts,reason FROM comm_events WHERE org=? ORDER BY created DESC,rowid DESC LIMIT 80`).all(org)
      .map(r=>({id:String(r.id),event:String(r.kind),status:r.status as MessageStatus,attempts:Number(r.attempts),reason:r.reason===null?null:String(r.reason),portalPath:noticePath(r.kind as NoticeKind)})):[];
    const complaints:ComplaintView[]=canManage&&section==='complaints'?db.prepare('SELECT id,category,priority,state,assignee,due FROM comm_cases WHERE org=? ORDER BY created DESC,rowid DESC LIMIT 80').all(org)
      .map(r=>({id:String(r.id),category:String(r.category),priority:r.priority as ComplaintView['priority'],state:r.state as ComplaintView['state'],
        assignee:r.assignee===null?null:r.assignee===a.subject?'self':'assigned_manager',dueAt:r.due===null?null:iso(Number(r.due)),
        history:db.prepare('SELECT action,at FROM comm_audit WHERE org=? AND target=? ORDER BY id').all(org,r.id).map(h=>({action:String(h.action),at:iso(Number(h.at))}))})):[];
    const alerts=canManage?db.prepare('SELECT kind,count(*) AS n FROM comm_alerts WHERE org=? GROUP BY kind ORDER BY kind').all(org)
      .map(r=>({kind:String(r.kind),count:Number(r.n),portalPath:r.kind==='customer_complaint'||r.kind==='owner_attention'||r.kind==='complaint_escalation'?'/marketing-dashboard/medical/complaints':
        r.kind==='communication_failed'?'/marketing-dashboard/medical/automation':r.kind==='payment_exception'?'/medical/finance/manager':
        r.kind==='verification_failure'||r.kind==='overdue_documents'?'/medical/partners/manager/documents':'/medical/partners/manager'})):[];
    if(canManage){
      const overdue=db.prepare("SELECT COUNT(*) AS n FROM comm_cases WHERE org=? AND state<>'closed' AND due IS NOT NULL AND due<=?").get(org,now);
      if(Number(overdue?.n)>0)alerts.push({kind:'overdue_complaint',count:Number(overdue!.n),portalPath:'/marketing-dashboard/medical/complaints'});
    }
    const p=canManage?policy(db,org):null;
    return {section,simulation:true,role:a.role,counts,policy:p?{maxAttempts:Number(p.attempts),minimumIntervalMinutes:Number(p.gap_minutes),
      maxPerDay:Number(p.per_day),reviewMinutes:p.review_minutes===null?null:Number(p.review_minutes),
      criticalReviewMinutes:p.critical_minutes===null?null:Number(p.critical_minutes)}:null,consent:canManage?{service:c?.service===1,marketing:c?.marketing===1,optedOut:c?.opted_out===1}:null,
      templates:section==='automation'?noticeTemplates:[],events,complaints,alerts};
  }
  function oneCommand(db:LocalDb,a:CommunicationActor,b:Record<string,unknown>,now:number):CommunicationSection{
    const org=a.organization,actor=a.subject,key=String(b.idempotencyKey),person=counterpart(org);
    switch(b.action){
      case 'simulate_inbound':{
        exact(b,'action','scenario','idempotencyKey',...(b.scenario==='customer_confirmed'?['id']:[]));
        check(typeof b.scenario==='string'&&scenarios.includes(b.scenario));
        simulate(db,a,now,'inbound',b.scenario,b.scenario==='customer_confirmed'?String(b.id):null,key);
        return ['complaint','critical_complaint','customer_confirmed'].includes(b.scenario)?'complaints':'automation';
      }
      case 'queue_notice':{
        exact(b,'action','event','idempotencyKey');
        check(b.event==='customer_inquiry'||b.event==='customer_followup'||b.event==='partner_recruitment');
        const c=db.prepare('SELECT last_event FROM comm_consent WHERE org=? AND person=?').get(org,person);
        const source=c?String(c.last_event):'pending-first-inbound';
        enqueue(db,org,person,b.event,'fixture:'+source,null,actor,now);return 'automation';
      }
      case 'process':
        exact(b,'action','outcome','idempotencyKey');check(b.outcome==='accepted'||b.outcome==='transient_failure'||b.outcome==='permanent_failure');
        processOne(db,org,b.outcome,actor,now);return 'automation';
      case 'simulate_delivery':{
        exact(b,'action','id','stage','idempotencyKey');check(code(b.id)&&states.includes(b.stage as typeof states[number]));
        const row=db.prepare('SELECT message,person FROM comm_events WHERE id=? AND org=?').get(b.id,org);
        check(row?.message&&row.person===person,'delivery_unavailable',409);
        simulate(db,a,now,'delivery',String(b.stage),String(row.message),key);return 'automation';
      }
      case 'complaint':{
        exact(b,'action','id','decision','idempotencyKey');check(code(b.id)&&['claim','answer','escalate'].includes(String(b.decision)));
        const row=db.prepare('SELECT state,assignee FROM comm_cases WHERE org=? AND id=?').get(org,b.id);
        check(row,'not_found',404);check(row.state!=='closed','case_closed',409);
        if(b.decision==='claim'){
          check(row.assignee===null,'already_claimed',409);
          db.prepare("UPDATE comm_cases SET state='claimed',assignee=? WHERE org=? AND id=?").run(actor,org,b.id);
        }else{
          check(row.assignee===actor,'not_assigned',403);
          if(b.decision==='answer'){
            check(row.state==='claimed'||row.state==='escalated','invalid_transition',409);
            db.prepare("UPDATE comm_cases SET state='awaiting_customer' WHERE org=? AND id=?").run(org,b.id);
            audit(db,org,b.id,'response.fixture_followup_requested',actor,now);
          }else{
            check(row.state!=='escalated','invalid_transition',409);
            db.prepare("UPDATE comm_cases SET state='escalated' WHERE org=? AND id=?").run(org,b.id);
            alert(db,org,'complaint_escalation',b.id);
          }
        }
        audit(db,org,b.id,'case.'+b.decision,actor,now);return 'complaints';
      }
      case 'sync_sources':{
        exact(b,'action','idempotencyKey');
        for(const n of communicationSourceNotices(directory,org)){
          // Canonical subjects require their own consent; fixture inbound consent can never authorize these notices.
          enqueue(db,org,n.recipient?'customer-'+ref(JSON.stringify([org,n.recipient])):null,n.kind,n.source,n.orderId,actor,now);
          if(n.alert)alert(db,org,n.alert,n.source);
        }
        for(const r of scopedSupportCases(directory,org))
          openCase(db,org,'customer-'+ref(JSON.stringify([org,r.owner])),'support:'+r.id,r.order_ref===null?null:String(r.order_ref),String(r.category),'normal',now);
        return 'automation';
      }
      case 'configure_policy':{
        exact(b,'action','maxAttempts','minimumIntervalMinutes','maxPerDay','reviewMinutes','criticalReviewMinutes','idempotencyKey');
        check(a.role==='master','forbidden',403);
        const bounded=(n:unknown,min:number,max:number)=>{check(typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max);return n;};
        const duration=(n:unknown)=>n===null?null:bounded(n,1,60*24*30);
        policy(db,org);
        db.prepare('UPDATE comm_policy SET attempts=?,gap_minutes=?,per_day=?,review_minutes=?,critical_minutes=? WHERE org=?')
          .run(bounded(b.maxAttempts,1,5),bounded(b.minimumIntervalMinutes,1,1440),bounded(b.maxPerDay,1,20),
            duration(b.reviewMinutes),duration(b.criticalReviewMinutes),org);
        audit(db,org,'policy','policy.updated',actor,now);return 'automation';
      }
      default:throw new CommunicationError('invalid_input',400);
    }
  }
  return {
    view(actor:CommunicationActor,section:CommunicationSection){guard(actor);return tx((db,now)=>projection(db,actor,section,now));},
    command(actor:CommunicationActor,input:unknown):RoutingReply|CommunicationView{
      guard(actor);const b=object(input);
      if(b.action==='route'){exact(b,'action','text');return routeMedicalInquiry(b.text);}
      guard(actor,true);check(validRequestKey(b.idempotencyKey));
      const key=b.idempotencyKey;
      return tx((db,now)=>{
        const fingerprint=sha(JSON.stringify(Object.keys(b).sort().map(k=>[k,b[k]])));
        const prior=db.prepare('SELECT fingerprint FROM comm_commands WHERE org=? AND actor=? AND key=?').get(actor.organization,actor.subject,key);
        let section:CommunicationSection;
        if(prior){
          check(prior.fingerprint===fingerprint,'retry_conflict',409);
          section=b.action==='complaint'||(b.action==='simulate_inbound'&&['complaint','critical_complaint','customer_confirmed'].includes(String(b.scenario)))?'complaints':'automation';
        }else{
          limit(db,actor.subject+'/'+actor.organization,90,now);
          section=oneCommand(db,actor,b,now);
          db.prepare('INSERT INTO comm_commands VALUES(?,?,?,?)').run(actor.organization,actor.subject,key,fingerprint);
        }
        return projection(db,actor,section,now);
      });
    },
    acceptWebhook(raw:Uint8Array,signature:string|null){return tx((db,now)=>{ingest(db,now,raw,signature);return {accepted:true,simulation:true};});},
    verifiedCustomerRoute(owner:{subject:string;organization:string},orderId:string,text:unknown){
      check(owner&&code(owner.organization)&&code(owner.subject)&&code(orderId)&&customerOwnsCommunicationOrder(directory,owner.organization,owner.subject,orderId),'not_found',404);
      const reply=routeMedicalInquiry(text);
      return {...reply,portalPath:reply.intent==='payment_receipt'?'/medical/finance/customer':'/medical/customer?view=orders'};
    },
  };
}
