import 'server-only';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createCanvas, GlobalFonts, loadImage, type CanvasRenderingContext2D} from '@napi-rs/canvas';
import sharp from 'sharp';
import {companies, isCompanyId, type CompanyId} from '@/lib/companies/catalog';

export type MedicalFitPosterItem = {jobId:string; passportNumber:string; candidateName:string; checkedAt:string; staffName:string|null; medicalCenter:string|null; examinationDate:string|null};
export type MedicalFitPosterInput = {batchId:string; company:CompanyId; createdAt:string; items:MedicalFitPosterItem[]};
export type MedicalFitPosterImage = {bytes:Buffer; mimeType:'image/png'; fileName:string; sha256:string; width:number; height:number};
export class MedicalPosterRenderError extends Error {
  constructor(public readonly code:string) { super(code); }
}

const WIDTH=1200, MAX_BYTES=4*1024*1024, FAMILY='ProbashLink Medical Noto Bengali';
const LOGOS:Record<CompanyId,string>={
  alislah:'public/images/master-dashboard/alislah-logo-20261018.jpg',
  thawabet:'public/images/thawabet-logo.png',
  srp:'public/images/srp-logo.png',
  mahmuda:'public/images/mahmuda-global-logo-20261021.png',
  ayman:'public/company-logos/ayman.png',
};
const UUID=/^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const FORBIDDEN=/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u;
function fail(code:string):never {throw new MedicalPosterRenderError(code);}
const record=(value:unknown):value is Record<string,unknown>=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const exactKeys=(value:Record<string,unknown>,keys:string[])=>Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
function iso(value:unknown):value is string {
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(value)||!Number.isFinite(Date.parse(value)))return false;
  const [year,month,day]=value.slice(0,10).split('-').map(Number),calendar=new Date(Date.UTC(year,month-1,day));
  return calendar.getUTCFullYear()===year&&calendar.getUTCMonth()===month-1&&calendar.getUTCDate()===day&&Number(value.slice(11,13))<24;
}
function calendarDate(value:unknown):value is string {
  return typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&iso(`${value}T00:00:00Z`);
}
const nullableText=(value:unknown,max:number)=>value===null||(typeof value==='string'&&value.length>0&&value.length<=max&&value===value.trim()&&!FORBIDDEN.test(value));

/** Accept only the explicitly requested, already-authorized immutable batch DTO.
 * No URL, clinical measurements or untrusted markup is accepted or rendered. */
export function validateMedicalFitPosterInput(value:unknown):MedicalFitPosterInput {
  if(!record(value)||!exactKeys(value,['batchId','company','createdAt','items'])||
    typeof value.batchId!=='string'||!UUID.test(value.batchId)||!isCompanyId(value.company)||!iso(value.createdAt)||
    !Array.isArray(value.items)||value.items.length<1||value.items.length>8) fail('MEDICAL_POSTER_INVALID_INPUT');
  const jobs=new Set<string>(),passports=new Set<string>();
  for(const item of value.items){
    if(!record(item)||!exactKeys(item,['jobId','passportNumber','candidateName','checkedAt','staffName','medicalCenter','examinationDate'])||
      typeof item.jobId!=='string'||!UUID.test(item.jobId)||typeof item.passportNumber!=='string'||
      !/^[A-Z0-9]{5,20}$/.test(item.passportNumber)||typeof item.candidateName!=='string'||
      item.candidateName.length<1||item.candidateName.length>200||item.candidateName!==item.candidateName.trim()||
      FORBIDDEN.test(item.candidateName)||!iso(item.checkedAt)||!nullableText(item.staffName,200)||!nullableText(item.medicalCenter,300)||
      !(item.examinationDate===null||calendarDate(item.examinationDate))||jobs.has(item.jobId)||passports.has(item.passportNumber)) fail('MEDICAL_POSTER_INVALID_INPUT');
    jobs.add(item.jobId);passports.add(item.passportNumber);
  }
  return value as MedicalFitPosterInput;
}

let fontReady:Promise<void>|undefined;
const logoReady=new Map<CompanyId,Promise<Buffer>>();
function fontAsset(){
  if(!fontReady)fontReady=readFile(join(process.cwd(),'src/lib/central-services/fonts/NotoSansBengali.ttf'))
    .then(bytes=>{if(!GlobalFonts.register(bytes,FAMILY))fail('MEDICAL_POSTER_FONT_UNAVAILABLE');})
    .catch(error=>{fontReady=undefined;throw error instanceof MedicalPosterRenderError?error:new MedicalPosterRenderError('MEDICAL_POSTER_FONT_UNAVAILABLE');});
  return fontReady;
}
function logoAsset(company:CompanyId){
  if(!logoReady.has(company))logoReady.set(company,readFile(join(process.cwd(),LOGOS[company]))
    .then(bytes=>sharp(bytes,{limitInputPixels:25_000_000}).rotate().resize(180,180,{fit:'contain',background:'#ffffff'}).png().toBuffer())
    .catch(()=>{logoReady.delete(company);return fail('MEDICAL_POSTER_LOGO_UNAVAILABLE');}));
  return logoReady.get(company)!;
}
function font(ctx:CanvasRenderingContext2D,size:number,bold=false){ctx.font=`${bold?'bold':'normal'} ${size}px "${FAMILY}"`;}
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,color:string,bold=false){
  font(ctx,size,bold);ctx.fillStyle=color;ctx.fillText(value,x,y);
}
function box(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string){
  ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
}
function line(ctx:CanvasRenderingContext2D,x1:number,y1:number,x2:number,y2:number,color:string,width=1){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
}
const graphemes=new Intl.Segmenter('bn',{granularity:'grapheme'});
function wrap(ctx:CanvasRenderingContext2D,value:string,width:number,size:number,bold=false){
  font(ctx,size,bold);const lines:string[]=[];let current='';
  for(const word of value.split(/ +/u)){
    const candidate=current?`${current} ${word}`:word;
    if(ctx.measureText(candidate).width<=width){current=candidate;continue;}
    if(current){lines.push(current);current='';}
    if(ctx.measureText(word).width<=width){current=word;continue;}
    for(const {segment} of graphemes.segment(word)){
      if(ctx.measureText(current+segment).width>width&&current){lines.push(current);current='';}
      if(ctx.measureText(segment).width>width)fail('MEDICAL_POSTER_TEXT_TOO_LONG');
      current+=segment;
    }
  }
  if(current)lines.push(current);
  if(lines.length>10)fail('MEDICAL_POSTER_TEXT_TOO_LONG');
  return lines;
}
function dhakaDate(value:string){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value));
  const get=(type:string)=>parts.find(part=>part.type===type)?.value??'';
  return `${get('day')} ${get('month')} ${get('year')}  •  ${get('hour')}:${get('minute')} (Dhaka)`;
}
function checkMark(ctx:CanvasRenderingContext2D,x:number,y:number,size:number,color:string){
  ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=5;ctx.strokeStyle=color;
  ctx.beginPath();ctx.moveTo(x,y+size*.5);ctx.lineTo(x+size*.34,y+size*.82);ctx.lineTo(x+size,y);ctx.stroke();
}
function centered(ctx:CanvasRenderingContext2D,value:string,y:number,size:number,color:string,bold=false){
  font(ctx,size,bold);text(ctx,value,(WIDTH-ctx.measureText(value).width)/2,y,size,color,bold);
}
function examinationLabel(value:string|null){
  if(value===null)return 'পাওয়া যায়নি';
  const [year,month,day]=value.split('-');
  return `${day} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(month)-1]} ${year}`;
}

/** Deterministic local rendering. No external image/font requests and no report
 * values in public caches/logs. Repeated bytes are stable for a deployed version. */
export async function renderMedicalFitPoster(input:MedicalFitPosterInput):Promise<MedicalFitPosterImage>{
  const value=validateMedicalFitPosterInput(input);
  const [,logoBytes]=await Promise.all([fontAsset(),logoAsset(value.company)]);
  const measure=createCanvas(WIDTH,1).getContext('2d');
  const rows=value.items.map(item=>{
    const nameSize=wrap(measure,item.candidateName,810,28,true).length>4?24:28;
    const staffSize=wrap(measure,item.staffName??'স্টাফ যুক্ত নেই',650,24,true).length>4?22:24;
    const centerSize=wrap(measure,item.medicalCenter??'পাওয়া যায়নি',700,23,true).length>5?21:23;
    const names=wrap(measure,item.candidateName,810,nameSize,true),staff=wrap(measure,item.staffName??'স্টাফ যুক্ত নেই',650,staffSize,true),center=wrap(measure,item.medicalCenter??'পাওয়া যায়নি',700,centerSize,true);
    const top=44+names.length*(nameSize+8),first=Math.max(88,51+staff.length*(staffSize+8)),second=Math.max(88,51+center.length*(centerSize+8));
    return {item,names,staff,center,nameSize,staffSize,centerSize,top,first,second,height:top+first+second+54};
  });
  const height=488+rows.reduce((sum,row)=>sum+row.height+18,0)+132;
  if(height>8000)fail('MEDICAL_POSTER_DIMENSIONS_EXCEEDED');
  const canvas=createCanvas(WIDTH,height),ctx=canvas.getContext('2d');
  ctx.textBaseline='alphabetic';ctx.fillStyle='#fbf9f0';ctx.fillRect(0,0,WIDTH,height);
  const brand=companies[value.company],accent=brand.color;
  const green=ctx.createLinearGradient(0,0,WIDTH,230);green.addColorStop(0,'#082f28');green.addColorStop(.5,'#11543c');green.addColorStop(1,'#06372b');
  ctx.fillStyle=green;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(WIDTH,0);ctx.lineTo(WIDTH,135);ctx.bezierCurveTo(910,218,290,218,0,135);ctx.closePath();ctx.fill();
  const gold=ctx.createLinearGradient(0,0,WIDTH,0);gold.addColorStop(0,'#a87322');gold.addColorStop(.35,'#efcf77');gold.addColorStop(.65,'#bd8e36');gold.addColorStop(1,'#e5bf5b');
  ctx.strokeStyle=gold;ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(0,139);ctx.bezierCurveTo(290,222,910,222,WIDTH,139);ctx.stroke();
  ctx.strokeStyle='#d7eadb';ctx.lineWidth=1;ctx.globalAlpha=.09;
  for(const r of [210,260,310]){ctx.beginPath();ctx.arc(0,-68,r,0,Math.PI);ctx.stroke();ctx.beginPath();ctx.arc(WIDTH,-68,r,0,Math.PI);ctx.stroke();}ctx.globalAlpha=1;
  ctx.fillStyle='#f9f6e9';ctx.beginPath();ctx.arc(600,113,84,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#dfba63';ctx.lineWidth=2;ctx.stroke();
  const logo=await loadImage(logoBytes);ctx.save();ctx.beginPath();ctx.arc(600,113,77,0,Math.PI*2);ctx.clip();ctx.drawImage(logo,523,36,154,154);ctx.restore();
  centered(ctx,brand.name,263,31,accent,true);
  centered(ctx,`${brand.license?`${brand.license}  •  `:''}STAFF GROUP UPDATE`,295,17,'#79826c',true);
  centered(ctx,'মেডিকেল FIT আপডেট',352,44,'#123f31',true);
  line(ctx,445,372,755,372,'#c59b4a',2);
  centered(ctx,'Wafid-এ যাচাই শেষে সংরক্ষিত ফল',401,19,'#6a7c6e');
  box(ctx,52,427,738,43,13,'#eceee3');
  text(ctx,'পোস্টার তৈরি',70,455,18,'#51614d',true);text(ctx,dhakaDate(value.createdAt),232,455,19,'#51614d');
  box(ctx,808,427,340,43,13,'#174f3a');
  text(ctx,`${String(value.items.length).padStart(2,'0')} জন মেডিকেল FIT`,863,456,21,'#f7f2d8',true);
  let y=488;
  rows.forEach(({item,names,staff,center,nameSize,staffSize,centerSize,top,first,second,height:rowHeight},index)=>{
    ctx.save();ctx.shadowColor='#79673314';ctx.shadowBlur=13;ctx.shadowOffsetY=5;box(ctx,52,y,1096,rowHeight,20,'#ffffff');ctx.restore();
    ctx.strokeStyle='#e5dfc8';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(52,y,1096,rowHeight,20);ctx.stroke();
    box(ctx,75,y+20,43,43,13,'#e9f0e4');text(ctx,String(index+1).padStart(2,'0'),83,y+50,21,'#2d6047',true);
    names.forEach((name,lineIndex)=>text(ctx,name,139,y+49+lineIndex*(nameSize+8),nameSize,'#153b32',true));
    box(ctx,1001,y+20,120,44,14,'#e0eed3');checkMark(ctx,1015,y+34,17,'#377047');text(ctx,'FIT',1046,y+51,25,'#265537',true);
    const gridY=y+top;
    box(ctx,76,gridY,1028,first+second,14,'#f3f6ef');
    line(ctx,406,gridY+14,406,gridY+first-14,'#dce5d5');
    line(ctx,92,gridY+first,1088,gridY+first,'#dce5d5');
    text(ctx,'PASSPORT NO.',96,gridY+25,15,'#6d7e6c',true);font(ctx,27,true);
    const passportSize=Math.min(27,Math.floor(27*286/ctx.measureText(item.passportNumber).width));
    text(ctx,item.passportNumber,96,gridY+60,passportSize,'#1d4436',true);
    text(ctx,'STAFF NAME',429,gridY+25,15,'#6d7e6c',true);staff.forEach((name,n)=>text(ctx,name,429,gridY+59+n*(staffSize+8),staffSize,'#2a4a3b',true));
    const centerY=gridY+first;
    line(ctx,824,centerY+14,824,centerY+second-14,'#dce5d5');
    text(ctx,'MEDICAL CENTER',96,centerY+25,15,'#6d7e6c',true);center.forEach((name,n)=>text(ctx,name,96,centerY+59+n*(centerSize+8),centerSize,'#2a4a3b',true));
    text(ctx,'EXAMINATION DATE',847,centerY+25,15,'#6d7e6c',true);text(ctx,examinationLabel(item.examinationDate),847,centerY+59,23,'#2a4a3b',true);
    text(ctx,`যাচাই: ${dhakaDate(item.checkedAt)}`,78,gridY+first+second+34,17,'#7a8778');
    y+=rowHeight+18;
  });
  ctx.fillStyle='#103f30';ctx.beginPath();ctx.moveTo(0,y+24);ctx.bezierCurveTo(320,y+63,880,y+63,WIDTH,y+24);ctx.lineTo(WIDTH,height);ctx.lineTo(0,height);ctx.closePath();ctx.fill();
  ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,y+22);ctx.bezierCurveTo(320,y+61,880,y+61,WIDTH,y+22);ctx.stroke();
  centered(ctx,'শুধু সংশ্লিষ্ট কোম্পানির Staff Group-এর জন্য',y+87,21,'#f6f1d8');
  centered(ctx,'PROBASHLINK  •  MEDICAL UPDATE',y+115,14,'#b1c9b9',true);
  const bytes=await sharp(await canvas.encode('png')).png({compressionLevel:9,adaptiveFiltering:false,palette:false}).toBuffer();
  if(bytes.length>MAX_BYTES)fail('MEDICAL_POSTER_TOO_LARGE');
  return {bytes,mimeType:'image/png',fileName:`medical-fit-${value.company}-${value.batchId}.png`,sha256:createHash('sha256').update(bytes).digest('hex'),width:WIDTH,height};
}
