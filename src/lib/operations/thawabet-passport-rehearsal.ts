const listFields = [
  'id', 'unique_id', 'name', 'passport_no', 'mobile', 'whatsapp_no', 'category', 'staff', 'due',
  'status', 'amount', 'paid', 'date', 'age', 'referred_by', 'is_free_medical', 'takamol_status', 'country',
];
const stageFields = [
  'visa_issued_date', 'medical_status', 'takamol_ticket_status', 'takamol_type', 'takamol_fee',
  'police_status', 'visa_status', 'bmet_training_status', 'bmet_status', 'ticket_status', 'tasheer_status',
  'fit_card_status', 'flight_date', 'ksa_status_note', 'ksa_status', 'in_room_date', 'in_work_date', 'iqama_no',
];

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const scalar = (value: unknown) => value === null || ['string','number','boolean'].includes(typeof value);

export function verifiedThawabetOperationsPage(value: unknown, view: 'list' | 'workflow', page: number) {
  const size = view === 'list' ? 10 : 10000;
  if (!record(value) || value.company !== 'thawabet' || value.page !== page || value.pageSize !== size ||
      !count(value.total) || !record(value.stats) || !Array.isArray(value.rows) ||
      !Array.isArray(value.staff) || !Array.isArray(value.categories)) return null;
  if (view === 'workflow' && (page !== 0 || value.total > size || value.rows.length !== value.total)) return null;
  if (view === 'list' && value.rows.length !== Math.min(size, Math.max(0, value.total - page * size))) return null;
  const {total, currentMonth, previousMonth} = value.stats;
  if (!count(total) || !count(currentMonth) || !count(previousMonth) || total < value.total) return null;
  const ids = new Set<number>();
  const fields = view === 'list' ? listFields : [...listFields, ...stageFields];
  const rows = [];
  for (const row of value.rows) {
    if (!record(row) || !count(row.id) || row.id === 0 || ids.has(row.id) ||
        !(row.name === null || typeof row.name === 'string') ||
        !(row.passport_no === null || typeof row.passport_no === 'string') ||
        fields.some(key => key in row && !scalar(row[key]))) return null;
    ids.add(row.id);
    rows.push(Object.fromEntries(fields.filter(key => key in row).map(key => [key, row[key]])));
  }
  const staff = [];
  for (const member of value.staff) {
    if (!record(member) || !(typeof member.id === 'string' || count(member.id)) ||
        typeof member.name !== 'string' || typeof member.username !== 'string') return null;
    staff.push({id: member.id, name: member.name, username: member.username});
  }
  const categories = [];
  for (const row of value.categories) {
    if (!record(row) || typeof row.trade !== 'string' || typeof row.type !== 'string' ||
        !(typeof row.rate === 'string' || typeof row.rate === 'number')) return null;
    categories.push({trade: row.trade, type: row.type, rate: row.rate});
  }
  return {company: 'thawabet', destinationReadOnly: true, page, pageSize: size, total: value.total, rows,
    stats: {total, currentMonth, previousMonth}, staff, categories};
}
