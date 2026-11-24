import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {customerPreviewDirectory} from './customer-order-directory';
import {validRequestKey} from './customer-order';
import {collectionDeadline,documentCollectionStatus,maximumCollectionFeeMinor,planCollectionPayable,requiredDocumentKinds,
  type CollectionDocument,type CollectionTask,type DocumentKind} from './task';
import {ensure,exactFields,licenseCurrent,partnerAssignable,partnerCapabilities,partnerEffectiveState,partnerNotice,
  partnerReviewReasons,restrictedPartnerCapabilities,otherFixtureService,validateAvailability,validatePartnerInput,type PartnerInstitutionFixture,type PartnerNoticeKind,
  type PartnerProfile,type PartnerReviewInput,type PartnerSupportCategory,type RegistryActor,type RegistryPermission} from './partner-registry';

type Param=string|number|null;
type Db={exec(sql:string):void;close():void;prepare(sql:string):{
  run(...params:Param[]):unknown;get(...params:Param[]):Record<string,string>|undefined;all(...params:Param[]):Record<string,string>[];
}};
const ddl=`
CREATE TABLE IF NOT EXISTS applications(id TEXT PRIMARY KEY,owner TEXT NOT NULL UNIQUE,license TEXT NOT NULL UNIQUE,
 institution TEXT NOT NULL UNIQUE,partner_id TEXT UNIQUE,data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS requests(actor TEXT NOT NULL,key TEXT NOT NULL,fingerprint TEXT NOT NULL,app TEXT NOT NULL REFERENCES applications(id),PRIMARY KEY(actor,key));
CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,app TEXT NOT NULL REFERENCES applications(id),actor TEXT NOT NULL,action TEXT NOT NULL,at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS notices(key TEXT PRIMARY KEY,event TEXT NOT NULL REFERENCES audit(id),data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS payables(task TEXT PRIMARY KEY,ref TEXT NOT NULL UNIQUE,app TEXT NOT NULL REFERENCES applications(id),data TEXT NOT NULL);
`;
function guard(actor:RegistryActor,perm:RegistryPermission){
  ensure(actor && actor.sector==='medical' && typeof actor.subject==='string' && /^[a-zA-Z0-9.:-]{1,140}$/.test(actor.subject) &&
    Array.isArray(actor.permissions) && actor.permissions.includes(perm),'forbidden');
  const self=perm==='availability'||perm==='application';
  ensure(self?actor.role==='partner':actor.role==='master'||actor.role==='manager','forbidden');
}
function fingerprint(value:unknown):string{
  return createHash('sha256').update(JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)).digest('hex');
}
function institution(actor:RegistryActor):PartnerInstitutionFixture{
  guard(actor,'application');
  const marker=createHash('sha256').update(actor.subject).digest('hex').slice(0,16).toUpperCase();
  return {institutionName:'নমুনা প্রতিষ্ঠান '+marker,licenseNumber:'LOCAL-FIXTURE-'+marker,address:'নমুনা প্রতিষ্ঠানের ঠিকানা',
    contactName:'নমুনা দায়িত্বপ্রাপ্ত ব্যক্তি',mobile:'01000000000'};
}
function stamp(db:Db,p:PartnerProfile,actor:RegistryActor,action:string,at:string,kinds:PartnerNoticeKind[]=[]){
  const id=randomUUID();
  db.prepare('INSERT INTO audit VALUES(?,?,?,?,?)').run(id,p.id,actor.subject,action,at);
  for(const kind of kinds){
    const notice=partnerNotice(p.id,id,kind);
    db.prepare('INSERT INTO notices VALUES(?,?,?)').run(notice.key,id,JSON.stringify(notice));
  }
  return id;
}
function write(db:Db,p:PartnerProfile){
  p.revision++;
  db.prepare('UPDATE applications SET partner_id=?,data=? WHERE id=?').run(p.partnerId,JSON.stringify(p),p.id);
}
function load(db:Db,id:string,actor:RegistryActor,now:number):PartnerProfile{
  const row=actor.role==='partner'?db.prepare('SELECT data FROM applications WHERE id=? AND owner=?').get(id,actor.subject)
    :db.prepare('SELECT data FROM applications WHERE id=?').get(id);
  ensure(row,'not_found');
  const p=JSON.parse(row.data) as PartnerProfile;
  p.state=partnerEffectiveState(p,now);
  return p;
}
function perform(db:Db,actor:RegistryActor,key:string,payload:unknown,now:number,execute:()=>PartnerProfile){
  ensure(validRequestKey(key));
  const sig=fingerprint(payload);
  const prior=db.prepare('SELECT fingerprint,app FROM requests WHERE actor=? AND key=?').get(actor.subject,key);
  if(prior){ensure(prior.fingerprint===sig,'conflict');return load(db,prior.app,actor,now);}
  const p=execute();
  db.prepare('INSERT INTO requests VALUES(?,?,?,?)').run(actor.subject,key,sig,p.id);
  return p;
}
function checkReview(raw:unknown):asserts raw is PartnerReviewInput {
  ensure(raw && typeof raw==='object' && !Array.isArray(raw));
  const input=raw as Record<string,unknown>;
  ensure(typeof input.action==='string' && Object.hasOwn(partnerReviewReasons,input.action));
  const action=input.action as PartnerReviewInput['action'];
  ensure(input.reason===partnerReviewReasons[action]);
  const extras=action==='verify_license'?['expiresOn']:action==='verify_capabilities'?['capabilities','evidenceKinds']:
    action==='seed_demo_task'?['feeMinor']:[];
  ensure(exactFields(input,['action','reason',...extras]));
  if(action==='verify_license')ensure(typeof input.expiresOn==='string');
  if(action==='seed_demo_task')ensure(typeof input.feeMinor==='number');
  if(action==='verify_capabilities')for(const values of [input.capabilities,input.evidenceKinds]){
    ensure(Array.isArray(values) && values.every(value=>partnerCapabilities.includes(value)));
  }
}
function validExpiry(expiresOn:unknown,now:number):expiresOn is string {
  if(typeof expiresOn!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(expiresOn))return false;
  const day=Date.parse(expiresOn+'T00:00:00Z');
  return Number.isFinite(day) && new Date(day).toISOString().slice(0,10)===expiresOn &&
    Date.parse(expiresOn+'T00:00:00+06:00')+86_400_000>now;
}
const freshVerification=()=>({identity:false,license:false,expiresOn:null});
const supportKinds:PartnerSupportCategory[]=['general','assignment','documents','payment','complaint'];

export function partnerRegistryStore(file:string,clock:()=>number=Date.now){
  function database<T>(writing:boolean,run:(db:Db,now:number)=>T):T{
    const sqlite=process.getBuiltinModule('node:sqlite') as {DatabaseSync:new(path:string)=>Db}|undefined;
    if(!sqlite)throw new Error('Local medical preview unavailable');
    const db=new sqlite.DatabaseSync(file);
    try{
      db.exec('PRAGMA busy_timeout=5000;PRAGMA foreign_keys=ON;');
      db.exec(ddl);db.exec(writing?'BEGIN IMMEDIATE':'BEGIN');
      try{const result=run(db,clock());db.exec('COMMIT');return result;}
      catch(error){db.exec('ROLLBACK');throw error;}
    }finally{db.close();}
  }
  function application(actor:RegistryActor,input:unknown,key:string,draft:boolean){
    const data=validatePartnerInput(input,institution(actor),draft);
    return database(true,(db,now)=>perform(db,actor,key,[draft?'draft':'submit',data],now,()=>{
      const row=db.prepare('SELECT id FROM applications WHERE owner=?').get(actor.subject);
      const at=new Date(now).toISOString();
      let p:PartnerProfile;
      if(row){
        p=load(db,row.id,actor,now);
        ensure(['draft','information_required'].includes(p.state),'conflict');
        Object.assign(p,data,{verification:freshVerification(),capabilities:[]});
      }else{
        ensure(!db.prepare('SELECT 1 FROM applications WHERE license=? OR institution=?').get(data.licenseNumber,data.institutionName),'conflict');
        p={...data,id:'APP-'+randomUUID(),partnerId:null,state:'draft',revision:0,appliedAt:null,consentedAt:null,
          verification:freshVerification(),capabilities:[],availability:{available:false,capacity:0,opens:'00:00',closes:'24:00'},tasks:[],support:[],reviews:[]};
        db.prepare('INSERT INTO applications VALUES(?,?,?,?,?,?)').run(p.id,actor.subject,p.licenseNumber,p.institutionName,null,JSON.stringify(p));
      }
      p.state=draft?'draft':'submitted';
      if(!draft){p.appliedAt=at;p.consentedAt=at;}
      stamp(db,p,actor,draft?'application.draft':'application.submitted',at,draft?[]:['application_received']);
      write(db,p);return p;
    }));
  }
  function taskChange(actor:RegistryActor,id:string,taskId:string,kind:DocumentKind|null,key:string){
    guard(actor,'availability');
    return database(true,(db,now)=>{
      const p=load(db,id,actor,now);
      ensure(p.partnerId && p.verification.identity && licenseCurrent(p,now) && ['active','unavailable'].includes(p.state)
        && p.capabilities.includes('document_collection'),'ineligible');
      const t=p.tasks.find(t=>t.id===taskId);ensure(t,'not_found');
      const partnerId=p.partnerId;
      return perform(db,actor,key,[id,taskId,kind?'document':'confirm',kind],now,()=>{
        const at=new Date(now).toISOString();
        const task:CollectionTask={kind:'document_collection',id:t.id,orderId:t.orderId,organizationId:'synthetic-medical-sector',partnerId,
          agreedFeeMinor:t.feeMinor,confirmedAt:t.confirmedAt};
        if(kind===null){
          if(t.confirmedAt)return p;
          t.confirmedAt=at;
          t.deadlineAt=collectionDeadline({...task,confirmedAt:at},24*60);
          t.status='pending_documents';
          stamp(db,p,actor,'task.confirmed',at);
        }else{
          ensure(requiredDocumentKinds.includes(kind) && t.confirmedAt,'invalid_transition');
          if(t.documents.includes(kind))return p;
          t.documents.push(kind);
          // Only the built-in verified fixture is accepted. The partner supplies a slot, never a file or a review decision.
          const docs:CollectionDocument[]=t.documents.map(slot=>({kind:slot,orderId:t.orderId,taskId:t.id,
            organizationId:task.organizationId,partnerId,objectRef:'sample:'+t.id+':'+slot,revision:1,reviewedRevision:1,review:'verified',
            source:slot==='guided_camera_photo'?'guided_camera':'upload'}));
          t.status=documentCollectionStatus(task,docs);
          const plan=planCollectionPayable(task,docs,null,at);
          if(plan.effect==='create'){
            t.completedAt=at;
            t.payableRef='PAYABLE-'+randomUUID();
            db.prepare('INSERT INTO payables VALUES(?,?,?,?)').run(t.id,t.payableRef,p.id,JSON.stringify(plan.payable));
            stamp(db,p,actor,'task.collection_complete',at,['task_complete','payable_status']);
          }else stamp(db,p,actor,'task.fixture_verified',at);
        }
        write(db,p);return p;
      });
    });
  }
  return {
    fixture:institution,
    profile(actor:RegistryActor){guard(actor,'application');return database(false,(db,now)=>{
      const row=db.prepare('SELECT id FROM applications WHERE owner=?').get(actor.subject);return row?load(db,row.id,actor,now):null;});},
    list(actor:RegistryActor){guard(actor,'registry_read');return database(false,(db,now)=>
      db.prepare('SELECT id FROM applications ORDER BY rowid DESC').all().map(row=>load(db,row.id,actor,now)));},
    saveDraft:(actor:RegistryActor,input:unknown,key:string)=>application(actor,input,key,true),
    submit:(actor:RegistryActor,input:unknown,key:string)=>application(actor,input,key,false),
    review(actor:RegistryActor,id:string,input:unknown,key:string){
      checkReview(input);
      const {action}=input;
      guard(actor,['approve','reject','suspend','resume','seed_demo_task'].includes(action)?'approve':'review');
      return database(true,(db,now)=>perform(db,actor,key,[id,input],now,()=>{
        const p=load(db,id,actor,now);
        const at=new Date(now).toISOString();
        let evidenceRef:string|null=null;
        const noticeKinds:PartnerNoticeKind[]=[];
        const atState=(...allowed:PartnerProfile['state'][])=>ensure(allowed.includes(p.state),'invalid_transition');
        const proof=(type:string)=>'SYNTHETIC-EVIDENCE:'+p.id+':'+type;
        switch(action){
          case 'begin_review':
            atState('submitted','expired');
            if(p.state==='expired'){p.verification=freshVerification();p.capabilities=[];p.availability.available=false;}
            p.state='under_review';break;
          case 'request_info': atState('under_review');p.state='information_required';noticeKinds.push('information_required');break;
          case 'verify_identity': atState('under_review');p.verification.identity=true;evidenceRef=proof('identity');break;
          case 'verify_license':
            atState('under_review');ensure(p.documents.license && validExpiry(input.expiresOn,now));
            p.verification.license=true;p.verification.expiresOn=input.expiresOn;evidenceRef=proof('license');break;
          case 'verify_capabilities': {
            atState('under_review');ensure(p.verification.identity && licenseCurrent(p,now),'ineligible');
            const caps=input.capabilities, evidence=input.evidenceKinds;
            ensure(Array.isArray(caps)&&caps.length>0&&new Set(caps).size===caps.length && Array.isArray(evidence)&&
              evidence.length===caps.length && new Set(evidence).size===caps.length &&
              caps.every(c=>partnerCapabilities.includes(c)&&p.requestedCapabilities.includes(c)&&evidence.includes(c)));
            // An elevated-capability reviewer check can only use a separate
            // sample the applicant actually attached for that service.
            ensure(caps.every(c=>!restrictedPartnerCapabilities.includes(c) || p.supportingCapabilities?.includes(c)),'ineligible');
            p.capabilities=[...caps].sort();
            evidenceRef=proof(p.capabilities.map(c=>c==='other_verified'?otherFixtureService:c).join('+'));break;
          }
          case 'verify':
            atState('under_review');ensure(p.verification.identity && licenseCurrent(p,now) && p.capabilities.length>0,'ineligible');p.state='verified';break;
          case 'approve':
            atState('verified');ensure(licenseCurrent(p,now) && p.verification.identity && p.capabilities.length>0,'ineligible');
            p.partnerId??='PARTNER-'+randomUUID();p.state='active';noticeKinds.push('application_approved');break;
          case 'suspend': atState('active','unavailable');p.state='suspended';p.availability.available=false;break;
          case 'resume': atState('suspended');ensure(p.verification.identity,'ineligible');p.state=licenseCurrent(p,now)?'unavailable':'expired';break;
          case 'reject': atState('submitted','under_review','verified');p.state='rejected';noticeKinds.push('application_rejected');break;
          case 'seed_demo_task':
            atState('active');
            // Serialize with the routing worker in this same SQLite database.
            // A legacy fixture task cannot consume a slot already reserved by a live routing offer.
            const held=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ma_offers'").get()
              ? Number(db.prepare('SELECT COUNT(*) n FROM ma_offers WHERE partner=? AND active=1').get(p.partnerId)?.n??0) : 0;
            ensure(!p.tasks.length && partnerAssignable(p,'document_collection',p.district,held+1,now),'ineligible');
            ensure(typeof input.feeMinor==='number' && Number.isSafeInteger(input.feeMinor) && input.feeMinor>=0 && input.feeMinor<=maximumCollectionFeeMinor);
            p.tasks.push({id:'TASK-'+randomUUID(),orderId:'DEMO-ORDER-'+randomUUID(),assignedAt:at,completedAt:null,confirmedAt:null,deadlineAt:null,status:'awaiting_confirmation',
              documents:[],payableRef:null,feeMinor:input.feeMinor});noticeKinds.push('new_task');break;
        }
        p.reviews.push({action,reason:input.reason,reviewer:actor.subject,evidenceRef,at});
        stamp(db,p,actor,'review.'+action,at,noticeKinds);
        write(db,p);return p;
      }));
    },
    setAvailability(actor:RegistryActor,id:string,input:unknown,key:string){
      guard(actor,'availability');
      const availability=validateAvailability(input);
      return database(true,(db,now)=>{
        const p=load(db,id,actor,now);ensure(['active','unavailable'].includes(p.state) && licenseCurrent(p,now),'ineligible');
        return perform(db,actor,key,[id,'availability',availability],now,()=>{
          p.availability=availability;p.state=availability.available?'active':'unavailable';
          stamp(db,p,actor,'availability.changed',new Date(now).toISOString());write(db,p);return p;
        });
      });
    },
    confirmTask:(actor:RegistryActor,id:string,taskId:string,key:string)=>taskChange(actor,id,taskId,null,key),
    uploadDemoDocument:(actor:RegistryActor,id:string,taskId:string,kind:DocumentKind,key:string)=>taskChange(actor,id,taskId,kind,key),
    openSupport(actor:RegistryActor,id:string,category:PartnerSupportCategory,key:string){
      guard(actor,'application');ensure(supportKinds.includes(category));
      return database(true,(db,now)=>perform(db,actor,key,[id,'support',category],now,()=>{
        const p=load(db,id,actor,now);const at=new Date(now).toISOString();
        p.support.push({id:'HELP-'+randomUUID(),category,status:'open',createdAt:at});
        stamp(db,p,actor,'support.'+category,at,category==='complaint'?['manager_escalation']:[]);write(db,p);return p;
      }));
    },
  };
}
export function partnerStore(){
  ensure(process.env.NODE_ENV==='development' && process.env.APP_ENV==='localqa' &&
    process.env.PROBASHLINK_LOCAL_READ_ONLY==='true' && process.env.PL_MEDICAL_LOCAL_PREVIEW==='1','forbidden');
  return partnerRegistryStore(join(customerPreviewDirectory(),'partners.sqlite'));
}
