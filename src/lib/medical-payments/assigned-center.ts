import 'server-only';
import {AccessError} from '@/lib/security/access';
import {isUuid} from '@/lib/security/policy';
import {ALISLAH_MEDICAL_CENTER_CATALOG, checkedMedicalClinicSnapshot, type MedicalClinicSnapshot} from './centers';

type CenterStore = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>;
};

export type MedicalCenterAssignment = {
  centerId: string;
  version: number;
  clinic: MedicalClinicSnapshot;
};

function assignment(value: unknown): MedicalCenterAssignment {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AccessError(503, 'MEDICAL_CENTER_UNAVAILABLE');
  }
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some(key => !['centerId', 'version', 'clinic'].includes(key)) ||
      typeof row.centerId !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/.test(row.centerId) ||
      typeof row.version !== 'number' || !Number.isSafeInteger(row.version) || row.version < 1) {
    throw new AccessError(503, 'MEDICAL_CENTER_UNAVAILABLE');
  }
  try {
    const clinic=checkedMedicalClinicSnapshot(row.clinic);
    const center=ALISLAH_MEDICAL_CENTER_CATALOG.find(item=>item.id===row.centerId);
    if(!center||center.clinic.code!==clinic.code)throw Error('INVALID_MEDICAL_CENTER_IDENTITY');
    // The stored name/address/version are historical facts; never replace them
    // with today's catalog values or allocate a new center while reading.
    return {centerId: row.centerId, version: row.version, clinic};
  } catch {
    throw new AccessError(503, 'MEDICAL_CENTER_UNAVAILABLE');
  }
}

/** Reads an existing assignment. Reading or printing must never allocate a turn. */
export async function assignedMedicalCenter(store: CenterStore, company: string, paymentId: string) {
  if (company !== 'alislah' || !isUuid(paymentId)) throw new AccessError(400, 'INVALID_PAYMENT_INPUT');
  const result = await store.rpc('app_medical_payment_center', {p_company: company, p_payment_id: paymentId});
  if (result.error) throw new AccessError(503, 'MEDICAL_CENTER_UNAVAILABLE');
  return assignment(result.data);
}

/** The service-only RPC additionally binds access to the currently claimed delivery lease. */
export async function deliveryMedicalCenter(store: CenterStore, paymentId: string, leaseToken: string, kind: 'slip' | 'receipt') {
  if (!isUuid(paymentId) || !isUuid(leaseToken) || !['slip', 'receipt'].includes(kind)) {
    throw new AccessError(503, 'MEDICAL_CENTER_UNAVAILABLE');
  }
  const result = await store.rpc('app_medical_delivery_center', {
    p_payment_id: paymentId, p_lease_token: leaseToken, p_kind: kind,
  });
  if (result.error) throw new AccessError(503, 'MEDICAL_CENTER_UNAVAILABLE');
  return assignment(result.data);
}
