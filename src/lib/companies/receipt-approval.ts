import type {OperationsAdapter,OperationRecord} from './srp-operations';

export type ReceiptDecision='approve'|'reject';

/** Uses the tenant operations transaction; never the global receipt endpoint. */
export async function saveCompanyReceiptDecision(operations:OperationsAdapter,receipt:OperationRecord,decision:ReceiptDecision){
 if(operations.profile.role!=='Admin')throw Error('শুধু Admin এই রসিদ অনুমোদন বা বাতিল করতে পারবেন।');
 if(!['approve','reject'].includes(decision)||!Number.isSafeInteger(receipt.id)||receipt.id<=0||receipt.status!=='Pending')throw Error('রসিদের বর্তমান অবস্থা যাচাই করে তালিকা রিফ্রেশ করুন।');
 const expected=decision==='approve'?'Approved':'Rejected';
 const result=await operations.save(`receipt-${decision}`,{id:receipt.id});
 if(!result||result.company!==operations.company||String(result.id)!==String(receipt.id)||result.status!==expected){
  throw Error('রসিদের পরিবর্তন নিশ্চিত করা যায়নি। তালিকা রিফ্রেশ করে একই অনুরোধ আবার চেষ্টা করুন।');
 }
 return result;
}
