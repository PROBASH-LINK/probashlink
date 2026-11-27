import {after} from 'node:test';
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import ts from 'typescript';

const root=mkdtempSync(join(tmpdir(),'pl-routing-tests-'));
after(()=>rmSync(root,{recursive:true,force:true}));
mkdirSync(join(root,'node_modules/server-only'),{recursive:true});writeFileSync(join(root,'node_modules/server-only/index.js'),'');mkdirSync(join(root,'medical'));
for(const name of ['bangladesh-districts',...['partner-upazilas','partner-geography','partner-registry','partner-registry-store','task','integrations',
  'customer-order','customer-order-store','customer-pricing','customer-events','customer-order-directory','assignment-geography','assignment-types','assignment-engine','assignment-store','document-types','document-store','finance-types','finance-central','finance-store'].map(s=>'medical/'+s)]){
  const source=readFileSync(new URL('../../src/lib/'+name+'.ts',import.meta.url),'utf8');
  writeFileSync(join(root,name+'.js'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText);
}
const require=createRequire(import.meta.url),lib=name=>require(join(root,'medical/'+name+'.js'));
const {createAssignmentStore}=lib('assignment-store');
const {localAssignmentPolicy,AssignmentError}=lib('assignment-types');
const {rankPartners,routingEligible,geographicStage,validateRoutingPolicy}=lib('assignment-engine');
const {partnerDistricts,partnerUpazilas}=lib('partner-geography');
const {partnerRegistryStore}=lib('partner-registry-store');
const {partnerFixtureArea,partnerReviewReasons,partnerTermsVersion}=lib('partner-registry');
const {customerOrderStore}=lib('customer-order-store'),customer=lib('customer-order');
const {DatabaseSync}=process.getBuiltinModule('node:sqlite');
const owner={subject:'customer-A',organization:'demo-medical-sector'};
const manager={subject:'reviewer-A',sector:'medical',role:'manager',permissions:['review','approve','registry_read']};
const fakeNow=Date.parse('2026-11-25T06:00:00Z');
let serial=0;const key=()=> 'fixture-command-'+(++serial);
const deny=code=>e=>e instanceof AssignmentError && e.code===code;
function fixture(name,options={}){
  const path=join(root,name);mkdirSync(path);
  let now=fakeNow;const policy={...localAssignmentPolicy,...options};
  const store=createAssignmentStore(path,policy,()=>now);const registry=partnerRegistryStore(join(path,'partners.sqlite'),()=>now);
  const orders=customerOrderStore(join(path,'orders.sqlite'));
  function create(who=owner){
    return orders.createCustomerOrder(who,{...customer.customerDemoContact,...customer.customerDemoLocations[0],service:'center_visit',paymentChoice:'pay_later',
      priceVersion:customer.getCustomerOffer().version,termsAccepted:true},key());
  }
  function enroll(subject,district='Dhaka',locality,capacity=1){
    const actor={subject,sector:'medical',role:'partner',permissions:['application','availability']};
    const region=partnerDistricts.find(x=>x.district===district);
    const caps=['center_visit','document_collection'];
    const input={...registry.fixture(actor),...partnerFixtureArea(district),division:region.division,district,
      upazila:locality??partnerFixtureArea(district).upazila,coverageDistricts:[...new Set([district,'Dhaka'])],documents:{license:true,photo:true},
      termsVersion:partnerTermsVersion,consent:true,requestedCapabilities:caps};
    const {id}=registry.submit(actor,input,key());
    const review=(action,more={})=>registry.review(manager,id,{action,reason:partnerReviewReasons[action],...more},key());
    review('begin_review');review('verify_identity');review('verify_license',{expiresOn:'2027-11-01'});
    review('verify_capabilities',{capabilities:caps,evidenceKinds:caps});review('verify');review('approve');
    const profile=registry.setAvailability(actor,id,{available:true,capacity,opens:'00:00',closes:'24:00'},key());
    return {actor,profile,review};
  }
  function sql(q,params=[]){const db=new DatabaseSync(join(path,'partners.sqlite'));try{return db.prepare(q).all(...params);}finally{db.close();}}
  const documents=lib('document-store').createDocumentStore(path,()=>now);
  return {path,store,registry,orders,policy,create,enroll,sql,documents,advance:minutes=>{now+=minutes*60000;}};
}


const reviewer={...manager,subject:'independent-doc-reviewer',permissions:['registry_read','document_review']};
const files={};
for(const [i,kind] of ['passport_scan','passport_size_photo','guided_camera_photo','replacement'].entries()){
  // Generated color swatches contain no face, passport or identifying features.
  const bytes=await sharp({create:{width:640,height:640,channels:3,background:{r:80+20*i,g:140,b:168}}}).jpeg().toBuffer();
  files[kind]={bytes,extension:'jpg',mimeType:'image/jpeg',sha256:createHash('sha256').update(bytes).digest('hex'),
    disposition:'verification_pending',evidence:{width:640,height:640,qualityFlags:['clarity_check'],scan:'local_rules_only'}};
}
function uploadSlot(f,actor,offerId,kind,revision=0,file=files[kind],command=key()){
  const token=kind==='guided_camera_photo'?f.documents.captureTicket(actor,offerId,key()).token:null;
  return f.documents.upload(actor,offerId,kind,revision,token,file,command);
}
function previewSlot(f,offerId,kind,revision,actor=reviewer){
  const token=f.documents.issueRead(actor,offerId,kind,revision,actor.role==='partner'?'own_submission':'document_review',key()).token;
  return f.documents.readPrivate(actor,token);
}
function approveSlot(f,offerId,kind,revision=1){
  previewSlot(f,offerId,kind,revision);
  return f.documents.review(reviewer,offerId,kind,revision,'verify','fixture_checks_completed',key());
}
export {root,lib,owner,manager,reviewer,fakeNow,key,deny,fixture,rankPartners,routingEligible,geographicStage,validateRoutingPolicy,
  partnerDistricts,partnerUpazilas,files,uploadSlot,previewSlot,approveSlot};
