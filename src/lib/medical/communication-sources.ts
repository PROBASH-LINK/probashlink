import 'server-only';
import {closeSync,lstatSync,openSync} from 'node:fs';
import {join} from 'node:path';
import {communicationCheck,noticeContracts,type NoticeKind} from './communication-policy';
type Param=string|number|null;
export type Row=Record<string,string|number|null>;
export interface LocalDb{exec(q:string):void;close():void;prepare(q:string):{get(...p:Param[]):Row|undefined;all(...p:Param[]):Row[];run(...p:Param[]):unknown}}
export function localCommunicationFile(dir:string,name:'orders.sqlite'|'partners.sqlite'|'communication.sqlite',create=false){
  const uid=process.getuid?.(),parent=lstatSync(dir);
  communicationCheck(uid!==undefined&&parent.isDirectory()&&parent.uid===uid&&(parent.mode&0o077)===0,'preview_unavailable',503);
  const file=join(dir,name);
  if(create){try{closeSync(openSync(file,'ax',0o600));}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}}
  let stat;try{stat=lstatSync(file);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return null;throw e;}
  communicationCheck(stat.isFile()&&stat.nlink===1&&stat.uid===uid&&(stat.mode&0o022)===0,'preview_unavailable',503);
  return file;
}
export function localCommunicationDb(file:string,readOnly:boolean):LocalDb{
  const {DatabaseSync}=process.getBuiltinModule('node:sqlite') as {DatabaseSync:new(path:string,options:{readOnly:boolean})=>LocalDb};
  const db=new DatabaseSync(file,{readOnly});
  try{db.exec('PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON');return db;}catch(e){db.close();throw e;}
}
const has=(db:LocalDb,table:string)=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table));
export function customerOwnsCommunicationOrder(directory:string,org:string,subject:string,orderId:string){
  const path=localCommunicationFile(directory,'orders.sqlite');if(!path)return false;
  const db=localCommunicationDb(path,true);
  try{return has(db,'orders')&&Boolean(db.prepare('SELECT 1 FROM orders WHERE org=? AND owner=? AND id=?').get(org,subject,orderId));}
  finally{db.close();}
}
export interface SourceNotice {source:string;orderId:string;kind:NoticeKind;recipient:string|null;alert:string|null}
export function communicationSourceNotices(directory:string,org:string):SourceNotice[]{
  const path=localCommunicationFile(directory,'orders.sqlite');if(!path)return [];
  const db=localCommunicationDb(path,true),output:SourceNotice[]=[];
  try{
    if(!has(db,'orders'))return [];
    // Both audit and order owners must agree. Select only references and allowlisted event kinds.
    if(has(db,'notices')&&has(db,'audit')){
      const rows=db.prepare(`SELECT n.source_event AS source,json_extract(n.data,'$.kind') AS kind,o.id,o.owner FROM notices n
        JOIN audit a ON a.id=n.source_event JOIN orders o ON o.id=a.order_id AND o.org=a.org AND o.owner=a.owner
        WHERE o.org=? AND json_extract(n.data,'$.orderId')=o.id AND json_extract(n.data,'$.channel')='official_meta_whatsapp'
          AND json_extract(n.data,'$.status')='local_only'`).all(org);
      for(const r of rows){
        const kind=String(r.kind);if(!Object.hasOwn(noticeContracts,kind))continue;
        output.push({source:'order:'+r.source,orderId:String(r.id),kind:kind as NoticeKind,recipient:String(r.owner),alert:null});
        if(kind==='payment_verified'&&has(db,'verified_receipts')&&db.prepare('SELECT 1 FROM verified_receipts WHERE order_id=?').get(r.id))
          output.push({source:'receipt:'+r.source,orderId:String(r.id),kind:'money_receipt_available',recipient:String(r.owner),alert:null});
      }
    }
    const partners=localCommunicationFile(directory,'partners.sqlite');
    if(partners){
      const tasks=localCommunicationDb(partners,true);
      try{
        if(has(tasks,'ma_jobs')&&has(tasks,'ma_outbox')){
          const notices=tasks.prepare(`SELECT b.key AS source,b.kind,b.order_id AS id,json_extract(j.data,'$.customer') AS owner,json_extract(j.data,'$.gap') AS gap
            FROM ma_outbox b JOIN ma_jobs j ON j.order_id=b.order_id WHERE json_extract(j.data,'$.organization')=?
              AND json_extract(b.data,'$.channel')='official_meta_whatsapp' AND json_extract(b.data,'$.status')='local_only'`).all(org);
          const aliases:Record<string,NoticeKind>={customer_assignment_update:'document_progress',customer_document_update:'document_progress',
            manager_exception:'manager_escalation',task_overdue:'manager_escalation',assignment_expired:'manager_escalation',
            assignment_declined:'manager_escalation',confirmation_reminder:'new_assignment_offer',payable_status:'partner_payable_eligibility'};
          for(const r of notices){
            if(!db.prepare('SELECT 1 FROM orders WHERE org=? AND owner=? AND id=?').get(org,r.owner,r.id))continue;
            const original=String(r.kind),kind=aliases[original]??original;
            if(!Object.hasOwn(noticeContracts,kind))continue;
            const recipient=noticeContracts[kind as NoticeKind]==='customer'?String(r.owner):null;
            let alert:string|null=null;
            if(original==='manager_exception')alert=r.gap==='coverage_gap'||r.gap==='capacity_gap'?'insufficient_coverage':'unassigned_order';
            if(original==='task_overdue')alert='overdue_documents';
            if(original==='assignment_declined'||original==='assignment_expired')alert='confirmation_failure';
            if(original==='manager_escalation')alert=String(r.source).includes('adjustment-')?'payment_exception':
              String(r.source).includes('repeated-')?'verification_failure':'manager_escalation';
            output.push({source:'assignment:'+r.source,orderId:String(r.id),kind:kind as NoticeKind,recipient,alert});
          }
        }
      }finally{tasks.close();}
    }
    return output;
  }finally{db.close();}
}
export function scopedSupportCases(directory:string,org:string){
  const file=localCommunicationFile(directory,'orders.sqlite');if(!file)return [];
  const db=localCommunicationDb(file,true);
  try{
    if(!has(db,'support')||!has(db,'orders'))return [];
    return db.prepare(`SELECT s.id,s.owner,s.order_id AS order_ref,json_extract(s.data,'$.category') AS category FROM support s
      WHERE s.org=? AND json_extract(s.data,'$.category') IN ('delay','payment','partner') AND (s.order_id IS NULL OR EXISTS(
        SELECT 1 FROM orders o WHERE o.id=s.order_id AND o.org=s.org AND o.owner=s.owner))`).all(org);
  }finally{db.close();}
}
