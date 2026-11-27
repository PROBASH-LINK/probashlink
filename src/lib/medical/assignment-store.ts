import 'server-only';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {customerPreviewDirectory} from './customer-order-directory';
import {customerDemoContact,validRequestKey,type CustomerOwner} from './customer-order';
import {partnerDistricts} from './partner-geography';
import {partnerAssignable,type PartnerProfile,type RegistryActor} from './partner-registry';
import {rankPartners,routingEligible,validateRoutingPolicy} from './assignment-engine';
import {assignmentCheck as check,localAssignmentPolicy,type AssignmentPolicy,type AssignmentState,type CustomerAssignmentStatus,
  type ManagerAssignment,type PartnerAssignment,type RoutingOrder,type RankedCandidate} from './assignment-types';
import {documentCollectionStatus,planCollectionPayable,type CollectionTask,
  type CollectionDocument} from './task';

type Param=string|number|null|Uint8Array;
type Row=Record<string,string|number|null|Uint8Array>;
export interface AssignmentDb {exec(sql:string):void;close():void;prepare(sql:string):{get(...a:Param[]):Row|undefined;all(...a:Param[]):Row[];run(...a:Param[]):unknown}}
type Db=AssignmentDb;
type Job=ManagerAssignment & {customer:string;policy:AssignmentPolicy;nextAt:number;attempts:number;progressProtected:boolean};
type Offer=PartnerAssignment & {partnerId:string;active:boolean;response?:'confirmed'|'declined'|'expired';registryRevision?:number};
const minutes=(value:number)=>value*60_000;
const date=(ms:number)=>new Date(ms).toISOString();
const ddl=`
CREATE TABLE IF NOT EXISTS ma_jobs(order_id TEXT PRIMARY KEY,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ma_offers(id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES ma_jobs(order_id),partner TEXT NOT NULL,
 active INTEGER NOT NULL CHECK(active IN(0,1)),data TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS ma_one_active_per_order ON ma_offers(order_id) WHERE active=1;
CREATE INDEX IF NOT EXISTS ma_capacity ON ma_offers(partner) WHERE active=1;
CREATE TABLE IF NOT EXISTS ma_audit(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES ma_jobs(order_id),offer_id TEXT,state TEXT NOT NULL,
 actor TEXT NOT NULL,reason TEXT NOT NULL,occurred_at TEXT NOT NULL,evidence TEXT);
CREATE TABLE IF NOT EXISTS ma_outbox(key TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES ma_jobs(order_id),assignment_id TEXT NOT NULL,
 kind TEXT NOT NULL,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ma_commands(actor TEXT NOT NULL,key TEXT NOT NULL,fingerprint TEXT NOT NULL,PRIMARY KEY(actor,key));
CREATE TABLE IF NOT EXISTS ma_payables(order_id TEXT PRIMARY KEY REFERENCES ma_jobs(order_id),task_id TEXT UNIQUE NOT NULL,ref TEXT UNIQUE NOT NULL,data TEXT NOT NULL);
`;
function manager(a:RegistryActor,write=false){check(a?.sector==='medical' && !!a.subject && ['manager','master'].includes(a.role) &&
  a.permissions.includes('registry_read')&&(!write||a.permissions.includes('approve')),'forbidden');}
function partner(a:RegistryActor){check(a?.sector==='medical' && !!a.subject && a.role==='partner'&&a.permissions.includes('availability'),'forbidden');}
function sourceExists(db:Db,schema:'main'|'source',name:string){return !!db.prepare('SELECT 1 FROM '+schema+'.sqlite_master WHERE type=\'table\' AND name=?').get(name);}
function profiles(db:Db):PartnerProfile[]{return sourceExists(db,'main','applications')?
  db.prepare('SELECT data FROM applications').all().map(r=>JSON.parse(String(r.data))):[];}
function myProfile(db:Db,a:RegistryActor):PartnerProfile|null{
  partner(a);if(!sourceExists(db,'main','applications'))return null;
  const row=db.prepare('SELECT data FROM applications WHERE owner=?').get(a.subject);return row?JSON.parse(String(row.data)):null;
}
function ownOrder(o:RoutingOrder,owner:CustomerOwner){check(owner && owner.subject===o.owner && owner.organization===o.organization,'not_found');}
function sourceOrder(db:Db,id:string):RoutingOrder{
  const row=sourceExists(db,'source','orders')&&db.prepare('SELECT id,org,owner,data FROM source.orders WHERE id=?').get(id);
  check(row,'not_found');
  const o=JSON.parse(String(row.data));
  const region=partnerDistricts.find(g=>(g.district===o.district || g.districtBn===o.district) &&
    (g.division===o.division||g.divisionBn===o.division));
  return {id:String(row.id),owner:String(row.owner),organization:String(row.org),division:region?.division??'',
    district:region?.district??'',upazila:o.locality,capability:o.service==='center_visit'?'center_visit':o.service==='home_request'?'home_service':null,
    service:o.service,contact:o.name===customerDemoContact.name && o.mobile===customerDemoContact.mobile?{name:o.name,mobile:o.mobile}:null,
    consented:o.id===row.id && !!o.terms?.version&&Number.isFinite(Date.parse(o.terms?.acceptedAt)),paid:o.paymentStatus==='verified',
    cancelled:o.cancelled===true||o.status==='cancelled',protectedWorkflow:
      (typeof o.clinicalStatus==='string' && !['not_started','pending'].includes(o.clinicalStatus)) ||
      (typeof o.documentStatus==='string' && ['in_progress','complete','verified'].includes(o.documentStatus))};
}
const save=(db:Db,j:Job)=>db.prepare('UPDATE ma_jobs SET data=? WHERE order_id=?').run(JSON.stringify(j),j.orderId);
function getJob(db:Db,id:string):Job{const row=db.prepare('SELECT data FROM ma_jobs WHERE order_id=?').get(id);check(row,'not_found');return JSON.parse(String(row.data));}
function getOffer(db:Db,id:string):Offer{const r=db.prepare('SELECT data FROM ma_offers WHERE id=?').get(id);check(r,'not_found');return JSON.parse(String(r.data));}
function currentOffer(db:Db,j:Job):Offer|null{const r=db.prepare('SELECT data FROM ma_offers WHERE order_id=? AND active=1').get(j.orderId);return r?JSON.parse(String(r.data)):null;}
function saveOffer(db:Db,f:Offer){db.prepare('UPDATE ma_offers SET active=?,data=? WHERE id=?').run(+f.active,JSON.stringify(f),f.offerId);}
function mark(db:Db,j:Job,state:AssignmentState,reason:string,actor:string,now:number,evidence:unknown=null){
  j.state=state;j.reason=reason;j.history.push({state,reason,at:date(now),actor,partnerId:j.partnerId});
  db.prepare('INSERT INTO ma_audit VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),j.orderId,j.offerId,state,actor,reason,date(now),JSON.stringify(evidence));
}
function notice(db:Db,j:Job,kind:string,occurrence:string){
  const assignmentId=j.offerId??('ROUTING-'+j.orderId);
  const key=JSON.stringify([j.orderId,assignmentId,kind,occurrence]);
  const portalPath=kind==='manager_exception'?'/medical/partners/manager':kind==='customer_assignment_update'?'/medical/customer':'/medical/partners/dashboard';
  const message={orderId:j.orderId,assignmentId,...(['document_task_started','task_overdue','missing_document_reminder'].includes(kind)?{taskId:'DOC-'+j.orderId}:{}),kind,channel:'official_meta_whatsapp',status:'local_only',portalPath};
  db.prepare('INSERT OR IGNORE INTO ma_outbox VALUES(?,?,?,?,?)').run(key,j.orderId,assignmentId,kind,JSON.stringify(message));
}
function once(db:Db,actor:string,key:string,body:unknown,work:()=>void){
  check(validRequestKey(key));const sig=JSON.stringify(body);
  const r=db.prepare('SELECT fingerprint FROM ma_commands WHERE actor=? AND key=?').get(actor,key);
  if(r){check(r.fingerprint===sig,'conflict');return;}
  work();db.prepare('INSERT INTO ma_commands VALUES(?,?,?)').run(actor,key,sig);
}
function startJob(db:Db,o:RoutingOrder,policy:AssignmentPolicy):Job{
  const existing=db.prepare('SELECT data FROM ma_jobs WHERE order_id=?').get(o.id);
  if(existing)return JSON.parse(String(existing.data));
  const j:Job={orderId:o.id,organization:o.organization,customer:o.owner,district:o.district,service:o.service,state:'awaiting_eligibility',
    reason:'order_ineligible',stage:null,partnerId:null,offerId:null,confirmBy:null,taskDueAt:null,history:[],candidates:[],
    attemptedStages:[],gap:null,ruleVersion:policy.version,policy,nextAt:0,attempts:0,progressProtected:false};
  db.prepare('INSERT INTO ma_jobs VALUES(?,?)').run(o.id,JSON.stringify(j));return j;
}
function candidates(db:Db,o:RoutingOrder,j:Job,now:number,ownOffer?:Offer,includeFailed=false,firstTierOnly=false,allowReviewedChange=false):RankedCandidate[]{
  const helds=new Map(db.prepare('SELECT partner,count(*) n FROM ma_offers WHERE active=1 GROUP BY partner').all().map(r=>[String(r.partner),Number(r.n)]));
  if(ownOffer?.active)helds.set(ownOffer.partnerId,Math.max(0,(helds.get(ownOffer.partnerId)??0)-1));
  const directory=profiles(db);
  const failed=new Set<string>();
  if(!includeFailed){
    for(const r of db.prepare('SELECT data FROM ma_offers WHERE order_id=? AND active=0 ORDER BY rowid DESC').all(j.orderId)){
      const previous:Offer=JSON.parse(String(r.data));
      const changed=allowReviewedChange && directory.some(p=>p.partnerId===previous.partnerId &&
        Number.isSafeInteger(previous.registryRevision) && p.revision>Number(previous.registryRevision));
      if(!changed)failed.add(previous.partnerId);
    }
  }
  const history=new Map<string,{responded:number;resolved:number}>();
  for(const r of db.prepare("SELECT partner,data FROM ma_offers WHERE active=0 OR json_extract(data,'$.confirmedAt') IS NOT NULL").all()){
    const f:Offer=JSON.parse(String(r.data));
    if(!f.response)continue;
    const h=history.get(f.partnerId)??{responded:0,resolved:0};
    h.resolved++;if(f.response!=='expired')h.responded++;history.set(f.partnerId,h);
  }
  return rankPartners(o,directory,helds,failed,j.policy,now,history,firstTierOnly);
}
// An active offer needs only its own partner's current authoritative row and
// slot usage. Reading it never requires ranking every institution again.
function currentEligible(db:Db,o:RoutingOrder,j:Job,f:Offer,now:number):boolean{
  if(!routingEligible(o,j.policy)||!o.capability||!sourceExists(db,'main','applications'))return false;
  const r=db.prepare('SELECT data FROM applications WHERE partner_id=?').get(f.partnerId);
  if(!r)return false;
  const profile:PartnerProfile=JSON.parse(String(r.data));
  const slots=Number(db.prepare('SELECT count(*) n FROM ma_offers WHERE partner=? AND active=1').get(f.partnerId)?.n??0);
  return profile.capabilities.includes('document_collection') && partnerAssignable(profile,o.capability,o.district,Math.max(1,slots),now);
}
function exception(db:Db,j:Job,reason:string,gap:string,actor:string,now:number){
  if(j.state==='manager_review_required'&&j.reason===reason)return;
  j.gap=gap;mark(db,j,'manager_review_required',reason,actor,now);notice(db,j,'manager_exception',reason+'-'+j.attempts);
}
function search(db:Db,j:Job,o:RoutingOrder,now:number,actor:string,manual?:string,manualReason?:string,allowReviewedChange=false){
  if(!routingEligible(o,j.policy)){if(j.state!=='awaiting_eligibility'||!j.history.length)mark(db,j,'awaiting_eligibility','order_ineligible',actor,now);return;}
  if(j.attempts>=j.policy.maxAttempts){exception(db,j,'attempt_limit','repeated_failure',actor,now);return;}
  if(now<j.nextAt){return;}
  const ranked=candidates(db,o,j,now,undefined,false,!manual,allowReviewedChange);
  check(!manual||ranked.some(c=>c.partnerId===manual),'ineligible');
  j.candidates=ranked;mark(db,j,'searching','search_started',actor,now);
  const candidate=manual?ranked.find(c=>c.partnerId===manual):ranked[0];
  j.attemptedStages=Array.from({length:candidate?.stage??6},(_,i)=>i+1);
  if(!candidate){
    const saturated=profiles(db).some(p=>{
      if(!o.capability || !p.partnerId || !p.capabilities.includes('document_collection'))return false;
      const busy=p.tasks.filter(t=>t.status!=='complete').length;
      const held=Number(db.prepare('SELECT COUNT(*) AS n FROM ma_offers WHERE partner=? AND active=1').get(p.partnerId)?.n??0);
      return p.availability.capacity<=busy+held && partnerAssignable({...p,availability:{...p.availability,capacity:busy+held+1}},o.capability,o.district,1,now);
    });
    exception(db,j,'no_eligible_partner',j.attempts?'repeated_failure':saturated?'capacity_gap':'coverage_gap',actor,now);return;
  }
  j.gap=null;j.partnerId=candidate.partnerId;j.stage=candidate.stage;j.attempts++;
  j.offerId='OFFER-'+randomUUID();j.confirmBy=date(now+minutes(j.policy.offerMinutes));j.taskDueAt=null;
  const f:Offer={orderId:j.orderId,offerId:j.offerId,state:'awaiting_confirmation',service:o.service,district:o.district,partnerId:j.partnerId,
    registryRevision:profiles(db).find(p=>p.partnerId===j.partnerId)?.revision,offeredAt:date(now),confirmBy:j.confirmBy,confirmedAt:null,taskDueAt:null,contact:null,documents:[],payableRef:null,active:true};
  db.prepare('INSERT INTO ma_offers VALUES(?,?,?,?,?)').run(f.offerId,o.id,f.partnerId,1,JSON.stringify(f));
  mark(db,j,'partner_offered',manualReason??'eligible_partner_selected',actor,now,{policy:j.policy,candidate,ranked,attemptedStages:j.attemptedStages});
  mark(db,j,'awaiting_confirmation','awaiting_partner_confirmation',actor,now);notice(db,j,'new_assignment_offer','once');notice(db,j,'customer_assignment_update','offered');
}
function release(db:Db,j:Job,f:Offer,state:AssignmentState,reason:string,now:number,actor:string){
  if(state==='confirmation_expired')f.response='expired';
  if(state==='declined'&&reason!=='partner_ineligible'&&!f.confirmedAt)f.response='declined';
  f.state=state;f.active=j.progressProtected;saveOffer(db,f);
  mark(db,j,state,reason,actor,now);notice(db,j,state==='confirmation_expired'?'assignment_expired':'assignment_declined',reason);
  if(j.progressProtected){
    exception(db,j,'safe_handoff_required','handoff_review',actor,now);return;
  }
  notice(db,j,'reassignment',reason);j.nextAt=now+minutes(j.policy.cooldownMinutes);
  j.partnerId=null;j.offerId=null;j.stage=null;j.confirmBy=null;j.taskDueAt=null;
  mark(db,j,'reassignment_pending',j.policy.cooldownMinutes?'cooldown':reason,actor,now);
}
function step(db:Db,o:RoutingOrder,j:Job,now:number,actor:string){
  if(j.state==='assignment_closed'||j.state==='cancelled')return;
  const f=currentOffer(db,j);
  if(o.cancelled){
    if(f){f.active=false;f.state='cancelled';saveOffer(db,f);}
    mark(db,j,'cancelled','order_cancelled',actor,now);notice(db,j,'customer_assignment_update','cancelled');save(db,j);return;
  }
  if(o.protectedWorkflow)j.progressProtected=true;
  if(j.state==='manager_review_required'){
    if(!j.progressProtected && j.reason==='no_eligible_partner' && now>=j.nextAt && j.attempts<j.policy.maxAttempts &&
       candidates(db,o,j,now,undefined,false,true).length) {search(db,j,o,now,actor);save(db,j);}
    return;
  }
  if(!f && j.progressProtected){exception(db,j,'safe_handoff_required','handoff_review',actor,now);save(db,j);return;}
  if(f){
    if(!f.confirmedAt && now>=Date.parse(f.confirmBy))release(db,j,f,'confirmation_expired','confirmation_timeout',now,actor);
    else if(!currentEligible(db,o,j,f,now))release(db,j,f,'declined','partner_ineligible',now,actor);
    else if(!f.confirmedAt && now>=Date.parse(f.offeredAt)+minutes(j.policy.reminderMinutes))notice(db,j,'confirmation_reminder','once');
    else if(f.taskDueAt && now>=Date.parse(f.taskDueAt)){
      notice(db,j,'task_overdue','once');
      const received=sourceExists(db,'main','md_revisions')?Number(db.prepare('SELECT COUNT(DISTINCT kind) n FROM md_revisions WHERE offer=? AND current=1').get(f.offerId)?.n):0;
      if(received<3)notice(db,j,'missing_document_reminder','once');
      if(now>=Date.parse(f.taskDueAt)+minutes(j.policy.escalationMinutes)){
        j.progressProtected=true;f.active=true;f.state='manager_review_required';saveOffer(db,f);
        exception(db,j,'safe_handoff_required','handoff_review',actor,now);
      }
    }
  }
  if(['awaiting_eligibility','searching','reassignment_pending'].includes(j.state))search(db,j,o,now,actor);
  save(db,j);
}
function customerProjection(j:Job):CustomerAssignmentStatus{
  switch(j.state){
    case 'awaiting_confirmation':case 'partner_offered':return 'awaiting_confirmation';
    case 'confirmed':return 'partner_confirmed';
    case 'in_progress':return 'collecting_documents';
    case 'manager_review_required':return 'assistance_required';
    case 'assignment_closed':return 'assignment_closed';
    case 'cancelled':return 'cancelled';
    default:return 'awaiting_partner';
  }
}
function projectedManager(db:Db,j:Job,now:number):ManagerAssignment{
  const {orderId,organization,district,service,state,reason,stage,partnerId,offerId,confirmBy,taskDueAt,history,attemptedStages,gap,ruleVersion}=j;
  const o=sourceOrder(db,j.orderId),f=currentOffer(db,j);
  const liveCandidates=candidates(db,o,j,now,f??undefined,false,false,true);
  return {orderId,organization,district,service,state,reason,stage,partnerId,offerId,confirmBy,taskDueAt,history,
    candidates:liveCandidates,attemptedStages,gap,ruleVersion};
}
function partnerRows(db:Db,a:RegistryActor,now:number):PartnerAssignment[]{
  const p=myProfile(db,a);if(!p?.partnerId)return [];
  return db.prepare('SELECT data FROM ma_offers WHERE partner=? ORDER BY rowid DESC').all(p.partnerId).map(r=>{
    const f:Offer=JSON.parse(String(r.data)),o=sourceOrder(db,f.orderId),j=getJob(db,f.orderId);
    const valid=f.active && !o.cancelled && j.state!=='manager_review_required' && (!f.taskDueAt || now<Date.parse(f.taskDueAt)+minutes(j.policy.escalationMinutes)) && currentEligible(db,o,j,f,now);
    // Reauthorize against the currently active offer and license even between worker ticks.
    const contact=valid && f.confirmedAt && (j.state==='confirmed'||j.state==='in_progress') ? o.contact:null;
    return {orderId:f.orderId,offerId:f.offerId,state:f.state,service:f.service,district:f.district,offeredAt:f.offeredAt,
      confirmBy:f.confirmBy,confirmedAt:f.confirmedAt,taskDueAt:f.taskDueAt,contact,documents:f.documents,payableRef:f.payableRef};
  });
}
export function assignmentTransaction<T>(directory:string,clock:()=>number,write:boolean,fn:(db:Db,now:number)=>T, schema?:string):T{
    const sqlite=process.getBuiltinModule('node:sqlite') as {DatabaseSync:new(path:string)=>Db}|undefined;
    if(!sqlite)throw new Error('Local assignment database unavailable');
    const db=new sqlite.DatabaseSync(join(directory,'partners.sqlite'));
    try{
      db.exec('PRAGMA busy_timeout=5000;PRAGMA foreign_keys=ON;');
      db.prepare('ATTACH DATABASE ? AS source').run(join(directory,'orders.sqlite'));db.exec(ddl);
      if(schema)db.exec(schema);
      db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
      try {const r=fn(db,clock());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}
    }finally{db.close();}
  }

export function createAssignmentStore(directory:string,policy:AssignmentPolicy=localAssignmentPolicy,clock:()=>number=Date.now){
  validateRoutingPolicy(policy);
  const tx=<T>(write:boolean,fn:(db:Db,now:number)=>T)=>assignmentTransaction(directory,clock,write,fn);
  function tick(db:Db,now:number,actor:string){
    if(!sourceExists(db,'source','orders'))return;
    for(const r of db.prepare('SELECT id FROM source.orders ORDER BY rowid').all()){
      const o=sourceOrder(db,String(r.id));step(db,o,startJob(db,o,policy),now,actor);
    }
  }
  function operator(a:RegistryActor,id:string,choose:string|null,reason:string,key:string){
    manager(a,true);check(reason===(choose?'reviewed_eligible_partner':'verified_conditions_changed'));
    return tx(true,(db,now)=>{
      const o=sourceOrder(db,id),j=startJob(db,o,policy);
      once(db,a.subject,key,[id,choose,reason],()=>{
        check(!o.cancelled && !currentOffer(db,j) && !j.progressProtected && !['assignment_closed','cancelled'].includes(j.state),'invalid_transition');
        check(routingEligible(o,j.policy)&&j.attempts<j.policy.maxAttempts && now>=j.nextAt,'ineligible');
        if(!choose)check(j.state==='manager_review_required' || j.state==='reassignment_pending','invalid_transition');
        mark(db,j,'searching',reason,a.subject,now);
        search(db,j,o,now,a.subject,choose??undefined,choose?reason:undefined,true);save(db,j);
      });
      return projectedManager(db,getJob(db,id),now);
    });
  }
  return {
    syncOrder(owner:CustomerOwner,id:string):CustomerAssignmentStatus{
      return tx(true,(db,now)=>{const o=sourceOrder(db,id);ownOrder(o,owner);const j=startJob(db,o,policy);
        step(db,o,j,now,'local-routing-worker');return customerProjection(j);});
    },
    customerStatus(owner:CustomerOwner,id:string):CustomerAssignmentStatus{
      return tx(false,(db)=>{const o=sourceOrder(db,id);ownOrder(o,owner);
        if(o.cancelled)return 'cancelled';
        const row=db.prepare('SELECT data FROM ma_jobs WHERE order_id=?').get(id);
        return row?customerProjection(JSON.parse(String(row.data))):'awaiting_partner';});
    },
    tickLocalWorker(){tx(true,(db,now)=>tick(db,now,'local-routing-worker'));},
    runWorker(a:RegistryActor,key:string){manager(a,true);return tx(true,(db,now)=>{
      once(db,a.subject,key,['run_worker'],()=>tick(db,now,a.subject));
      return db.prepare('SELECT data FROM ma_jobs ORDER BY rowid DESC').all().map(r=>projectedManager(db,JSON.parse(String(r.data)),now));});},
    managerView(a:RegistryActor){manager(a);return tx(false,(db,now)=>db.prepare('SELECT data FROM ma_jobs ORDER BY rowid DESC').all()
      .map(r=>projectedManager(db,JSON.parse(String(r.data)),now)));},
    partnerView(a:RegistryActor){partner(a);return tx(false,(db,now)=>partnerRows(db,a,now));},
    manualOffer:(a:RegistryActor,id:string,partnerId:string,reason:string,key:string)=>operator(a,id,partnerId,reason,key),
    retryException:(a:RegistryActor,id:string,reason:string,key:string)=>operator(a,id,null,reason,key),
    respond(a:RegistryActor,id:string,decision:'confirm'|'decline',reason:string,key:string){
      partner(a);check(decision==='confirm'?reason==='partner_confirmed':decision==='decline'&&['unavailable','cannot_deliver','capacity_changed'].includes(reason));
      // Store timer/eligibility invalidations even when a stale human click is refused.
      const outcome=tx(true,(db,now)=>{
        const p=myProfile(db,a),original=getOffer(db,id);check(p?.partnerId&&p.partnerId===original.partnerId,'not_found');
        const o=sourceOrder(db,original.orderId),j=getJob(db,o.id);
        step(db,o,j,now,'local-routing-worker');
        const f=getOffer(db,id);
        const replay=db.prepare('SELECT fingerprint FROM ma_commands WHERE actor=? AND key=?').get(a.subject,key);
        if(replay){check(replay.fingerprint===JSON.stringify([id,decision,reason]),'conflict');return {ok:true,rows:partnerRows(db,a,now)};}
        if(!f.active||j.offerId!==id||j.state==='manager_review_required')return {ok:false,rows:[]};
        if(decision==='confirm' && (f.confirmedAt || now>=Date.parse(f.confirmBy)))return {ok:false,rows:[]};
        once(db,a.subject,key,[id,decision,reason],()=>{
          if(decision==='decline'){
            release(db,j,f,'declined',reason,now,a.subject);
            if(j.state==='reassignment_pending')search(db,j,o,now,a.subject);
          }else{
            f.response='confirmed';f.confirmedAt=date(now);f.taskDueAt=date(now+minutes(j.policy.taskMinutes));
            j.taskDueAt=f.taskDueAt;f.state='confirmed';saveOffer(db,f);
            mark(db,j,'confirmed','partner_confirmed',a.subject,now);notice(db,j,'assignment_confirmed','once');
            notice(db,j,'document_task_started','once');notice(db,j,'customer_assignment_update','confirmed');
          }
          save(db,j);
        });
        return {ok:true,rows:partnerRows(db,a,now)};
      });check(outcome.ok,'invalid_transition');return outcome.rows;
    },
  };
}
export function assignmentStore(){
  check(process.env.NODE_ENV==='development'&&process.env.APP_ENV==='localqa'&&process.env.PROBASHLINK_LOCAL_READ_ONLY==='true'&&
    process.env.PL_MEDICAL_LOCAL_PREVIEW==='1','forbidden');
  const configuredFee = process.env.PL_MEDICAL_LOCAL_DOCUMENT_FEE_MINOR;
  check(configuredFee === undefined || /^(?:0|[1-9][0-9]{0,4})$/.test(configuredFee), 'invalid_input');
  return createAssignmentStore(customerPreviewDirectory(), {
    ...localAssignmentPolicy, feeMinor: configuredFee === undefined ? localAssignmentPolicy.feeMinor : Number(configuredFee),
  });
}

export function assignmentDocumentContext(db:Db,offerId:string,now:number){
  const f=getOffer(db,offerId),j=getJob(db,f.orderId),o=sourceOrder(db,f.orderId);
  const profile=sourceExists(db,'main','applications') && db.prepare('SELECT owner FROM applications WHERE partner_id=?').get(f.partnerId);
  const latest=!!profile && j.offerId===offerId && !!f.confirmedAt && !o.cancelled && o.consented && o.owner===j.customer && o.organization===j.organization;
  const withinWindow=!f.taskDueAt || now<Date.parse(f.taskDueAt)+minutes(j.policy.escalationMinutes);
  const effective=latest && currentEligible(db,o,j,f,now);
  const active=effective && withinWindow && f.active && ['confirmed','in_progress'].includes(j.state);
  return {orderId:o.id,organization:o.organization,customer:o.owner,offerId,partner:f.partnerId,partnerSubject:profile?String(profile.owner):null,
    taskId:'DOC-'+o.id,confirmedAt:f.confirmedAt,dueAt:f.taskDueAt,payableRef:f.payableRef,latest:!!latest,active:!!active,
    eligible:!!effective,closed:!!latest && !f.active && j.state==='assignment_closed',canReopen:!!effective && !currentOffer(db,j),state:j.state};
}
export function assertDocumentCustomer(db:Db,owner:CustomerOwner,orderId:string){ownOrder(sourceOrder(db,orderId),owner);}

// All revision and payable updates share this caller-owned transaction. This is
// the sole writer of assignment completion and the existing order-level payable.
export function updateDocumentAssignment(db:Db,offerId:string,docs:readonly CollectionDocument[],actor:string,now:number){
  const f=getOffer(db,offerId),j=getJob(db,f.orderId),o=sourceOrder(db,f.orderId);
  const context=assignmentDocumentContext(db,offerId,now);
  check(context.active || context.closed,'ineligible');
  const task:CollectionTask={id:context.taskId,kind:'document_collection',orderId:o.id,organizationId:o.organization,
    partnerId:f.partnerId,confirmedAt:f.confirmedAt,agreedFeeMinor:j.policy.feeMinor};
  f.documents=docs.filter(d=>d.review==='verified'&&d.reviewedRevision===d.revision).map(d=>d.kind);
  j.progressProtected=true;
  const prior=db.prepare('SELECT ref,data FROM ma_payables WHERE order_id=?').get(o.id);
  if(documentCollectionStatus(task,docs)==='complete'){
    const proposal=planCollectionPayable(task,docs,prior?JSON.parse(String(prior.data)):null,date(now));
    if(proposal.effect==='create'){
      f.payableRef='PAYABLE-'+randomUUID();
      db.prepare('INSERT INTO ma_payables VALUES(?,?,?,?)').run(o.id,task.id,f.payableRef,JSON.stringify(proposal.payable));
    } else {check(proposal.effect==='existing'&&prior,'conflict');f.payableRef=String(prior.ref);}
    if(j.state!=='assignment_closed')mark(db,j,'assignment_closed','documents_verified',actor,now);
    f.state='assignment_closed';f.active=false;
  }else{
    if(context.closed && !context.canReopen){
      exception(db,j,'safe_handoff_required','handoff_review',actor,now);f.state='manager_review_required';f.active=false;
    }else{
      if(context.closed){f.active=true;f.taskDueAt=date(now+minutes(j.policy.taskMinutes));j.taskDueAt=f.taskDueAt;}
      if(j.state!=='in_progress')mark(db,j,'in_progress',prior?'document_correction':'documents_started',actor,now);
      f.state='in_progress';
    }
  }
  saveOffer(db,f);save(db,j);return f.payableRef;
}
