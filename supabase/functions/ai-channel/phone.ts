export function normalizePhone(rawPhone: string): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/\D/g, '');

  // Legacy staff rows may store BD mobile numbers without the leading zero.
  if (/^1[3-9][0-9]{8}$/.test(digits)) return '880' + digits;

  if (digits.startsWith('01') && digits.length === 11) return '88' + digits;
  if (digits.startsWith('8801') && digits.length === 13) return digits;
  if (digits.startsWith('05') && digits.length === 10) return '966' + digits.slice(1);
  if (digits.startsWith('5') && digits.length === 9) return '966' + digits;
  if (digits.startsWith('9665') && digits.length === 12) return digits;

  return digits;
}

// ১. মেটা ওয়েবহুক ভেরিফিকেশন (GET)






