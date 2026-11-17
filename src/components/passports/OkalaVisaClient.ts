import {medicalExpiry} from '@/lib/okala-visa/medical-validity';
import {okalaSavedTotalMinorUnits} from '@/lib/okala-visa/pricing';
export const OKALA_STATUSES=['ready','send','return','submit','visa issue','MP ready','MP Done','PP Collected','PP Delivery','Ticket Issued','Flight','Iqama Issued','Kafela Done','visa expired'] as const;
export type OkalaStatus=typeof OKALA_STATUSES[number];
export const VISA_MAX_BYTES=10*1024*1024;
export type OkalaDocument={id:string;name:string;kind:string;size:number;mime:string};
export type OkalaHistory={id:string;action:string;createdAt:string;memberId?:string|null;groupId?:string|null;label?:string;revision?:number};
export type PassportIdentity={source?:'registered';passportId:number;processingPassportId?:null;sourceOffice?:null}|{source:'processing-only';passportId:null;processingPassportId:string;sourceOffice:string};
export type OkalaMember=PassportIdentity&{id:string;groupId:string;name:string;passportNo:string;staff:string|null;status:OkalaStatus;revision:number;medicalDate:string|null;medicalExpiry:string|null;takamolTrade:string|null;dateOfBirth:string|null;passportExpiry:string|null;applicationNo:string|null;notes:string|null;documents:OkalaDocument[];issued:boolean;archived:boolean};
export type OkalaGroup={supplierId?:string|null;serial?:number;createdAt?:string;firstVisaIssueDate?:string|null;zeroVisaCount?:number;chargeableCount?:number;totalMinorUnits?:number|null;id:string;revision:number;identity:string;office:string;provider:string;profession:string;visaNumber:string;sponsor:string;capacity:number;usedSlots:number;members:OkalaMember[];documents:OkalaDocument[];history:OkalaHistory[];archived?:boolean;hasIssuedVisa?:boolean;extras?:Record<string,string>};
export type VisaRecord=OkalaMember&{zeroVisa?:boolean;issuanceId:string;documentId:string;issueDate:string;expiryDate:string;group:Pick<OkalaGroup,'id'|'identity'|'office'|'provider'|'profession'|'visaNumber'|'sponsor'>};
export const MANPOWER_STATUSES=['Not Ready','Ready','Processing','Done'] as const;
export type ManpowerStatus=typeof MANPOWER_STATUSES[number];
export const MANPOWER_IMMEDIATE_STATUSES=['Not Ready','Ready','Processing'] as const;
export type ManpowerImmediateStatus=typeof MANPOWER_IMMEDIATE_STATUSES[number];
export type ManpowerEcIdentity={recordId:number;passportId:number;processingPassportId?:never}|{recordId:string;passportId:null;processingPassportId:string};
export type ManpowerEcDocument=ManpowerEcIdentity&{id:string;kind:'ec';name:string;mime:'application/pdf';size:number;sha256:string};
export type ManpowerRow=PassportIdentity&{id:number|string;name:string;passportNo:string;staff:string|null;status:ManpowerStatus|'Pending';revision:number;visa:VisaRecord|null;ecDocument:ManpowerEcDocument|null};
export function manpowerStatusLabel(status:ManpowerRow['status']):ManpowerStatus{return status==='Pending'?'Not Ready':status;}
export type OkalaWorkspace={companyId:'alislah';country:string;canEdit:boolean;groups:OkalaGroup[];visas:VisaRecord[];history?:OkalaHistory[];archivedGroups?:OkalaGroup[];activeVisaIds?:string[];manpower?:ManpowerRow[]};
export type PassportChoice={passportId:number;name:string;passportNo:string;staff:string|null;dateOfBirth:string|null;takamolTrade:string|null;passportExpiry:string|null};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function validOkalaDate(v:unknown):v is string {if(typeof v!=='string'||(!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000')))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;}
export function dhakaDay(now:Date=new Date()){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);return ['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-');}
export function visaExpiry(issueDate:string){if(!validOkalaDate(issueDate))throw Error('INVALID_VISA_DATE');const d=new Date(issueDate+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+90);return d.toISOString().slice(0,10);}
export function visaDaysLeft(expiryDate:string,today=dhakaDay()){if(!validOkalaDate(expiryDate)||!validOkalaDate(today))return null;return Math.max(0,Math.ceil((Date.parse(expiryDate+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000));}
export function nextDhakaMidnightDelay(now=new Date()){const next=new Date(dhakaDay(now)+'T00:00:00+06:00').getTime()+86400000;return Math.max(1,next-now.getTime()+100);}
export function okalaDocumentUrl(id:string,country:string){if(!UUID.test(id))throw Error('INVALID_DOCUMENT');return `/api/okala-visa/documents/${id}?${new URLSearchParams({country})}`;}
export function manpowerDocumentUrl(id:string,country:string,source?:PassportIdentity['source']){if(!UUID.test(id))throw Error('INVALID_DOCUMENT');return `/api/${source==='processing-only'?'processing-manpower':'manpower'}/documents/${id}?${new URLSearchParams({country})}`;}
export function okalaPassengerKey(v:Pick<PassportIdentity,'passportId'|'processingPassportId'>){return v.processingPassportId?`processing:${v.processingPassportId}`:`registered:${v.passportId}`;}
function validPassportIdentity(v:Record<string,unknown>):boolean{
 if(v.source==='processing-only')return v.passportId===null&&typeof v.processingPassportId==='string'&&UUID.test(v.processingPassportId)&&typeof v.sourceOffice==='string'&&v.sourceOffice.trim().length>0&&v.sourceOffice.length<=200;
 return(v.source===undefined||v.source==='registered')&&Number.isSafeInteger(v.passportId)&&Number(v.passportId)>0&&(v.processingPassportId===undefined||v.processingPassportId===null)&&(v.sourceOffice===undefined||v.sourceOffice===null);
}
function documents(v:unknown):v is OkalaDocument[]{return Array.isArray(v)&&v.length<=200&&v.every(d=>object(d)&&typeof d.id==='string'&&UUID.test(d.id)&&typeof d.name==='string'&&typeof d.kind==='string'&&typeof d.mime==='string'&&Number.isSafeInteger(d.size)&&Number(d.size)>0&&Number(d.size)<=VISA_MAX_BYTES);}
function member(v:unknown,groupId?:string):v is OkalaMember{return object(v)&&typeof v.id==='string'&&UUID.test(v.id)&&typeof v.groupId==='string'&&UUID.test(v.groupId)&&(!groupId||v.groupId===groupId)&&validPassportIdentity(v)&&typeof v.name==='string'&&typeof v.passportNo==='string'&&(v.staff===null||typeof v.staff==='string')&&OKALA_STATUSES.includes(v.status as OkalaStatus)&&Number.isSafeInteger(v.revision)&&Number(v.revision)>0&&typeof v.issued==='boolean'&&typeof v.archived==='boolean'&&documents(v.documents)&&['medicalDate','medicalExpiry','dateOfBirth','passportExpiry'].every(k=>v[k]===null||validOkalaDate(v[k]))&&['takamolTrade','applicationNo','notes'].every(k=>v[k]===null||typeof v[k]==='string');}
function checkGroupAccounting(g:Record<string,unknown>){
 const fields=['serial','createdAt','firstVisaIssueDate','zeroVisaCount','chargeableCount','totalMinorUnits'];
 if(!fields.some(k=>Object.hasOwn(g,k)))return; // Published responses before the migration remain readable.
 if(!fields.every(k=>Object.hasOwn(g,k))||!Number.isSafeInteger(g.serial)||Number(g.serial)<1||typeof g.createdAt!=='string'||!Number.isFinite(Date.parse(g.createdAt))||(g.firstVisaIssueDate!==null&&!validOkalaDate(g.firstVisaIssueDate))||!Number.isInteger(g.zeroVisaCount)||Number(g.zeroVisaCount)<0||Number(g.zeroVisaCount)>Number(g.capacity)||g.chargeableCount!==Number(g.capacity)-Number(g.zeroVisaCount))throw Error('OKALA_INVALID_RESPONSE');
 let expected:number|null=null;
 try{expected=okalaSavedTotalMinorUnits(object(g.extras)?g.extras.perVisaPrice:null,Number(g.capacity),Number(g.zeroVisaCount));}catch{/* Legacy malformed optional prices remain unknown, never silently charged. */}
 if(g.totalMinorUnits!==expected)throw Error('OKALA_INVALID_RESPONSE');
}
function sameJsonValue(a:unknown,b:unknown):boolean{
 if(a===b)return true;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((value,index)=>sameJsonValue(value,b[index]));
 if(!object(a)||!object(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameJsonValue(a[key],b[key]));
}
function manpowerEcDocument(value:unknown,row:Record<string,unknown>):value is ManpowerEcDocument{
 return object(value)&&Object.keys(value).length===(row.source==='processing-only'?9:8)&&typeof value.id==='string'&&UUID.test(value.id)&&value.recordId===row.id&&value.passportId===row.passportId&&(row.source==='processing-only'?value.processingPassportId===row.processingPassportId:!Object.hasOwn(value,'processingPassportId'))&&value.kind==='ec'&&typeof value.name==='string'&&value.name.length>0&&value.name.length<=200&&!/[\/\\\r\n\0]/.test(value.name)&&value.mime==='application/pdf'&&Number.isSafeInteger(value.size)&&Number(value.size)>=8&&Number(value.size)<=VISA_MAX_BYTES&&typeof value.sha256==='string'&&/^[a-f0-9]{64}$/.test(value.sha256);
}
function checkManpower(v:Record<string,unknown>,visas:VisaRecord[]){
 const hasActive=Object.hasOwn(v,'activeVisaIds'),hasManpower=Object.hasOwn(v,'manpower');
 if(!hasActive&&!hasManpower)return; // Older published workspaces retain the generic Manpower section.
 if(!hasActive||!hasManpower||!Array.isArray(v.activeVisaIds)||!Array.isArray(v.manpower))throw Error('OKALA_INVALID_RESPONSE');
 const issuances=new Map(visas.map(visa=>[visa.issuanceId,visa])),active=new Set<string>();
 for(const id of v.activeVisaIds){if(typeof id!=='string'||!issuances.has(id)||active.has(id))throw Error('OKALA_INVALID_RESPONSE');active.add(id);}
 const ids=new Set<string>(),passports=new Set<string>(),ecIds=new Set<string>();
 for(const row of v.manpower){
  if(!object(row)||!validPassportIdentity(row)||(row.source==='processing-only'?typeof row.id!=='string'||!UUID.test(row.id):!Number.isSafeInteger(row.id)||Number(row.id)<1)||ids.has(String(row.id))||typeof row.name!=='string'||typeof row.passportNo!=='string'||(row.staff!==null&&typeof row.staff!=='string')||(row.status!=='Pending'&&!MANPOWER_STATUSES.includes(row.status as ManpowerStatus))||!Number.isSafeInteger(row.revision)||Number(row.revision)<1||(row.ecDocument!==null&&!manpowerEcDocument(row.ecDocument,row))||!Object.hasOwn(row,'visa'))throw Error('OKALA_INVALID_RESPONSE');
  const identity=okalaPassengerKey(row as PassportIdentity);
  if(passports.has(identity))throw Error('OKALA_INVALID_RESPONSE');
  ids.add(String(row.id));passports.add(identity);
  if(row.ecDocument!==null){const document=row.ecDocument as ManpowerEcDocument;if(ecIds.has(document.id))throw Error('OKALA_INVALID_RESPONSE');ecIds.add(document.id);}
  if(row.source==='processing-only'&&row.visa===null)throw Error('OKALA_INVALID_RESPONSE');
  if(row.visa!==null){
   if(!object(row.visa)||typeof row.visa.issuanceId!=='string')throw Error('OKALA_INVALID_RESPONSE');
   const visa=issuances.get(row.visa.issuanceId);
   if(!visa||okalaPassengerKey(visa)!==identity||visa.passportNo!==row.passportNo||active.has(visa.issuanceId)||!sameJsonValue(row.visa,visa))throw Error('OKALA_INVALID_RESPONSE');
  }
 }
}
/** Active presentation only; the complete issuance list remains available to history and PNG export. */
export function activeVisaRecords(workspace:OkalaWorkspace){
 if(workspace.activeVisaIds===undefined)return workspace.visas;
 const active=new Set(workspace.activeVisaIds);return workspace.visas.filter(visa=>active.has(visa.issuanceId));
}
export function checkedOkalaWorkspace(v:unknown,country:string):OkalaWorkspace{
 if(!object(v)||v.companyId!=='alislah'||v.country!==country||typeof v.canEdit!=='boolean'||!Array.isArray(v.groups)||!Array.isArray(v.visas)||v.groups.length>500||v.visas.length>2000)throw Error('OKALA_INVALID_RESPONSE');
 if(v.archivedGroups!==undefined&&(!Array.isArray(v.archivedGroups)||v.archivedGroups.length>500))throw Error('OKALA_INVALID_RESPONSE');
 const ids=new Set<string>(),passports=new Set<string>(),passportNumbers=new Set<string>();
 for(const g of [...v.groups,...(v.archivedGroups as unknown[]??[])]){if(!object(g)||(g.supplierId!==undefined&&g.supplierId!==null&&(typeof g.supplierId!=='string'||!UUID.test(g.supplierId)))||typeof g.id!=='string'||!UUID.test(g.id)||ids.has(g.id)||!Number.isSafeInteger(g.revision)||Number(g.revision)<1||!['identity','office','provider','profession','visaNumber','sponsor'].every(k=>typeof g[k]==='string')||!Number.isInteger(g.capacity)||Number(g.capacity)<1||Number(g.capacity)>24||!Number.isInteger(g.usedSlots)||Number(g.usedSlots)<0||Number(g.usedSlots)>Number(g.capacity)||!Array.isArray(g.members)||g.members.length>500||!documents(g.documents)||!Array.isArray(g.history)||(g.hasIssuedVisa!==undefined&&typeof g.hasIssuedVisa!=='boolean'))throw Error('OKALA_INVALID_RESPONSE');checkGroupAccounting(g);ids.add(g.id);for(const m of g.members){if(!member(m,g.id))throw Error('OKALA_INVALID_RESPONSE');if(!g.archived&&!m.archived){const key=okalaPassengerKey(m),passportNo=m.passportNo.trim().toUpperCase();if(passports.has(key)||passportNumbers.has(passportNo))throw Error('OKALA_INVALID_RESPONSE');passports.add(key);passportNumbers.add(passportNo);}}}
 const visaIds=new Set<string>();for(const value of v.visas){const row=value as VisaRecord;if(!member(row)||!row.issued||row.archived||!object(row)||(row.zeroVisa!==undefined&&typeof row.zeroVisa!=='boolean')||typeof row.issuanceId!=='string'||!UUID.test(row.issuanceId)||visaIds.has(row.issuanceId)||typeof row.documentId!=='string'||!UUID.test(row.documentId)||!validOkalaDate(row.issueDate)||row.expiryDate!==visaExpiry(row.issueDate)||!object(row.group)||row.group.id!==row.groupId||!(['identity','office','provider','profession','visaNumber','sponsor'] as const).every(k=>typeof row.group[k]==='string'))throw Error('OKALA_INVALID_RESPONSE');visaIds.add(row.issuanceId);}
 checkManpower(v,v.visas as VisaRecord[]);
 const workspace=v as unknown as OkalaWorkspace;
 const withValidity=<T extends OkalaMember>(row:T):T=>({...row,medicalExpiry:medicalExpiry(row.medicalDate)});
 const groups=(rows:OkalaGroup[])=>rows.map(group=>({...group,members:group.members.map(withValidity)}));
 return {...workspace,groups:groups(workspace.groups),...(workspace.archivedGroups?{archivedGroups:groups(workspace.archivedGroups)}:{}),visas:workspace.visas.map(withValidity),...(workspace.manpower?{manpower:workspace.manpower.map(row=>({...row,visa:row.visa?withValidity(row.visa):null}))}:{})};
}
export function checkedPassportChoice(v:unknown,passportNo:string):PassportChoice {if(!object(v)||!Number.isSafeInteger(v.passportId)||Number(v.passportId)<1||typeof v.name!=='string'||v.passportNo!==passportNo.trim().toUpperCase()||(v.staff!==null&&typeof v.staff!=='string'))throw Error('PASSPORT_INVALID_RESPONSE');return v as PassportChoice;}
export type OkalaUploadBody={country:string;requestId:string;groupId:string;memberId:string|null;kind:string;name:string;mime:string;size:number;sha256:string;issueDate:string|null};
export type OkalaUploadTarget=OkalaUploadBody&{documentId:string;issuanceId:string|null;expiresAt:string;uploadUrl:string|null;alreadyUploaded:boolean};
export function checkedOkalaUpload(v:unknown,body:OkalaUploadBody,storageOrigin:string):OkalaUploadTarget{
 if(!object(v)||typeof v.documentId!=='string'||!UUID.test(v.documentId)||typeof v.expiresAt!=='string'||Date.parse(v.expiresAt)<=Date.now()||!Number.isFinite(Date.parse(v.expiresAt))||typeof v.alreadyUploaded!=='boolean'||Object.keys(body).some(k=>v[k]!==body[k as keyof OkalaUploadBody]))throw Error('UPLOAD_TARGET_INVALID');
 if(body.kind==='visa'?(typeof v.issuanceId!=='string'||!UUID.test(v.issuanceId)):v.issuanceId!==null)throw Error('UPLOAD_TARGET_INVALID');
 if(v.alreadyUploaded){if(v.uploadUrl!==null)throw Error('UPLOAD_TARGET_INVALID');return v as OkalaUploadTarget;}
 if(typeof v.uploadUrl!=='string'||!storageOrigin)throw Error('UPLOAD_TARGET_INVALID');
 const origin=new URL(storageOrigin),url=new URL(v.uploadUrl);
 if(origin.protocol!=='https:'||origin.origin!==storageOrigin||url.origin!==origin.origin||url.username||url.password||url.hash||url.pathname!==`/storage/v1/object/upload/sign/okala-visa-documents/alislah/${body.kind==='visa'?v.issuanceId:body.groupId}/${v.documentId}`||url.searchParams.size!==1||!url.searchParams.get('token')||url.searchParams.get('token')!.length>8192)throw Error('UPLOAD_TARGET_INVALID');
 return v as OkalaUploadTarget;
}
export type ManpowerUploadBody=ManpowerEcIdentity&{country:string;requestId:string;revision:number;name:string;mime:'application/pdf';size:number;sha256:string};
export type ManpowerUploadTarget=ManpowerUploadBody&{documentId:string;uploadUrl:string|null;alreadyUploaded:boolean;expiresAt:string};
export function checkedManpowerUpload(v:unknown,body:ManpowerUploadBody,storageOrigin:string):ManpowerUploadTarget{
 const external=typeof body.processingPassportId==='string';
 if(external?body.passportId!==null||!UUID.test(body.processingPassportId!)||typeof body.recordId!=='string'||!UUID.test(body.recordId):!Number.isSafeInteger(body.passportId)||Number(body.passportId)<1||!Number.isSafeInteger(body.recordId)||Number(body.recordId)<1)throw Error('UPLOAD_TARGET_INVALID');
 if(!object(v)||typeof v.documentId!=='string'||!UUID.test(v.documentId)||typeof v.expiresAt!=='string'||!Number.isFinite(Date.parse(v.expiresAt))||Date.parse(v.expiresAt)<=Date.now()||typeof v.alreadyUploaded!=='boolean'||Object.keys(body).some(key=>v[key]!==body[key as keyof ManpowerUploadBody]))throw Error('UPLOAD_TARGET_INVALID');
 if(v.alreadyUploaded){if(v.uploadUrl!==null)throw Error('UPLOAD_TARGET_INVALID');return v as ManpowerUploadTarget;}
 if(typeof v.uploadUrl!=='string'||!storageOrigin)throw Error('UPLOAD_TARGET_INVALID');
 const origin=new URL(storageOrigin),url=new URL(v.uploadUrl);
 if(origin.protocol!=='https:'||origin.origin!==storageOrigin||url.origin!==origin.origin||url.username||url.password||url.hash||url.pathname!==`/storage/v1/object/upload/sign/manpower-ec-documents/alislah/${external?'processing/':''}${body.recordId}/${v.documentId}`||url.searchParams.size!==1||!url.searchParams.get('token')||url.searchParams.get('token')!.length>8192)throw Error('UPLOAD_TARGET_INVALID');
 return v as ManpowerUploadTarget;
}
