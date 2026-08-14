export interface KsaBranchRecord {
  id: string;
  created_at?: string;
  customer_name: string;
  customer_phone?: string;
  iqama_or_cr: string;
  passport_no?: string;
  nationality?: string;
  service_type: 'Kafala' | 'Visa' | 'Exit' | 'Jawazat' | 'Receipt' | 'General';
  category_name?: string;
  gov_fee: number;
  service_charge: number;
  total_amount: number;
  paid_amount: number;
  due_amount: number;
  payment_method: 'Cash' | 'Bank Transfer' | 'POS/Card' | 'STC Pay';
  receipt_no?: string;
  status: 'Pending' | 'Processing' | 'Approved' | 'Completed' | 'Rejected';
  assigned_staff?: string;
  branch_name?: string;
  remarks?: string;
}