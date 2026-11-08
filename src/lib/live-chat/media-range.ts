/** Resolve one HTTP byte range after the authenticated, size-bounded media read. */
export function mediaRange(value:string|null,length:number):{start:number;end:number}|null|false{
 if(!value)return null;
 const match=/^bytes=(\d*)-(\d*)$/.exec(value);
 if(!match||(!match[1]&&!match[2])||length<1)return false;
 if(!match[1]){const count=Number(match[2]);return Number.isSafeInteger(count)&&count>0?{start:Math.max(0,length-count),end:length-1}:false;}
 const start=Number(match[1]),end=match[2]?Number(match[2]):length-1;
 return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<length&&end>=start?{start,end:Math.min(length-1,end)}:false;
}
