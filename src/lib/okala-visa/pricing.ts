// Optional OKALA group metadata, not a payment or ledger amount.
const digits = '০১২৩৪৫৬৭৮৯';
const pricePattern = /^([0-9]{1,12})(?:\.([0-9]{1,2}))?$/;
/** Existing nonempty values, including zero and legacy values, are already set. */
export function okalaPriceHasBeenSet(value: unknown): boolean {
 return value !== null && value !== undefined && (typeof value !== 'string' || value.trim() !== '');
}
export function normalizeOkalaUnitPrice(value: unknown): string | null {
 if (value === null || value === undefined) return null;
 if (typeof value !== 'string') throw Error('INVALID_OKALA_PRICE');
 const text = value.trim().replace(/[০-৯]/g, digit => String(digits.indexOf(digit)));
 if (!text) return null;
 const match = pricePattern.exec(text);
 if (!match) throw Error('INVALID_OKALA_PRICE');
 return `${match[1].replace(/^0+(?=\d)/, '')}.${(match[2] ?? '').padEnd(2, '0')}`;
}
export function okalaChargeableCount(capacity: number, zeroVisaCount = 0): number {
 if (!Number.isInteger(capacity) || capacity < 1 || capacity > 24 || !Number.isInteger(zeroVisaCount) || zeroVisaCount < 0 || zeroVisaCount > capacity) throw Error('INVALID_OKALA_ZERO_COUNT');
 return capacity - zeroVisaCount;
}
export function okalaTotalMinorUnits(canonical: string, capacity: number, zeroVisaCount = 0): number {
 if (normalizeOkalaUnitPrice(canonical) !== canonical || !Number.isInteger(capacity) || capacity < 1 || capacity > 24) throw Error('INVALID_OKALA_PRICE');
 const [whole, fraction] = canonical.split('.');
 const minor = Number(whole) * 100 + Number(fraction);
 const total = minor * okalaChargeableCount(capacity, zeroVisaCount);
 if (!Number.isSafeInteger(total)) throw Error('INVALID_OKALA_PRICE');
 return total;
}
// This optional group amount does not reserve seats or create a payment.
export function okalaSavedTotalMinorUnits(price: unknown, capacity: number, zeroVisaCount = 0): number | null {
 okalaChargeableCount(capacity, zeroVisaCount);
 const canonical = normalizeOkalaUnitPrice(price);
 return canonical === null ? null : okalaTotalMinorUnits(canonical, capacity, zeroVisaCount);
}
export function formatOkalaMoney(minorUnits: number, bn: boolean): string {
 if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) throw Error('INVALID_OKALA_PRICE');
 const locale = bn ? 'bn-BD' : 'en-BD';
 const whole = new Intl.NumberFormat(locale, {maximumFractionDigits: 0}).format(Math.floor(minorUnits / 100));
 const fraction = String(minorUnits % 100).padStart(2, '0');
 return `${whole}.${bn ? fraction.replace(/[0-9]/g, digit => digits[Number(digit)]) : fraction}`;
}
