import 'server-only';
import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import {OKALA_LIST_FONT_BASE64} from '@/lib/okala-visa/group-list-image-font';
import {createDailyCompanyReportPng,type DailyCompanyImageInput} from './daily-company-image';
let registered=false;
export async function renderDailyCompanyPng(input:DailyCompanyImageInput){
 return createDailyCompanyReportPng(input,{
  loadFont:async()=>{if(!registered){if(!GlobalFonts.register(Buffer.from(OKALA_LIST_FONT_BASE64,'base64'),'DailyReportImage'))throw Error('DAILY_FONT_FAILED');registered=true;}},
  createCanvas:()=>{const canvas=createCanvas(1,1);return new Proxy(canvas,{get(target,key){if(key==='toBlob')return async(callback:(blob:Blob|null)=>void)=>{try{const bytes=await target.encode('png');callback(new Blob([new Uint8Array(bytes)],{type:'image/png'}));}catch{callback(null);}};const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;},set(target,key,value){return Reflect.set(target,key,value,target);}}) as unknown as HTMLCanvasElement;},
 });
}
