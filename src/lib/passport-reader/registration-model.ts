export const PASSPORT_READER_MAX_BYTES = 5 * 1024 * 1024;
export const PASSPORT_READER_BUCKET = 'passport-reader-private';
export const passportRegistrationFields = ['passportNo','firstName','lastName','dob','pob','sex','nationality','doi','doe','personalNo','type','countryCode','father','emergencyPhone'] as const;
export type PassportRegistrationField = typeof passportRegistrationFields[number];
export type PassportRegistrationFields = Record<PassportRegistrationField,string>;
export type PassportReaderKind = 'passport'|'photo';
export const passportReaderMimes = ['image/jpeg','image/png','image/webp','application/pdf'] as const;
export function passportFileExtension(mime:string) {return mime==='application/pdf'?'pdf':mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg';}
export function validPassportUpload(input:unknown):input is {company:string;kind:PassportReaderKind;fileName:string;mimeType:string;byteSize:number} {
 if(!input||typeof input!=='object'||Array.isArray(input))return false;
 const b=input as Record<string,unknown>;
 return !Object.keys(b).some(k=>!['company','kind','fileName','mimeType','byteSize'].includes(k)) && ['passport','photo'].includes(String(b.kind)) && typeof b.fileName==='string' && b.fileName.length>0&&b.fileName.length<=180&&!/[\u0000-\u001f\u007f]/.test(b.fileName)&&passportReaderMimes.includes(b.mimeType as typeof passportReaderMimes[number])&&!(b.kind==='photo'&&b.mimeType==='application/pdf')&&Number.isSafeInteger(b.byteSize)&&Number(b.byteSize)>0&&Number(b.byteSize)<=PASSPORT_READER_MAX_BYTES;
}
function validDate(s:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;}
/** Identifiers are strings: leading zeroes and the complete given names are preserved. */
export function parsePassportRegistrationFields(value:unknown):PassportRegistrationFields {
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_PASSPORT_DETAILS');
 const b=value as Record<string,unknown>,result={} as PassportRegistrationFields;
 if(Object.keys(b).length!==passportRegistrationFields.length||Object.keys(b).some(k=>!passportRegistrationFields.includes(k as PassportRegistrationField)))throw Error('INVALID_PASSPORT_DETAILS');
 for(const key of passportRegistrationFields){const v=b[key];if(typeof v!=='string'||!v.trim()||v.length>160||/[\u0000-\u001f\u007f]/.test(v))throw Error('INVALID_PASSPORT_DETAILS');result[key]=v.trim();}
 result.passportNo=result.passportNo.toUpperCase();
 if(!/^[A-Z0-9]{5,20}$/.test(result.passportNo)||!['dob','doi','doe'].every(k=>validDate(result[k as PassportRegistrationField]))||result.dob>=result.doi||result.doi>=result.doe)throw Error('INVALID_PASSPORT_DETAILS');
 if(!/^\+?[0-9 ()-]{7,24}$/.test(result.emergencyPhone)||result.firstName.length+result.lastName.length+1>160)throw Error('INVALID_PASSPORT_DETAILS');
 return result;
}
