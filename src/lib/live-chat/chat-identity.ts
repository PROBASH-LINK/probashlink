/** A saved assignment identity, never an inbox index or a CRM lead number. */
export function staffChatNumber(value:unknown):number|null {
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>0?value:null;
}
export function chatProfileName(value:string):string|null {
  const name=value.normalize('NFC').trim();
  return name&&Array.from(name).length<=160&&!/[\u0000-\u001f\u007f]/.test(name)?name:null;
}
