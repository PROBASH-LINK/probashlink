import {dateText, sameId, serviceCatalogue, type FinanceSnapshot, type ServiceRecord} from './types';

export type ServiceFinancialResult = {
  serviceId: string;
  passportId: number|string;
  passportNo: string;
  passengerName: string;
  serviceTitle: string;
  revenue: number;
  refunded: number;
  costs: number;
  recordedResult: number;
  profit: number|null;
  complete: boolean;
  reasons: string[];
};

export function canCloseCancelledServiceCost(data: FinanceSnapshot, service: ServiceRecord): boolean {
  return service.paymentState === 'paid' && service.bookingsUsed === 0 && service.workState === 'waiting'
    && data.passports.some(row => sameId(row.id, service.passportId) && !!row.cancelledAt);
}

/** Uses only the Master response, with the same paid-service cost/risk checks as the ledger. */
export function serviceFinancialResults(data: FinanceSnapshot): ServiceFinancialResult[] {
  if (!data.context.isMaster || !data.privateCosts) return [];
  return data.services.map(service => {
    const passport = data.passports.find(row => sameId(row.id, service.passportId));
    const costs = data.privateCosts!.filter(row => row.serviceId === service.id);
    const verified = service.paymentState === 'paid';
    const refunded = service.refundedAmount ?? 0;
    const revenue = verified ? (service.netRevenue ?? service.amount - refunded) : 0;
    const costAmount = costs.reduce((total, row) => total + row.amount, 0);
    const baseCategory = service.service === 'medical' ? 'medical_base'
      : service.service === 'training' ? 'training_base'
      : service.service === 'manpower' ? 'manpower_actual' : 'takamul_booking';
    const reasons: string[] = [];
    if (!verified) reasons.push('পেমেন্ট যাচাই বাকি');
    const zeroCostClosed = canCloseCancelledServiceCost(data, service) && costs.some(row => row.category === 'service_not_incurred' && row.amount === 0);
    if (verified && !costs.some(row => row.category === baseCategory) && !zeroCostClosed) {
      reasons.push(service.service === 'manpower' ? 'মানপাওয়ারের প্রকৃত খরচ অজানা' : 'মূল সেবাখরচ নথিভুক্ত হয়নি');
    }
    if (verified && service.service === 'takamul_premium' && service.bookingsUsed < service.maxBookings
      && service.workState !== 'completed' && !passport?.cancelledAt) reasons.push('অবশিষ্ট বুকিংয়ের ঝুঁকি আছে');
    if (verified && service.service === 'medical' && service.workState !== 'completed' && !passport?.cancelledAt) reasons.push('মেডিকেলের অতিরিক্ত খরচের দায়িত্ব খোলা আছে');
    const recordedResult = Math.round((revenue - costAmount) * 100) / 100;
    return {
      serviceId: service.id, passportId: service.passportId,
      passportNo: passport?.passportNo ?? String(service.passportId), passengerName: passport?.name ?? '—',
      serviceTitle: serviceCatalogue[service.service].title, revenue, refunded, costs: costAmount,
      recordedResult, profit: reasons.length ? null : recordedResult, complete: reasons.length === 0, reasons,
    };
  });
}

export function privateReportRows(data: FinanceSnapshot, scopeLabel: string): unknown[][] {
  if (!data.context.isMaster || !data.privateSummary || !data.privateCosts) return [];
  const summary = data.privateSummary;
  const rows: unknown[][] = [['হিসাবের পরিসর', scopeLabel], ['ধরন', 'পাসপোর্ট', 'যাত্রী', 'সেবা / খাত', 'আদায় / পরিমাণ', 'খরচ', 'নথিভুক্ত ফল', 'লাভ / লোকসান', 'অবস্থা', 'খরচের তারিখ', 'ক্যাম্পেইন', 'বিবরণ']];
  rows.push(['সামগ্রিক হিসাব', '', '', 'সেবা ও কমিশন, ব্যবস্থাপনা ব্যয় ও বাতিলের স্টাফ-দায়সহ', summary.serviceRevenue + summary.earnedCommission,
    summary.serviceCosts + summary.generalExpenses + summary.cancelledStaffLoss + summary.unpaidCancelledStaffLiability,
    summary.recordedContribution, summary.profitComplete ? summary.grossProfit : '', summary.profitComplete ? 'হিসাব সম্পূর্ণ' : 'অসম্পূর্ণ; চূড়ান্ত লাভ নয়']);
  for (const row of serviceFinancialResults(data)) rows.push(['সেবার হিসাব', row.passportNo, row.passengerName, row.serviceTitle,
    row.revenue, row.costs, row.recordedResult, row.profit ?? '', row.complete ? 'হিসাব সম্পূর্ণ' : row.reasons.join(' · ')]);
  for (const cost of data.privateCosts) {
    const passport = data.passports.find(row => sameId(row.id, cost.passportId));
    const service = data.services.find(row => row.id === cost.serviceId);
    rows.push(['খরচের রেকর্ড', passport?.passportNo ?? '', passport?.name ?? '', service ? serviceCatalogue[service.service].title : 'ব্যবস্থাপনা ব্যয়',
      cost.amount, '', '', '', cost.category, cost.expenseDate ?? dateText(cost.createdAt), cost.campaign ?? '', cost.note]);
  }
  return rows;
}

export function privateReportCsv(data: FinanceSnapshot, scopeLabel: string): string {
  return '\ufeff' + privateReportRows(data, scopeLabel).map(row => row.map(value => {
    const text = String(value ?? '');
    return '"' + (/^\s*[=+@-]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}
