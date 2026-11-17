import 'server-only';
import {createHash} from 'node:crypto';
/** Never fetch arbitrary URLs. Only decode bounded inline images from authorized DB context. */
export function decodeTakamolInlineFile(d:{data?:unknown;mime?:unknown;size?:unknown;sha256?:unknown}){
 if(typeof d.data!=='string'||d.data.length>13981050||!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(d.data)||!['image/jpeg','image/png'].includes(String(d.mime))||!Number.isSafeInteger(d.size)||Number(d.size)<1||Number(d.size)>10485760||!d.data.startsWith(`data:${d.mime};base64,`))throw Error('INVALID_INLINE_FILE');
 const bytes=Buffer.from(d.data.slice(d.data.indexOf(',')+1),'base64');
 if(bytes.length!==d.size||createHash('sha256').update(bytes).digest('hex')!==d.sha256)throw Error('INLINE_FILE_CHANGED');
 return new Uint8Array(bytes);
}
