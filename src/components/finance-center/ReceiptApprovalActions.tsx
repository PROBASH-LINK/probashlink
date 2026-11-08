import {CheckCircle,XCircle} from 'lucide-react';

type Props={role:string;status:unknown;voucherNo:string;disabled?:boolean;compact?:boolean;onApprove:()=>void;onReject:()=>void};
export default function ReceiptApprovalActions({role,status,voucherNo,disabled=false,compact=false,onApprove,onReject}:Props){
 if(role!=='Admin'||status!=='Pending')return null;
 const shape=compact?'px-2.5 py-2 text-xs':'px-3 py-2 text-xs';
 return <>
  <button type="button" disabled={disabled} onClick={onApprove} className={`${shape} inline-flex items-center gap-1.5 font-bold text-ink-green-700 bg-surface-green-50 hover:bg-surface-green-100 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed`} aria-label={`Approve payment ${voucherNo}`} title="Approve Payment"><CheckCircle size={16} aria-hidden="true"/>অনুমোদন</button>
  <button type="button" disabled={disabled} onClick={onReject} className={`${shape} inline-flex items-center gap-1.5 font-bold text-ink-orange-700 bg-surface-orange-50 hover:bg-surface-orange-100 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed`} aria-label={`Reject payment ${voucherNo}`} title="Reject Payment"><XCircle size={16} aria-hidden="true"/>বাতিল</button>
 </>;
}
