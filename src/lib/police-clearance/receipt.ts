import 'server-only';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {GlobalFonts,PDFDocument,loadImage} from '@napi-rs/canvas';
import type {SupabaseClient} from '@supabase/supabase-js';
import {AccessError} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {POLICE_FEE_MINOR,POLICE_PROOF_BUCKET} from './model';
import {policeRpc,policeWritesAllowed} from './server';
type ReceiptSnapshot={jobId:string;name:string;passportNo:string;amountMinor:number;currency:'BDT';reference:string;paidAt:string;receiptNumber:string};
type ReceiptContext={jobId:string;snapshot:ReceiptSnapshot;path:string;sha256:string|null;size:number|null};
let assets:Promise<Awaited<ReturnType<typeof loadImage>>>|undefined;
function loadAssets(){return assets??=Promise.all([
 readFile(join(process.cwd(),'public/mahmuda-site/assets/eff4a411c6e1.ttf')),
 readFile(join(process.cwd(),'public/mahmuda-site/assets/10371d0a26ad.ttf')),
 readFile(join(process.cwd(),'public/images/master-dashboard/alislah-logo-20261018.jpg')),
]).then(async([regular,bold,logo])=>{if(!GlobalFonts.register(regular,'Police Receipt Regular')||!GlobalFonts.register(bold,'Police Receipt Bold'))throw Error('POLICE_RECEIPT_ASSETS');return loadImage(logo);}).catch(e=>{assets=undefined;throw e;});}
function context(value:unknown):ReceiptContext{
 const d=value as ReceiptContext,s=d?.snapshot;
 if(!d||!isUuid(d.jobId)||d.path!==`alislah/${d.jobId}/receipt.pdf`||!s||s.jobId!==d.jobId||s.amountMinor!==POLICE_FEE_MINOR||s.currency!=='BDT'||!/^PC-[0-9]+$/.test(s.receiptNumber)||typeof s.name!=='string'||!s.name||s.name.length>200||typeof s.passportNo!=='string'||!/^[A-Z0-9-]{4,24}$/.test(s.passportNo)||typeof s.reference!=='string'||!s.reference||s.reference.length>120||!Number.isFinite(Date.parse(s.paidAt))||!(d.sha256===null||/^[a-f0-9]{64}$/.test(d.sha256)))throw new AccessError(503,'INVALID_POLICE_RECEIPT');return d;
}
/** Uses the same compact square, company assets and confirmed snapshot as entry receipts. */
async function generate(s:ReceiptSnapshot){
 const logo=await loadAssets(),pdf=new PDFDocument({title:'Police clearance payment receipt',creator:'ProbashLink',producer:'ProbashLink / Skia',encodingQuality:101});
 const ctx=pdf.beginPage(360,360),blue='#103f88',ink='#183745';
 const box=(x:number,y:number,w:number,h:number,fill:string)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,8);ctx.fill();};
 const put=(value:string,x:number,y:number,width:number,size=11,bold=false,color=ink)=>{
  for(let f=size;f>=6;f-=.25){ctx.font=`normal ${f}px "${bold?'Police Receipt Bold':'Police Receipt Regular'}"`;if(ctx.measureText(value).width<=width)break;}
  if(ctx.measureText(value).width>width)throw Error('POLICE_RECEIPT_TEXT_TOO_LONG');ctx.fillStyle=color;ctx.fillText(value,x,y);
 };
 ctx.fillStyle='white';ctx.fillRect(0,0,360,360);box(20,12,320,54,blue);
 // The installed PDF context supports drawImage; the native type omits it.
 (ctx as unknown as {drawImage:(image:Awaited<ReturnType<typeof loadImage>>,x:number,y:number,w:number,h:number)=>void}).drawImage(logo,30,22,34,34);
 put('AL ISLAH INTERNATIONAL',74,36,250,15,true,'white');put('RL-1628',74,53,250,10,false,'#d9efff');
 put('POLICE CLEARANCE PAYMENT RECEIPT',20,91,320,14,true,blue);
 box(20,106,200,40,'#f3f7fb');box(228,106,112,40,'#f3f7fb');
 put('RECEIPT NO.',30,120,180,8);put(s.receiptNumber,30,137,180,12,true);
 put('CONFIRMED',238,120,92,8);put(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',day:'2-digit',month:'short',year:'numeric'}).format(new Date(s.paidAt)),238,137,92,10,true);
 box(20,157,320,68,'#f3f7fb');put('PASSENGER',30,172,300,8);put(s.name.toUpperCase(),30,192,300,13,true);put(`PASSPORT: ${s.passportNo}`,30,214,300,11,true);
 box(20,236,320,54,'#eaf4ff');put('POLICE CLEARANCE FEE',30,252,300,10,true,blue);put('BDT 10,000.00',30,279,300,23,true,blue);
 put('TRANSACTION REFERENCE',20,309,320,8);put(s.reference,20,325,320,10,true);put('Payment confirmed by Master',20,348,320,10,false,'#546c79');
 pdf.endPage();return pdf.close();
}
/** First stored PDF wins. Context is read only from the confirmed server snapshot. */
export async function policeReceipt(service:SupabaseClient,value:unknown){
 const d=context(value),bucket=service.storage.from(POLICE_PROOF_BUCKET);
 const read=async()=>{const f=await bucket.download(d.path);if(f.error||!f.data)return null;if(f.data.size<100||f.data.size>4194304)throw new AccessError(503,'INVALID_POLICE_RECEIPT');return Buffer.from(await f.data.arrayBuffer());};
 let bytes=await read();
 if(!bytes){if(d.sha256)throw new AccessError(503,'POLICE_RECEIPT_MISSING');await policeWritesAllowed();const generated=await generate(d.snapshot);const upload=await bucket.upload(d.path,generated,{contentType:'application/pdf',upsert:false});if(upload.error&&String(upload.error.statusCode)!=='409'&&!/already exists|duplicate/i.test(upload.error.message))throw new AccessError(503,'POLICE_RECEIPT_STORAGE');bytes=await read();}
 if(!bytes||bytes.subarray(0,5).toString()!=='%PDF-')throw new AccessError(503,'INVALID_POLICE_RECEIPT');
 const sha=createHash('sha256').update(bytes).digest('hex');if(d.sha256&&sha!==d.sha256)throw new AccessError(409,'POLICE_RECEIPT_CHANGED');
 if(d.sha256===null){await policeWritesAllowed();if(await policeRpc(service,'app_police_clearance_receipt_finish',{p_job:d.jobId,p_sha256:sha,p_size:bytes.length})!==true)throw new AccessError(503,'POLICE_RECEIPT_STORAGE');}
 else if(d.size!==bytes.length)throw new AccessError(409,'POLICE_RECEIPT_CHANGED');
 return {bytes,sha256:sha,receiptNumber:d.snapshot.receiptNumber};
}
