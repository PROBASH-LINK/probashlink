export type AccountKind = 'BANK' | 'MFS' | 'CASH';
export type AccountView = {id:string;bank:string;name:string;number:string;kind:AccountKind;active:boolean;mother:boolean;openingMinor:number;balanceMinor:number;revision:number};
export type TransferSlip = {id:string;name:string;mimeType:string;byteSize?:number;url?:string};
export type TransferView = {id:string;company?:'alislah';fromAccountId:string;toAccountId:string;fromLabel:string;toLabel:string;amountMinor:number;feeMinor:number;reference:string;state:'pending'|'returned'|'cleared';revision:number;submittedAt:string;paidAt?:string;submittedByName:string;returnReason:string|null;slips:TransferSlip[]};
export type ReceiptAccountsSnapshot = {company:'alislah';actorId?:string;enabled:boolean;canManage:boolean;canCollect:boolean;accounts:AccountView[];transfers:TransferView[];transfersLimited?:boolean};
export type ReceiptAccountsAction = 'save_account'|'set_mother'|'set_active'|'activate'|'transfer'|'clear'|'return'|'resubmit';
export function accountLabel(account:Pick<AccountView,'bank'|'name'|'number'>):string {return [account.bank,account.name,account.number].filter(Boolean).join(' — ');}
export function moneyMinor(value:string,allowZero=false):number {
 const text=value.trim();if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(text))throw Error('INVALID_AMOUNT');
 const [whole,fraction='']=text.split('.');const result=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(result)||(allowZero?result<0:result<=0))throw Error('INVALID_AMOUNT');return result;
}
export const proofHref=(id:string)=>`/api/receipt-accounts/proofs/${encodeURIComponent(id)}`;
