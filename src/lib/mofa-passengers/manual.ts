import {AccessError} from '@/lib/security/access';
export function manualMofaEnabled(){return process.env.MOFA_MANUAL_START_ENABLED==='true';}
export function mofaPassengerRpc(){return manualMofaEnabled()?'app_mofa_passenger_v2':'app_mofa_passenger';}
export function mofaSaveRpc(){return manualMofaEnabled()?'app_mofa_passenger_save_v2':'app_mofa_passenger_save';}
export function requireManualMofa(){if(!manualMofaEnabled())throw new AccessError(503,'MOFA_MANUAL_NOT_ENABLED');}
export const normalizeMofaPassport=(value:string)=>value.trim().toUpperCase();
export const validMofaPassport=(value:string)=>/^[A-Z0-9]{5,20}$/.test(value);
// Match PostgreSQL btrim/length without changing the saved source identity.
const validSourceName=(v:unknown)=>typeof v==='string'&&Array.from(v.replace(/^ +| +$/g,'')).length>0&&Array.from(v.replace(/^ +| +$/g,'')).length<=300&&!/[\u0000-\u001f\u007f<>]/.test(v);
export type MofaPassportMatch={company:'alislah';country:string;passportId:number;name:string;passportNo:string;staff:string|null;alreadyAdded:boolean;manualMofa:boolean;takamolCompleted:boolean};
export function checkedMofaPassport(value:unknown,country:string,passportNo:string):MofaPassportMatch|null{
 if(value===null)return null;const p=value as MofaPassportMatch;
 if(!p||p.company!=='alislah'||p.country!==country||!Number.isSafeInteger(p.passportId)||p.passportId<1||!validSourceName(p.name)||typeof p.passportNo!=='string'||normalizeMofaPassport(p.passportNo)!==passportNo||!(p.staff===null||typeof p.staff==='string'&&p.staff.length<=200)||typeof p.alreadyAdded!=='boolean'||typeof p.manualMofa!=='boolean'||typeof p.takamolCompleted!=='boolean'||p.manualMofa&&!p.alreadyAdded)throw new AccessError(503,'INVALID_MOFA_RESPONSE');
 return p;
}
