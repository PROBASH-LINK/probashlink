/** Immutable per-entry data consumed by the referral slip and medical receipt. */
export type MedicalClinicSnapshot = Readonly<{
  nameEn: string;
  nameBn: string;
  code: string;
  addressEn: string;
  addressBn: string;
  landmarkEn?: string;
  landmarkBn?: string;
}>;

export type MedicalCenterCatalogEntry = Readonly<{
  id: string;
  company: 'alislah';
  clinic: MedicalClinicSnapshot;
  confirmation: 'existing' | 'translated_from_owner_image' | 'owner_supplied';
}>;

// Preserve the existing referral details exactly for historical assignments.
export const PRIME_MEDICAL_CLINIC: MedicalClinicSnapshot = Object.freeze({
  nameEn: 'PRIME DIAGNOSTIC LIMITED',
  nameBn: 'প্রাইম ডায়াগনস্টিক লিমিটেড',
  code: 'SM75',
  addressEn: '5TH FLOOR, RUPAYAN FPAB TOWER, CULVERT ROAD, PURANA PALTAN, DHAKA 1000',
  addressBn: '৫ম তলা, রূপায়ণ এফপিএবি টাওয়ার, কালভার্ট রোড, পুরানা পল্টন, ঢাকা ১০০০',
  landmarkEn: 'BESIDE PALTAN TOWER',
  landmarkBn: 'পল্টন টাওয়ারের পাশে',
});

// The owner supplied the Bengali address/code and Lift-04. English transliteration
// is display translation of that text; catalog presence does not enable allocation.
export const GULSHAN_MEDICAL_CLINIC: MedicalClinicSnapshot = Object.freeze({
  nameEn: 'GULSHAN MEDICARE',
  nameBn: 'গুলশান মেডিকেয়ার',
  code: 'S01',
  addressEn: '4TH FLOOR, LOTUS KAMAL TOWER TWO, ROAD 23, GULSHAN-1',
  addressBn: 'চারতলা, লোটাস কামাল টাওয়ার টু, রোড নাম্বার ২৩, গুলশান-১',
  landmarkEn: 'LIFT-04',
  landmarkBn: 'লিফট-০৪',
});

// Only the clinic name/location from the owner image and explicitly supplied
// GM55 code are used. Promotional text and unrelated poster content are excluded.
export const ROYAL_MEDICAL_CLINIC: MedicalClinicSnapshot = Object.freeze({
  nameEn: 'ROYAL DIAGNOSTIC & MEDICAL CENTRE',
  nameBn: 'রয়্যাল ডায়াগনস্টিক অ্যান্ড মেডিকেল সেন্টার',
  code: 'GM55',
  addressEn: 'KAR SELECTION BUILDING, 86/1 INNER CIRCULAR (VIP) ROAD, 3RD FLOOR, NAYAPALTAN, DHAKA-1000',
  addressBn: 'কার সিলেকশন বিল্ডিং, ৮৬/১ ইনার সার্কুলার (ভিআইপি) রোড, ৩য় তলা, নয়াপল্টন, ঢাকা-১০০০',
  landmarkEn: 'OPPOSITE BNP OFFICE',
  landmarkBn: 'বি.এন.পি কার্যালয়ের বিপরীতে',
});

/** Preparation catalog only: no rotation switch or allocator. */
export const ALISLAH_MEDICAL_CENTER_CATALOG: readonly MedicalCenterCatalogEntry[] = Object.freeze([
  Object.freeze({id: 'prime-sm75', company: 'alislah', clinic: PRIME_MEDICAL_CLINIC, confirmation: 'existing'}),
  Object.freeze({id: 'gulshan-s01', company: 'alislah', clinic: GULSHAN_MEDICAL_CLINIC, confirmation: 'translated_from_owner_image'}),
  Object.freeze({id: 'royal-gm55', company: 'alislah', clinic: ROYAL_MEDICAL_CLINIC, confirmation: 'owner_supplied'}),
]);

export function isMedicalCenterId(value: unknown): value is string {
  return typeof value === 'string' && ALISLAH_MEDICAL_CENTER_CATALOG.some(center => center.id === value);
}

const fields = new Set(['nameEn', 'nameBn', 'code', 'addressEn', 'addressBn', 'landmarkEn', 'landmarkBn']);
function validText(value: unknown, limit: number, multiline = false): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= limit && value === value.trim() &&
    !(multiline ? /[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u : /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u).test(value);
}

/** Parse a saved RPC snapshot; never infer or silently fall back to another clinic. */
export function checkedMedicalClinicSnapshot(value: unknown): MedicalClinicSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('INVALID_MEDICAL_CLINIC_SNAPSHOT');
  const clinic = value as Record<string, unknown>;
  if (Object.keys(clinic).some(key => !fields.has(key)) ||
      !validText(clinic.nameEn, 160) || !validText(clinic.nameBn, 160) || !validText(clinic.code, 20) ||
      !validText(clinic.addressEn, 500, true) || !validText(clinic.addressBn, 500, true) ||
      ('landmarkEn' in clinic && !validText(clinic.landmarkEn, 160)) ||
      ('landmarkBn' in clinic && !validText(clinic.landmarkBn, 160))) throw Error('INVALID_MEDICAL_CLINIC_SNAPSHOT');
  return Object.freeze({
    nameEn: clinic.nameEn, nameBn: clinic.nameBn, code: clinic.code,
    addressEn: clinic.addressEn, addressBn: clinic.addressBn,
    ...(typeof clinic.landmarkEn === 'string' ? {landmarkEn: clinic.landmarkEn} : {}),
    ...(typeof clinic.landmarkBn === 'string' ? {landmarkBn: clinic.landmarkBn} : {}),
  });
}
