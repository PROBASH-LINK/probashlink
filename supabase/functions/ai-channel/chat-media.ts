// The client supplies a stored message ID, never a URL, account or access token.
export const MAX_CHAT_MEDIA=25_000_000;
const formats:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','audio/ogg':'ogg','audio/mpeg':'mp3','audio/mp4':'m4a','audio/aac':'aac','audio/amr':'amr','video/mp4':'mp4','video/3gpp':'3gp','application/pdf':'pdf','application/msword':'doc','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx','application/vnd.ms-excel':'xls','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'xlsx'};
export function checkedMediaUrl(raw:unknown){
  if(typeof raw!=='string')throw new Error('MEDIA_UNAVAILABLE');
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port||!(u.hostname==='lookaside.fbsbx.com'||u.hostname.endsWith('.fbcdn.net')))throw new Error('MEDIA_UNAVAILABLE');
  return u.href;
}
export function mediaHeaders(mime:string,name:unknown){
  if(!formats[mime])throw new Error('UNSUPPORTED_MEDIA');
  const filename=typeof name==='string'?name.replace(/[^a-zA-Z0-9_. -]/g,'_').slice(0,120):`attachment.${formats[mime]}`;
  return {'Content-Type':mime,'Content-Disposition':`${mime.startsWith('application/')?'attachment':'inline'}; filename="${filename||'attachment'}"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Vary':'Authorization'};
}





export function checkedMessengerVoiceUrl(raw:unknown){
 try{return checkedMediaUrl(raw);}catch{
  if(typeof raw!=='string')throw Error('MEDIA_UNAVAILABLE');const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hostname!=='cdn.fbsbx.com')throw Error('MEDIA_UNAVAILABLE');return u.href;
 }
}


