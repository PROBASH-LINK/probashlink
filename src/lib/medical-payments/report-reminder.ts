function day(value:string):number|null{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;const n=Date.parse(value+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?n:null;}
export function needsMedicalReminder(status:string,medicalDate:string|null,todayDhaka:string):boolean{if(status!=='Pending'||!medicalDate)return false;const start=day(medicalDate),now=day(todayDhaka);return start!==null&&now!==null&&now-start>3*86400000;}

export function medicalElapsedDays(medicalDate:string|null,todayDhaka:string):number|null{if(!medicalDate)return null;const start=day(medicalDate),now=day(todayDhaka);return start!==null&&now!==null&&now>=start?Math.floor((now-start)/86400000):null;}
