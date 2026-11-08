export const composerMediaLimit = 4_000_000;
export function attachmentType(file:{type:string;size:number}){
 if(file.size<=0||file.size>composerMediaLimit)throw Error('Choose a non-empty file up to 4 MB.');
 if(['image/jpeg','image/png'].includes(file.type))return 'image';
 if(file.type==='video/mp4')return 'video';
 if(file.type==='application/pdf')return 'document';
 if(['audio/ogg','audio/mp4'].includes(file.type))return 'audio';
 throw Error('Choose a JPG, PNG, MP4 or PDF file.');
}
export function locationDraft(latitude:string,longitude:string,label:string){
 if(!latitude.trim()||!longitude.trim())throw Error('Enter both latitude and longitude.');
 const lat=Number(latitude),lng=Number(longitude);
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)throw Error('Enter valid latitude (−90 to 90) and longitude (−180 to 180).');
 return `${label.trim().slice(0,120)||'Location'}\nhttps://www.google.com/maps?q=${lat},${lng}`;
}
export type SavedReply={category:string;text:string};
export function readSavedReplies(raw:string|null,fallback:SavedReply[]):SavedReply[]{
 try{
  if(!raw||raw.length>100000)return fallback;
  const data:unknown=JSON.parse(raw);
  if(!Array.isArray(data)||data.length>30||!data.every(r=>r&&typeof r.category==='string'&&r.category.trim()&&r.category.length<=60&&typeof r.text==='string'&&r.text.trim()&&r.text.length<=1900))return fallback;
  return data;
 }catch{return fallback;}
}
