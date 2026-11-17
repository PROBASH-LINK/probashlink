import 'server-only';
import {isDeepStrictEqual} from 'node:util';
import {AccessError} from '@/lib/security/access';
import {okalaPriceHasBeenSet} from './pricing';
const fixedFields=['identity','office','provider','profession','visaNumber','sponsor'] as const;
export type OkalaGroupEditContext={id:string;company:'alislah';country:string;revision:number;capacity:number;zeroVisaCount:number;usedSlots:number;hasIssuedVisa:boolean;extras:Record<string,unknown>}&Record<typeof fixedFields[number],string>;
export function checkedOkalaGroupEditContext(value:unknown,id:string,country:string):OkalaGroupEditContext{
 const g=value as OkalaGroupEditContext;
 if(!g||g.id!==id||g.company!=='alislah'||g.country!==country||!Number.isSafeInteger(g.revision)||g.revision<1||!Number.isInteger(g.capacity)||g.capacity<1||g.capacity>24||!Number.isInteger(g.zeroVisaCount)||g.zeroVisaCount<0||g.zeroVisaCount>g.capacity||!Number.isInteger(g.usedSlots)||g.usedSlots<0||g.usedSlots>g.capacity||typeof g.hasIssuedVisa!=='boolean'||!fixedFields.every(k=>typeof g[k]==='string')||!g.extras||typeof g.extras!=='object'||Array.isArray(g.extras)||JSON.stringify(g.extras).length>4096)throw new AccessError(503,'INVALID_OKALA_RESPONSE');
 return g;
}
function fixedExtras(extras:Record<string,unknown>){
 const fixed={...extras};delete fixed.perVisaPrice;return fixed;
}
export function assertOkalaInitialPriceAndZeroOnly(g:OkalaGroupEditContext,data:Record<string,unknown>){
 if(data.revision!==g.revision)throw new AccessError(409,'OKALA_CHANGED');
 if(!Number.isInteger(data.zeroVisaCount)||Number(data.zeroVisaCount)<0||Number(data.zeroVisaCount)>g.capacity)throw new AccessError(400,'INVALID_OKALA_ZERO_COUNT');
 const extras=(data.extras??{}) as Record<string,unknown>;
 if(data.capacity!==g.capacity||fixedFields.some(k=>data[k]!==g[k])||!isDeepStrictEqual(fixedExtras(extras),fixedExtras(g.extras))||(okalaPriceHasBeenSet(g.extras.perVisaPrice)&&!isDeepStrictEqual(extras.perVisaPrice,g.extras.perVisaPrice)))throw new AccessError(409,'OKALA_GROUP_SAVED_LOCKED');
}
