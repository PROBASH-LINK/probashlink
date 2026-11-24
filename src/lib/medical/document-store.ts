import 'server-only';
import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {customerPreviewDirectory} from './customer-order-directory';
import {validRequestKey,type CustomerOwner} from './customer-order';
import {AssignmentError} from './assignment-types';
import {assignmentTransaction,assignmentDocumentContext,assertDocumentCustomer,updateDocumentAssignment,type AssignmentDb} from './assignment-store';
import type {RegistryActor} from './partner-registry';
import {requiredDocumentKinds,type CollectionDocument, type DocumentSource,type DocumentKind} from './task';
import type {ValidatedMedicalDocument} from './document-validation';
import {documentCheck as check,DocumentError,documentReviewReasons,type DocumentTaskView,type DocumentSlot,type DocumentState,
  type DocumentDecision,type DocumentReadPurpose,type CustomerDocumentProgress} from './document-types';

type Db=AssignmentDb;
type Context=ReturnType<typeof assignmentDocumentContext>;
const iso=(n:number)=>new Date(n).toISOString();
const sha=(v:string|Uint8Array)=>createHash('sha256').update(v).digest('hex');
const docStates="'uploaded','quarantined','validation_pending','verification_pending','verified','rejected','replacement_required','superseded'";
const schema=`
CREATE UNIQUE INDEX IF NOT EXISTS ma_offer_parent ON ma_offers(id,order_id);
CREATE TABLE IF NOT EXISTS md_revisions(
 id TEXT PRIMARY KEY, offer TEXT NOT NULL, ord TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('passport_scan','passport_size_photo','guided_camera_photo')),
 revision INTEGER NOT NULL CHECK(revision>0), current INTEGER NOT NULL CHECK(current IN(0,1)), state TEXT NOT NULL CHECK(state IN(${docStates})),
 uploader TEXT NOT NULL, at TEXT NOT NULL, digest TEXT NOT NULL, mime TEXT NOT NULL, extension TEXT NOT NULL,
 technical TEXT NOT NULL, quarantined INTEGER NOT NULL CHECK(quarantined IN(0,1)), bytes BLOB NOT NULL,
 capture_ref TEXT, decision_ref TEXT, reason TEXT, predecessor TEXT REFERENCES md_revisions(id),
 FOREIGN KEY(offer,ord) REFERENCES ma_offers(id,order_id), UNIQUE(ord,kind,revision),
 CHECK((kind='guided_camera_photo')=(capture_ref IS NOT NULL)));
CREATE UNIQUE INDEX IF NOT EXISTS md_current_slot ON md_revisions(ord,kind) WHERE current=1;
CREATE INDEX IF NOT EXISTS md_revision_lookup ON md_revisions(offer,kind,revision);
CREATE TABLE IF NOT EXISTS md_events(id TEXT PRIMARY KEY, offer TEXT NOT NULL REFERENCES ma_offers(id), revision_id TEXT REFERENCES md_revisions(id),
 actor TEXT NOT NULL, action TEXT NOT NULL, reason TEXT, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS md_commands(actor TEXT NOT NULL, key TEXT NOT NULL, fingerprint TEXT NOT NULL, PRIMARY KEY(actor,key));
CREATE TABLE IF NOT EXISTS md_tickets(digest TEXT PRIMARY KEY,actor TEXT NOT NULL,offer TEXT NOT NULL REFERENCES ma_offers(id),kind TEXT NOT NULL,
 revision INTEGER NOT NULL,purpose TEXT NOT NULL,key TEXT NOT NULL,expires INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0,UNIQUE(actor,purpose,key));
CREATE TABLE IF NOT EXISTS md_ticket_seed(singleton INTEGER PRIMARY KEY CHECK(singleton=1),seed BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS md_failures(offer TEXT NOT NULL REFERENCES ma_offers(id),kind TEXT NOT NULL,revision INTEGER NOT NULL,reason TEXT NOT NULL,
 count INTEGER NOT NULL CHECK(count>0), PRIMARY KEY(offer,kind,revision));
CREATE TABLE IF NOT EXISTS md_adjustment(ord TEXT PRIMARY KEY REFERENCES ma_jobs(order_id),payable_ref TEXT NOT NULL,opened_at TEXT NOT NULL,ref TEXT NOT NULL);
`;
const slotColumns='id,offer,ord,kind,revision,state,uploader,at,digest,quarantined,capture_ref,decision_ref,reason,technical';
const current=(db:Db,ctx:Context,kind:DocumentKind)=>db.prepare('SELECT '+slotColumns+' FROM md_revisions WHERE offer=? AND ord=? AND kind=? AND current=1').get(ctx.offerId,ctx.orderId,kind);
function reviewer(actor:RegistryActor){
  check(actor?.sector==='medical' && !!actor.subject && ['manager','master'].includes(actor.role) &&
    (actor.permissions as readonly string[]).includes('document_review'),'forbidden');
}
function partner(actor:RegistryActor){
  check(actor?.sector==='medical' && !!actor.subject && actor.role==='partner' && actor.permissions.includes('availability'),'forbidden');
}
function ownUpload(actor:RegistryActor,c:Context){
  partner(actor);check(c.partnerSubject===actor.subject,'not_found');check(c.latest && c.active,'forbidden');
}
function authorizedRead(actor:RegistryActor,c:Context,mode:DocumentReadPurpose){
  if(mode==='own_submission')ownUpload(actor,c);
  else {check(mode==='document_review');reviewer(actor);check(c.latest && (c.active||c.closed),'forbidden');}
}
function scope(db:Db,id:string,now:number){
  try{return assignmentDocumentContext(db,id,now);}catch(e){if(e instanceof AssignmentError)throw new DocumentError('not_found');throw e;}
}
function event(db:Db,c:Context,revisionId:string|null,actor:string,action:string,reason:string|null,now:number){
  const id='DEVT-'+randomUUID();
  db.prepare('INSERT INTO md_events VALUES(?,?,?,?,?,?,?)').run(id,c.offerId,revisionId,actor,action,reason,iso(now));
  return id;
}
function notify(db:Db,c:Context,kind:string,revisionId:string|null,source:string){
  const key=JSON.stringify([c.orderId,c.offerId,kind,source]);
  const portalPath=kind==='manager_escalation'?'/medical/partners/manager/documents':kind==='customer_document_update'?'/medical/customer':'/medical/partners/dashboard';
  const payload={channel:'official_meta_whatsapp',status:'local_only',orderId:c.orderId,assignmentId:c.offerId,taskId:c.taskId,documentRevision:revisionId,kind,portalPath};
  db.prepare('INSERT OR IGNORE INTO ma_outbox VALUES(?,?,?,?,?)').run(key,c.orderId,c.offerId,kind,JSON.stringify(payload));
}
function replay(db:Db,actor:string,key:string,body:unknown):boolean{
  check(validRequestKey(key));const fingerprint=sha(JSON.stringify(body));
  const row=db.prepare('SELECT fingerprint FROM md_commands WHERE actor=? AND key=?').get(actor,key);
  if(row){check(row.fingerprint===fingerprint,'conflict');return true;}
  db.prepare('INSERT INTO md_commands VALUES(?,?,?)').run(actor,key,fingerprint);return false;
}
function documentSource(reference:unknown):DocumentSource {
  if (typeof reference !== 'string') return 'upload';
  return reference.startsWith('gallery:') ? 'gallery' : 'guided_camera';
}

function slots(db:Db,c:Context,reviewDetails:boolean):DocumentSlot[]{
  return requiredDocumentKinds.map(kind=>{
    const row=current(db,c,kind);
    const rev=Number(row?.revision??0);
    const failed=db.prepare('SELECT reason FROM md_failures WHERE offer=? AND kind=? AND revision=?').get(c.offerId,kind,rev);
    return {kind,revision:rev,status:row?String(row.state) as DocumentState:failed?'replacement_required':'missing',
      reason:row?.reason?String(row.reason):failed?String(failed.reason):null,uploadedAt:row?String(row.at):null,
      evidenceRef:reviewDetails&&row?.decision_ref?String(row.decision_ref):null,
      ...(row?{source:documentSource(row.capture_ref)}:{}),
      ...(reviewDetails&&row?{checks:JSON.parse(String(row.technical))}:{})};
  });
}
function view(db:Db,c:Context,now:number,reviewDetails=false):DocumentTaskView{
  const rows=slots(db,c,reviewDetails);
  const hold=db.prepare('SELECT 1 FROM md_adjustment WHERE ord=?').get(c.orderId);
  let state:DocumentTaskView['state']='collecting';
  if(hold)state='adjustment_review';
  else if(rows.every(r=>r.status==='verified') && c.payableRef && c.closed)state='complete';
  else if(!c.active)state='unavailable';
  else if(rows.some(r=>['rejected','replacement_required','quarantined'].includes(r.status)))state='correction_required';
  else if(rows.some(r=>r.status==='verification_pending'))state='review_pending';
  return {orderId:c.orderId,offerId:c.offerId,taskId:c.taskId,state,dueAt:c.dueAt,payableRef:c.payableRef,slots:rows,
    overdue:!!c.dueAt && !c.closed && now>=Date.parse(c.dueAt)};
}
function reconcile(db:Db,c:Context,actor:string,revisionId:string,now:number){
  const rows=db.prepare('SELECT '+slotColumns+' FROM md_revisions WHERE offer=? AND ord=? AND current=1').all(c.offerId,c.orderId);
  const docs:CollectionDocument[]=rows.map(r=>({
    kind:String(r.kind) as DocumentKind,taskId:c.taskId,orderId:c.orderId,organizationId:c.organization,partnerId:c.partner,
    objectRef:String(r.id),revision:Number(r.revision),reviewedRevision:r.state==='verified'?Number(r.revision):null,
    review:r.state==='verified'?'verified':r.state==='rejected'?'rejected':'pending',source:documentSource(r.capture_ref),
  }));
  const complete=requiredDocumentKinds.every(k=>docs.some(d=>d.kind===k&&d.review==='verified'));
  if(!complete && c.payableRef && c.closed){
    const ref='ADJUST-'+randomUUID();
    db.prepare('INSERT OR IGNORE INTO md_adjustment VALUES(?,?,?,?)').run(c.orderId,c.payableRef,iso(now),ref);
    event(db,c,revisionId,actor,'financial_adjustment_review','preserve_existing_payable',now);
    notify(db,c,'manager_escalation',revisionId,'adjustment-'+revisionId);
  }
  const payable=updateDocumentAssignment(db,c.offerId,docs,actor,now);
  if(complete){
    notify(db,c,'document_collection_completed',revisionId,'initial_completion');
    if(payable)notify(db,c,'partner_payable_eligibility',revisionId,'initial_eligibility');
  }
  notify(db,c,'customer_document_update',revisionId,'revision-'+revisionId+'-'+rows.map(r=>r.state).join('-'));
}
function makeTicket(db:Db,c:Context,actor:string,kind:DocumentKind,revision:number,purpose:string,key:string,now:number,ttl:number){
  check(validRequestKey(key));
  db.prepare('INSERT OR IGNORE INTO md_ticket_seed VALUES(1,?)').run(randomBytes(32));
  const seed=db.prepare('SELECT seed FROM md_ticket_seed WHERE singleton=1').get()!.seed as Uint8Array;
  const token=createHmac('sha256',seed).update(JSON.stringify([actor,c.offerId,kind,revision,purpose,key])).digest('base64url');
  const digest=sha(token);
  const prior=db.prepare('SELECT digest,expires,used FROM md_tickets WHERE actor=? AND purpose=? AND key=?').get(actor,purpose,key);
  if(prior){check(prior.digest===digest,'conflict');check(!prior.used&&Number(prior.expires)>now,purpose==='capture'?'capture_expired':'access_expired');
    return {token,expiresAt:iso(Number(prior.expires))};}
  db.prepare('INSERT INTO md_tickets(digest,actor,offer,kind,revision,purpose,key,expires) VALUES(?,?,?,?,?,?,?,?)')
    .run(digest,actor,c.offerId,kind,revision,purpose,key,now+ttl);
  return {token,expiresAt:iso(now+ttl)};
}
function redeem(db:Db,actor:string,token:string,now:number,code:'capture_expired'|'access_expired'){
  check(typeof token==='string' && /^[a-zA-Z0-9_-]{43}$/.test(token),code);
  const digest=sha(token),row=db.prepare('SELECT * FROM md_tickets WHERE digest=? AND actor=?').get(digest,actor);
  check(row && !row.used && now<Number(row.expires),code);
  db.prepare('UPDATE md_tickets SET used=1 WHERE digest=? AND used=0').run(digest);
  return row;
}
function validKind(kind:DocumentKind){check(requiredDocumentKinds.includes(kind));}
const clearTextReason=(value:string)=>/^[a-z0-9_]{1,64}$/.test(value)?value:'invalid_document';

export function createDocumentStore(directory:string,clock:()=>number=Date.now){
  function tx<T>(write:boolean,fn:(db:Db,now:number)=>T):T{
    return assignmentTransaction(directory,clock,write,(db,now)=>{db.exec(schema);return fn(db,now);});
  }
  return {
    authorizeUpload(actor:RegistryActor,offerId:string,kind:DocumentKind){
      validKind(kind);tx(false,(db,now)=>ownUpload(actor,scope(db,offerId,now)));
    },
    partnerTasks(actor:RegistryActor):DocumentTaskView[]{
      partner(actor);return tx(false,(db,now)=>db.prepare("SELECT id FROM ma_offers WHERE json_extract(data,'$.confirmedAt') IS NOT NULL ORDER BY rowid DESC").all()
        .map(r=>scope(db,String(r.id),now)).filter(c=>c.partnerSubject===actor.subject && c.latest && (c.active||c.closed)).map(c=>view(db,c,now)));
    },
    reviewQueue(actor:RegistryActor):DocumentTaskView[]{
      reviewer(actor);return tx(false,(db,now)=>db.prepare("SELECT id FROM ma_offers WHERE json_extract(data,'$.confirmedAt') IS NOT NULL ORDER BY rowid DESC").all()
        .map(r=>scope(db,String(r.id),now)).filter(c=>c.latest).map(c=>view(db,c,now,true)));
    },
    captureTicket(actor:RegistryActor,offerId:string,key:string){
      return tx(true,(db,now)=>{const c=scope(db,offerId,now);ownUpload(actor,c);
        return makeTicket(db,c,actor.subject,'guided_camera_photo',Number(current(db,c,'guided_camera_photo')?.revision??0),'capture',key,now,300000);});
    },
    upload(actor:RegistryActor,offerId:string,kind:DocumentKind,expectedRevision:number,captureToken:string|null,file:ValidatedMedicalDocument,key:string){
      validKind(kind);check(Number.isSafeInteger(expectedRevision)&&expectedRevision>=0);
      check(file.bytes instanceof Uint8Array && file.bytes.length>0 && /^[a-f0-9]{64}$/.test(file.sha256) && sha(file.bytes)===file.sha256 &&
        ['verification_pending','quarantined'].includes(file.disposition) && file.evidence?.scan==='local_rules_only');
      check(captureToken===null || (kind==='guided_camera_photo' && typeof captureToken==='string' && captureToken.length>0));
      return tx(true,(db,now)=>{
        const c=scope(db,offerId,now);partner(actor);check(c.partnerSubject===actor.subject && c.latest,'not_found');
        const repeated=replay(db,actor.subject,key,['upload',offerId,kind,expectedRevision,captureToken?sha(captureToken):null,file.sha256]);
        if(repeated){check(c.active||c.closed,'forbidden');return view(db,c,now);}
        ownUpload(actor,c);
        const prior=current(db,c,kind),base=Number(prior?.revision??0);
        check(base===expectedRevision,'revision_conflict');
        check(!db.prepare('SELECT 1 FROM md_revisions WHERE ord=? AND kind<>? AND digest=?').get(c.orderId,kind,file.sha256),'conflict');
        // Existing rows keep their ticket digest. The legacy NOT NULL check on
        // the guided slot still holds, using an explicit non-ticket gallery tag.
        let capture=kind==='guided_camera_photo' && captureToken===null ? 'gallery:'+randomUUID() : null;
        if(captureToken!==null){
          const ticket=redeem(db,actor.subject,captureToken,now,'capture_expired');
          check(ticket.purpose==='capture'&&ticket.offer===offerId&&ticket.kind===kind&&Number(ticket.revision)===base,'capture_expired');
          capture=String(ticket.digest);
        }
        if(prior?.digest===file.sha256){check(!['rejected','replacement_required','quarantined'].includes(String(prior.state)),'conflict');return view(db,c,now);}
        const id='DREV-'+randomUUID(),reason=file.disposition==='quarantined'?'security_concern':null;
        if(prior){
          db.prepare("UPDATE md_revisions SET current=0,state='superseded' WHERE id=?").run(prior.id);
          event(db,c,String(prior.id),actor.subject,'superseded','replacement_uploaded',now);
        }
        db.prepare(`INSERT INTO md_revisions(id,offer,ord,kind,revision,current,state,uploader,at,digest,mime,extension,technical,quarantined,bytes,
          capture_ref,reason,predecessor) VALUES(?,?,?,?,?,1,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,offerId,c.orderId,kind,base+1,file.disposition,actor.subject,iso(now),
          file.sha256,file.mimeType,file.extension,JSON.stringify(file.evidence),+(file.disposition==='quarantined'),file.bytes,capture,reason,prior?.id??null);
        for(const state of ['uploaded','validation_pending',file.disposition]) event(db,c,id,actor.subject,state,reason,now);
        if(reason)notify(db,c,'manager_escalation',id,'quarantine-'+id);
        reconcile(db,c,actor.subject,id,now);
        return view(db,scope(db,offerId,now),now);
      });
    },
    review(actor:RegistryActor,offerId:string,kind:DocumentKind,revision:number,decision:DocumentDecision,reason:string,key:string){
      reviewer(actor);validKind(kind);
      check(Number.isSafeInteger(revision)&&revision>0 && Object.hasOwn(documentReviewReasons,decision) &&
        (documentReviewReasons[decision] as readonly string[]).includes(reason));
      return tx(true,(db,now)=>{
        const c=scope(db,offerId,now);check(c.latest && (c.active||c.closed),'forbidden');
        const r=current(db,c,kind);check(r && Number(r.revision)===revision,'revision_conflict');
        check(actor.subject!==r.uploader && actor.subject!==c.partnerSubject,'forbidden');
        if(replay(db,actor.subject,key,['review',offerId,kind,revision,decision,reason]))return view(db,c,now,true);
        const old=String(r.state);
        if(decision==='verify'){
          if(old==='verified')return view(db,c,now,true);
          check(r.quarantined===0 && old==='verification_pending' && c.active,'invalid_transition');
          // This receipt proves that the exact reviewed bytes were served to this reviewer.
          // The explicit decision is a separate synthetic content and association check.
          check(db.prepare("SELECT 1 FROM md_events WHERE revision_id=? AND actor=? AND action='private_read' AND reason='document_review'")
            .get(r.id,actor.subject),'invalid_transition');
        }else if(decision==='replace') check(['verified','verification_pending','rejected','quarantined'].includes(old),'invalid_transition');
        else if(decision==='reject') check(['verified','verification_pending','quarantined','replacement_required'].includes(old),'invalid_transition');
        else check(['verified','verification_pending','quarantined','replacement_required','rejected'].includes(old),'invalid_transition');
        const next=decision==='verify'?'verified':decision==='reject'?'rejected':decision==='replace'?'replacement_required':'quarantined';
        const evidence=event(db,c,String(r.id),actor.subject,'review.'+decision,reason,now);
        db.prepare('UPDATE md_revisions SET state=?,reason=?,decision_ref=?,quarantined=CASE WHEN ? THEN 1 ELSE quarantined END WHERE id=? AND current=1')
          .run(next,reason,evidence,+(decision==='escalate'),r.id);
        if(decision==='verify')notify(db,c,'document_verification_completed',String(r.id),'verified-'+r.id);
        else {notify(db,c,'document_correction_required',String(r.id),evidence);if(decision==='escalate')notify(db,c,'manager_escalation',String(r.id),evidence);}
        reconcile(db,c,actor.subject,String(r.id),now);
        return view(db,scope(db,offerId,now),now,true);
      });
    },
    recordUploadFailure(actor:RegistryActor,offerId:string,kind:DocumentKind,expectedRevision:number,rawReason:string,key:string){
      partner(actor);validKind(kind);check(Number.isSafeInteger(expectedRevision)&&expectedRevision>=0);
      const reason=clearTextReason(rawReason);
      return tx(true,(db,now)=>{
        const c=scope(db,offerId,now);ownUpload(actor,c);const slot=current(db,c,kind);
        check(Number(slot?.revision??0)===expectedRevision,'revision_conflict');
        if(replay(db,actor.subject,key,['failed_upload',offerId,kind,expectedRevision,reason]))return view(db,c,now);
        const r=db.prepare(`INSERT INTO md_failures VALUES(?,?,?,?,1) ON CONFLICT(offer,kind,revision)
          DO UPDATE SET count=count+1,reason=excluded.reason RETURNING count`).get(offerId,kind,expectedRevision,reason);
        event(db,c,slot?String(slot.id):null,actor.subject,'validation_failed',reason,now);
        if(Number(r?.count)>=3)notify(db,c,'manager_escalation',slot?String(slot.id):null,'repeated-'+kind+'-'+expectedRevision);
        return view(db,c,now);
      });
    },
    issueRead(actor:RegistryActor,offerId:string,kind:DocumentKind,revision:number,purpose:DocumentReadPurpose,key:string){
      validKind(kind);check(Number.isSafeInteger(revision)&&revision>0);
      return tx(true,(db,now)=>{
        const c=scope(db,offerId,now);authorizedRead(actor,c,purpose);const r=current(db,c,kind);
        check(r && Number(r.revision)===revision && r.quarantined===0,'not_found');
        const ticket=makeTicket(db,c,actor.subject,kind,revision,purpose,key,now,60000);
        return ticket;
      });
    },
    readPrivate(actor:RegistryActor,token:string):{bytes:Uint8Array;mime:string}{
      check(actor?.subject,'forbidden');
      return tx(true,(db,now)=>{
        const t=redeem(db,actor.subject,token,now,'access_expired');
        check(t.purpose==='document_review'||t.purpose==='own_submission','access_expired');
        const c=scope(db,String(t.offer),now);authorizedRead(actor,c,t.purpose);
        const r=current(db,c,t.kind as DocumentKind);
        check(r && Number(r.revision)===Number(t.revision) && r.quarantined===0,'access_expired');
        const raw=db.prepare('SELECT bytes,mime,digest FROM md_revisions WHERE id=? AND current=1 AND quarantined=0').get(r.id);
        check(raw?.bytes instanceof Uint8Array && sha(raw.bytes)===raw.digest,'not_found');
        event(db,c,String(r.id),actor.subject,'private_read',t.purpose,now);
        return {bytes:raw.bytes,mime:String(raw.mime)};
      });
    },
    customerProgress(owner:CustomerOwner,orderId:string):CustomerDocumentProgress{
      return tx(false,(db,now)=>{
        try{assertDocumentCustomer(db,owner,orderId);}catch(e){if(e instanceof AssignmentError)throw new DocumentError('not_found');throw e;}
        const j=db.prepare('SELECT data FROM ma_jobs WHERE order_id=?').get(orderId);
        if(!j)return 'not_started';
        const offerId=JSON.parse(String(j.data)).offerId;
        if(!offerId)return 'not_started';
        const c=scope(db,offerId,now);if(!c.confirmedAt||!c.latest)return 'not_started';
        const v=view(db,c,now);
        if(v.slots.every(s=>s.status==='verified') && c.closed)return 'complete';
        if(v.slots.some(s=>['rejected','quarantined','replacement_required'].includes(s.status)))return 'correction_required';
        if(v.state==='adjustment_review' && v.slots.some(s=>s.status==='verification_pending'))return 'review_pending';
        if(v.state==='unavailable')return v.slots.some(s=>s.revision>0)||c.state==='manager_review_required'||c.payableRef?'adjustment_review':'not_started';
        return v.state;
      });
    },
  };
}
export function documentStore(){
  check(process.env.NODE_ENV==='development'&&process.env.APP_ENV==='localqa'&&process.env.PROBASHLINK_LOCAL_READ_ONLY==='true'&&
    process.env.PL_MEDICAL_LOCAL_PREVIEW==='1','forbidden');
  return createDocumentStore(customerPreviewDirectory());
}
