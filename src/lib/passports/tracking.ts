export type TrackingRow = {id: number | string; [field: string]: unknown};

const status = (value: unknown) => typeof value === 'string' ? value.split('|')[0].trim().toUpperCase() : '';
const present = (value: unknown) => typeof value === 'string' && value.trim() !== '' && value.trim().toLowerCase() !== 'null';
const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;

export function visaCopyStatus(row: Record<string, unknown>) {
  if (present(row.visa_pdf) || present(row.visa_copy)) return 'recorded';
  return ['visa_pdf', 'visa_copy'].every(field => Object.hasOwn(row, field) &&
    (row[field] === null || typeof row[field] === 'string')) ? 'pending' : 'unavailable';
}

export function passportTracking(row: TrackingRow, workspaceCountry: string) {
  const passport = status(row.status);
  const delivered = passport === 'DELIVERED' || row.is_delivered === true;
  const submission = status(row.visa_submission_status);
  const visa = ['VISA ISSUED', 'ISSUED'].includes(passport) || status(row.visa_status) === 'DONE' || submission === 'ISSUE VISA'
    ? 'issued'
    : ['VISA REQUESTED', 'PROCESSING'].includes(passport) || submission === 'SEND TO OFFICE' ? 'processing' : null;
  const medicalValue = status(row.medical_status);
  const medical = medicalValue === 'FIT' ? 'fit' : medicalValue === 'UNFIT' ? 'unfit'
    : ['PENDING', 'IN-PROGRESS', 'UNDER REVIEW'].includes(medicalValue) ||
      (['ACTIVE', 'PENDING'].includes(passport) && (row.medical_status === null || row.medical_status === '')) ? 'pending' : null;
  const country = row.country ?? workspaceCountry;
  const iqama = country === 'Saudi Arabia' && (row.iqama_no === null || typeof row.iqama_no === 'string')
    ? present(row.iqama_no) ? 'recorded' : delivered ? 'pending' : null
    : null;
  const officePassportPending = visa === 'issued' && !delivered && row.is_pp_received === false;
  const flightDate = date(row.flight_date);
  return {
    id: row.id,
    reference: typeof row.unique_id === 'string' && /^\d{1,16}$/.test(row.unique_id) ? row.unique_id : String(row.id),
    staff: typeof row.staff === 'string' ? row.staff.trim() : '',
    passport: typeof row.status === 'string' ? row.status : '',
    visa,
    medical,
    iqama,
    flightDate,
    visaDate: date(row.visa_issued_date),
    medicalDate: date(row.medical_date),
    officePassportPending,
    pending: visa === 'processing' || officePassportPending || medical === 'pending' || medical === 'unfit' || iqama === 'pending',
  };
}

/** Exact matching mirrors the normal AL ISLAH staff passport list. */
export function matchesTrackingAssignment(row: TrackingRow, country: string, staff: readonly string[]) {
  return row.country === country && typeof row.staff === 'string' && staff.includes(row.staff);
}

export function flightTrackingState(passenger?: {received: boolean; iqamaIssued: boolean; left: boolean}) {
  return {
    completed: passenger?.received === true,
    receiptPending: passenger?.received === false && passenger.left === false,
    iqamaPending: passenger?.received === true && passenger.iqamaIssued === false && passenger.left === false,
  };
}
