export type ServiceKind='medical'|'takamul_normal'|'takamul_premium'|'training'|'manpower'|'mofa_finger';
export type MilestoneKey='medical'|'base_payment'|'delivery';
export type PassportRecord={id:number|string;name:string;passportNo:string;staffName:string;staffId:number|string;baseAmount:number;basePaid:number;baseDue:number;revision:number;cancelledAt:string|null;stampedAt:string|null;deliveredAt:string|null;enteredBy:string|null;canOperate?:boolean;officeCostsComplete?:boolean;policyVersion?:string|number};
export type LegacyPassport=Pick<PassportRecord,'id'|'name'|'passportNo'|'staffName'|'baseAmount'|'basePaid'>&{staffId?:number|string|null};
export type ServiceRecord={id:string;passportId:number|string;service:ServiceKind;amount:number;paymentState:string;workState:string;bookingsUsed:number;maxBookings:number;revision:number;paymentUrl:string|null;invoiceId:string|null;manualReference:string|null;manualDocument:string|null;createdAt:string;job:string|null;customerCollected:number;customerCollectionDue:number;policyVersion?:string|number;refundedAmount?:number;netRevenue?:number};
export type Milestone={passportId:number|string;key:MilestoneKey;amount:number;earnedAt:string|null;paid:number;outstanding:number};
export type Settlement={passportId:number|string;key:'commission'|'reimbursement';amount:number;dueAt:string|null;paid:number;outstanding:number;voided:boolean};
export type CostRecord={id:string;passportId:number|string|null;serviceId:string|null;amount:number;category:string;note:string;createdAt:string;expenseDate?:string;campaign?:string|null;proof?:string;coveredElsewhere?:boolean};
export type PrivateSummary={serviceRevenue:number;serviceCosts:number;unresolvedManpowerCount:number;commissionReceivable:number;commissionReceived:number;staffAdvanced:number;reimbursementReceived:number;marketingCosts:number;earnedCommission:number;cancelledStaffLoss:number;unpaidCancelledStaffLiability:number;generalExpenses:number;unrecordedBaseCostCount:number;openPremiumRiskCount:number;openMedicalRiskCount?:number;recordedContribution:number;grossProfit:number|null;profitComplete:boolean};
export type CustomerCollection={passportId:number|string;serviceId:string;amount:number;actor:string;proof:string;collectedAt:string;method:string};
export type FinanceSnapshot={context:{company:'ayman';role:'owner'|'admin'|'hr'|'staff'|'operations';isMaster:boolean;userId:string;enabled:boolean;onlinePaymentsEnabled?:boolean;paymentOrigin?:string|null};passports:PassportRecord[];legacyPassports:LegacyPassport[];services:ServiceRecord[];milestones:Milestone[];settlements:Settlement[];privateCosts?:CostRecord[];privateSummary?:PrivateSummary;customerCollections?:CustomerCollection[];policyCatalogue?:PublicPolicy[];policyHistory?:PrivatePolicy[];officeCosts?:OfficeCost[];officeSummary?:OfficeSummary|null;officeRemittances?:OfficeRemittance[];serviceRefunds?:ServiceRefund[];correctionTargets?:CorrectionTarget[];corrections?:FinanceCorrection[]};
export type FinanceCommand=(action:string,payload:Record<string,unknown>,revision?:number|null)=>Promise<void>;
export const serviceCatalogue:Record<ServiceKind,{title:string;description:string}>={
 medical:{title:'প্রিমিয়াম মেডিকেল',description:'অগ্রিম ফি জমা দিয়ে মেডিকেল বুকিং করুন।'},
 takamul_normal:{title:'নরমাল তাকামুল',description:'প্রতি বুকিংয়ের ফি আলাদা।'},
 takamul_premium:{title:'প্রিমিয়াম তাকামুল',description:'সর্বোচ্চ ৩টি বুকিং; অনুপস্থিতি ও নতুন বুকিংয়ে তারিখ পরিবর্তনও অন্তর্ভুক্ত।'},
 training:{title:'পেশাভিত্তিক ট্রেনিং',description:'কফিশপ, রেস্টুরেন্ট ও বারিস্তা কাজের জন্য।'},
 manpower:{title:'মানপাওয়ার প্রসেসিং সার্ভিস চার্জ',description:'এই অঙ্ক প্রসেসিং সেবার চার্জ। সরকারি ও গেটওয়ের প্রকৃত খরচ অফিস বা যাত্রী আলাদাভাবে দেবেন।'},
 mofa_finger:{title:'মোফা ও ফিঙ্গার',description:'অনুমোদিত পাসপোর্টের জন্য মোফা ও ফিঙ্গার সার্ভিস · নির্ধারিত ফি ৳৫,০০০।'},
};
export const milestoneLabels:Record<MilestoneKey,string>={medical:'মেডিকেল বুকিং',base_payment:'মূল প্যাকেজে নির্ধারিত সীমার বেশি আদায়',delivery:'পাসপোর্ট ডেলিভারি'};
export const paymentLabels:Record<string,string>={awaiting_payment:'পেমেন্ট বাকি',not_submitted:'পেমেন্ট বাকি',submitted:'স্লিপ জমা—যাচাই বাকি',manual_pending:'স্লিপ জমা—যাচাই বাকি',manual_submitted:'স্লিপ জমা—যাচাই বাকি',manual_rejected:'স্লিপ গ্রহণ হয়নি',checkout_creating:'পেমেন্ট লিংক প্রস্তুত হচ্ছে',checkout_ready:'পেমেন্টের অপেক্ষায়',payment_pending:'পেমেন্ট যাচাই বাকি',payment_review:'পেমেন্ট পর্যালোচনা প্রয়োজন',paid:'পেমেন্ট যাচাইকৃত',approved:'পেমেন্ট যাচাইকৃত',rejected:'স্লিপ গ্রহণ হয়নি',refunded:'টাকা ফেরত',cancelled:'বাতিল'};
export const workLabels:Record<string,string>={waiting:'অপেক্ষায়',queued:'বুকিং হয়েছে',booked:'বুকিং হয়েছে',in_progress:'কাজ চলছে',completed:'সম্পন্ন',cancelled:'বাতিল'};
export const money=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?`৳${value.toLocaleString('bn-BD',{maximumFractionDigits:2})}`:'—';
export const dateText=(value:string|null|undefined)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'}):'—';
export const localNow=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Dhaka'}).replace(' ','T').slice(0,16);
export const asIso=(value:string)=>new Date(`${value}:00+06:00`).toISOString();
export const sameId=(a:unknown,b:unknown)=>String(a)===String(b);
export function validSnapshot(value:unknown):value is FinanceSnapshot{
 if(!value||typeof value!=='object')return false;
 const v=value as FinanceSnapshot;
 if(v.context?.company!=='ayman'||typeof v.context.userId!=='string'||typeof v.context.isMaster!=='boolean'||typeof v.context.enabled!=='boolean'||!['owner','admin','hr','staff','operations'].includes(v.context.role))return false;
 if(v.context.onlinePaymentsEnabled!==undefined&&typeof v.context.onlinePaymentsEnabled!=='boolean')return false;
 if(v.context.onlinePaymentsEnabled===true){try{const origin=new URL(v.context.paymentOrigin??'');if(origin.protocol!=='https:'||origin.origin!==v.context.paymentOrigin)return false;}catch{return false;}}
 if(!['passports','legacyPassports','services','milestones','settlements'].every(k=>Array.isArray((v as unknown as Record<string,unknown>)[k])))return false;
 // The server must omit private fields entirely for a company reader.
 if(!v.context.isMaster&&('privateCosts' in v||'privateSummary' in v||'policyHistory' in v||'correctionTargets' in v||'corrections' in v))return false;
 if(v.policyCatalogue!==undefined&&(!Array.isArray(v.policyCatalogue)||v.policyCatalogue.some(policy=>!policy||typeof policy.terms!=='object'||policy.terms===null)))return false;
 if(!v.context.isMaster&&v.policyCatalogue?.some(policy=>['medicalCost','trainingCost','takamulCost'].some(key=>key in policy.terms)))return false;
 return v.passports.every(p=>p&&typeof p.name==='string'&&Number.isSafeInteger(p.revision))&&v.services.every(s=>s&&Object.hasOwn(serviceCatalogue,s.service)&&Number.isFinite(s.amount)&&Number.isSafeInteger(s.revision));
}

export type PublicPolicyTerms={baseAmount:number;officeBudget:number;commissionAmount:number;officeAllowance:number;medicalStaffAmount:number;baseStaffAmount:number;deliveryStaffAmount:number;baseThreshold:number;commissionDays:number;medicalFee:number;takamulNormalFee:number;takamulPremiumFee:number;trainingFee:number;manpowerFee:number};
export type PolicyTerms=PublicPolicyTerms&{medicalCost:number;trainingCost:number;takamulCost:number};
export type PublicPolicy={id:string;version:string|number;effectiveAt:string;active:boolean;terms:PublicPolicyTerms};
export type PrivatePolicy=Omit<PublicPolicy,'terms'>&{terms:PolicyTerms;reason:string;createdAt:string;createdBy:string};
export type OfficeCost={id:string;passportId:number|string|null;amount:number;category:string;note:string;proof:string;expenseDate:string;createdAt:string;actor:string};
export type OfficeSummary={baseContractValue:number;baseCollected:number;baseOutstanding:number;budgetAllocated:number;commissionBudget:number;staffBudget:number;officeAllowanceBudget:number;actualOfficeCosts:number;commissionAccrued:number;reimbursementAccrued:number;officePaid:number;outstandingToMiraj:number;cashResult:number;recordedResult:number;profitComplete:boolean;profit:number|null;incompletePassports:number};
export type OfficeRemittance={id:string;passportId:number|string;milestone:'commission'|'reimbursement';amount:number;proof:string;paidAt:string;state:'submitted'|'confirmed'|'rejected';submittedBy:string;confirmedAt?:string;reviewProof?:string};
export type ServiceRefund={id:string;serviceId:string;passportId:number|string;amount:number;state:'approved'|'confirmed'|'cancelled';reason:string;approvedAt:string;confirmedAt?:string;proof?:string;recipient?:string;purpose?:string};
export type CorrectionTarget={targetType:'cost'|'ledger'|'office_cost';targetId:string;label:string;passportId:number|string|null;serviceId:string|null;amount:number;revision:number|null};
export type FinanceCorrection={id:string;targetType:string;targetId:string;passportId:number|string|null;serviceId:string|null;priorAmount:number;correctedAmount:number;delta:number;reason:string;proof:string;createdAt:string;actor:string};
export function policyForPassport(data:FinanceSnapshot,passport:PassportRecord|undefined){return passport?data.policyCatalogue?.find(policy=>String(policy.version)===String(passport.policyVersion)):undefined;}
export function serviceQuote(data:FinanceSnapshot,passport:PassportRecord|undefined,service:ServiceKind):number|null{
 const policy=policyForPassport(data,passport);if(!policy)return null;if(service==='mofa_finger')return 5000;
 const field:Record<Exclude<ServiceKind,'mofa_finger'>,keyof PublicPolicyTerms>={medical:'medicalFee',takamul_normal:'takamulNormalFee',takamul_premium:'takamulPremiumFee',training:'trainingFee',manpower:'manpowerFee'};
 const amount=policy.terms[field[service]];return Number.isFinite(amount)&&amount>0?amount:null;
}
