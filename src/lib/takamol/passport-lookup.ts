export type TakamolPassportMatch={company:'alislah';country:string;passportId:number;name:string;passportNo:string;staff:string|null;alreadyAdded:boolean};
export function normalizeTakamolPassport(value:string){return value.trim().toUpperCase();}
export function validTakamolPassport(value:string){return /^[A-Z0-9]{5,20}$/.test(value);}
export function takamolPassportMatch(value:unknown,country:string,passportNo:string):TakamolPassportMatch|null{
 if(value===null)return null;
 const p=value as TakamolPassportMatch;
 if(!p||p.company!=='alislah'||p.country!==country||!Number.isSafeInteger(p.passportId)||p.passportId<1||typeof p.name!=='string'||p.name.length<1||p.name.length>300||typeof p.passportNo!=='string'||normalizeTakamolPassport(p.passportNo)!==passportNo||!(p.staff===null||typeof p.staff==='string'&&p.staff.length<=200)||typeof p.alreadyAdded!=='boolean')throw Error('INVALID_PASSPORT_RESPONSE');
 return p;
}
