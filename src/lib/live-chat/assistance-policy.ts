/** Pilot identity comes from the verified AL ISLAH database actor, never a request field. */
export function assistancePilotActor(actor:unknown):boolean {
 const a=actor as {company?:unknown;role?:unknown;id?:unknown}|null;
 return !!a&&a.company==='alislah'&&a.role==='Staff'&&['32','40'].includes(String(a.id));
}
export const assistanceMaxText=1900;
export const assistanceMaxAudio=1024*1024;
export function assistanceText(value:unknown):value is string {
 return typeof value==='string'&&value.trim().length>0&&value.length<=assistanceMaxText&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value);
}
/** Browser capture is converted to mono Ogg/Opus; inspect every page and duration before provider use. */
export function assistanceAudio(bytes:Uint8Array){
 const fail=()=>{throw Error('ASSISTANCE_AUDIO_INVALID');};
 if(bytes.length<60||bytes.length>assistanceMaxAudio)fail();
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let offset=0,serial=0,pages=0,skip=0,last=0n;
 const mark=(at:number,s:string)=>[...s].every((c,i)=>bytes[at+i]===c.charCodeAt(0));
 while(offset<bytes.length){
  if(offset+27>bytes.length||!mark(offset,'OggS')||bytes[offset+4]!==0)fail();
  const flags=bytes[offset+5],segments=bytes[offset+26],start=offset+27+segments;if(start>bytes.length)fail();
  let length=0;for(let i=offset+27;i<start;i++)length+=bytes[i];const end=start+length;if(end>bytes.length)fail();
  const current=v.getUint32(offset+14,true);if(pages===0){if(!(flags&2)||segments!==1||length!==19||!mark(start,'OpusHead')||bytes[start+8]!==1||bytes[start+9]!==1||bytes[start+18]!==0)fail();serial=current;skip=v.getUint16(start+10,true);}else if(current!==serial||(flags&2))fail();
  if(v.getUint32(offset+18,true)!==pages||(end===bytes.length?!(flags&4):!!(flags&4)))fail();
  last=v.getBigUint64(offset+6,true);offset=end;pages++;
 }
 if(pages<2||last<=BigInt(skip)||last>48000n*65n+BigInt(skip))fail();
 return Number(last-BigInt(skip))/48000;
}
