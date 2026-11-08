import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {GROUP_IMAGE_MAX_BYTES, type GroupImage} from './group-image-policy';

export const GROUP_IMAGE_BUCKET='staff-group-images';
export class GroupImageError extends Error {
 constructor(public readonly status:number,public readonly code:string){super(code);}
}
export type ImageUpload={bytes:Uint8Array;mime:string;fileName:string;body:string;requestId:string};
type RpcResult=Record<string,unknown>;
export type GroupImagePorts={
 rpc:(action:string,data:Record<string,unknown>)=>Promise<RpcResult>;
 upload:(path:string,bytes:Uint8Array,mime:string)=>Promise<boolean>;
 download:(path:string)=>Promise<Uint8Array>;
};
export const groupImageHash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
export function groupImageMime(bytes:Uint8Array):string|null {
 if(bytes.length>=24&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)&&String.fromCharCode(...bytes.slice(12,16))==='IHDR')return 'image/png';
 if(bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(bytes.length>=20&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP'&&['VP8 ','VP8L','VP8X'].includes(String.fromCharCode(...bytes.slice(12,16))))return 'image/webp';
 return null;
}
export function validateGroupImage(upload:ImageUpload){
 if(upload.bytes.length<1||upload.bytes.length>GROUP_IMAGE_MAX_BYTES)throw new GroupImageError(413,'IMAGE_TOO_LARGE');
 if(!['image/jpeg','image/png','image/webp'].includes(upload.mime)||groupImageMime(upload.bytes)!==upload.mime)throw new GroupImageError(415,'INVALID_IMAGE_TYPE');
 if(typeof upload.body!=='string'||upload.body.length>4000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(upload.body))throw new GroupImageError(400,'INVALID_CAPTION');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(upload.requestId))throw new GroupImageError(400,'INVALID_REQUEST_ID');
}
/** Decode untrusted uploads as images, with a bounded pixel count, before any write. */
export async function assertRenderableGroupImage(bytes:Uint8Array,mime:string){
 try{
  const input=Buffer.from(bytes);
  if(mime==='image/png'){
   // libvips reads the first APNG frame without reporting pages; reject its actual animation chunk.
   let offset=8;
   while(offset+12<=input.length){
    const length=input.readUInt32BE(offset);
    if(length>input.length-offset-12)throw Error('TRUNCATED_IMAGE');
    const chunk=input.toString('ascii',offset+4,offset+8);
    if(chunk==='acTL')throw Error('ANIMATED_IMAGE');
    offset+=length+12;
    if(chunk==='IEND')break;
   }
  }
  const image=sharp(input,{failOn:'warning',limitInputPixels:24_000_000,animated:false});
  const info=await image.metadata();
  if(!info.width||!info.height||info.width>10000||info.height>10000||(info.pages??1)>1||`image/${info.format}`!==mime)throw Error('INVALID_IMAGE');
  // stats forces a real decode; metadata alone can accept truncated image headers.
  await image.stats();
 }catch{throw new GroupImageError(415,'INVALID_IMAGE_CONTENT');}
}
function committed(value:RpcResult):boolean {
 const image=value.image as GroupImage|undefined,message=value.message as {id?:string}|undefined;
 return value.state==='committed'&&typeof message?.id==='string'&&image?.message_id===message.id&&typeof image?.id==='string';
}
function storagePath(value:unknown):string {
 if(typeof value!=='string'||value.length>250||!/^[-a-z0-9/]+\.(png|jpg|webp)$/.test(value)||value.includes('..'))throw new GroupImageError(503,'IMAGE_STORAGE_UNAVAILABLE');
 return value;
}
/** Exact request ids survive upload/commit timeouts. Never overwrite or delete a stored object. */
export async function sendGroupImage(upload:ImageUpload,ports:GroupImagePorts){
 validateGroupImage(upload);
 await assertRenderableGroupImage(upload.bytes,upload.mime);
 const sha256=groupImageHash(upload.bytes);
 const reservation=await ports.rpc('reserve',{
  request_id:upload.requestId,body:upload.body.trim(),mime_type:upload.mime,byte_size:upload.bytes.length,
  file_name:upload.fileName,sha256,
 });
 if(committed(reservation))return reservation;
 if(reservation.state!=='reserved'||typeof reservation.id!=='string'||reservation.sha256!==sha256||reservation.mime_type!==upload.mime||Number(reservation.byte_size)!==upload.bytes.length)throw new GroupImageError(503,'IMAGE_RESERVATION_UNAVAILABLE');
 const path=storagePath(reservation.storage_path);
 let uploaded=false;
 try{uploaded=await ports.upload(path,upload.bytes,upload.mime);}catch{/* A timed-out upload may already exist. Inspect that exact object before retrying commit. */}
 if(!uploaded){
  let saved:Uint8Array;
  try{saved=await ports.download(path);}catch{throw new GroupImageError(503,'IMAGE_UPLOAD_UNAVAILABLE');}
  if(saved.length!==upload.bytes.length||groupImageMime(saved)!==upload.mime||groupImageHash(saved)!==sha256)throw new GroupImageError(409,'IMAGE_CONTENT_CONFLICT');
 }
 const result=await ports.rpc('commit',{id:reservation.id});
 if(!committed(result))throw new GroupImageError(503,'IMAGE_SEND_UNCONFIRMED');
 return result;
}
export async function readGroupImage(id:string,ports:GroupImagePorts){
 const result=await ports.rpc('get',{id});
 const image=result.image as GroupImage|undefined;
 if(!image||image.id!==id||typeof result.sha256!=='string')throw new GroupImageError(404,'IMAGE_NOT_FOUND');
 const bytes=await ports.download(storagePath(result.storage_path));
 if(bytes.length<1||bytes.length>GROUP_IMAGE_MAX_BYTES||bytes.length!==Number(image.byte_size)||groupImageMime(bytes)!==image.mime_type||groupImageHash(bytes)!==result.sha256)throw new GroupImageError(502,'IMAGE_UNAVAILABLE');
 await assertRenderableGroupImage(bytes,image.mime_type);
 return {bytes,image};
}
