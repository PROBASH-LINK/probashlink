const DAY_MS = 86_400_000;
const FIRST_DAYS = 58;
const EXTRA_DAYS = 28;

function calendarTime(value: string | null | undefined): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : null;
}

function dayAt(time: number): string | null {
  const value = new Date(time).toISOString();
  return /^\d{4}-\d{2}-\d{2}T/.test(value) ? value.slice(0, 10) : null;
}

function dhakaToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)?.value).join('-');
}

/** Final validity is 58 calendar days followed by a further 28 calendar days. */
export function medicalExpiry(medicalDate: string | null | undefined): string | null {
  const start = calendarTime(medicalDate);
  return start === null ? null : dayAt(start + (FIRST_DAYS + EXTRA_DAYS) * DAY_MS);
}

export function medicalValidity(medicalDate: string | null | undefined, today = dhakaToday()): {
  expiryDate: string;
  firstEndDate: string;
  firstDays: number;
  extraDays: number;
  expired: boolean;
} | null {
  const start = calendarTime(medicalDate), current = calendarTime(today);
  const expiryDate = medicalExpiry(medicalDate);
  if (start === null || current === null || expiryDate === null) return null;
  const elapsed = Math.max(0, (current - start) / DAY_MS);
  return {
    expiryDate,
    firstEndDate: dayAt(start + FIRST_DAYS * DAY_MS)!,
    firstDays: Math.max(0, FIRST_DAYS - elapsed),
    extraDays: Math.max(0, FIRST_DAYS + EXTRA_DAYS - Math.max(FIRST_DAYS, elapsed)),
    expired: today > expiryDate,
  };
}
