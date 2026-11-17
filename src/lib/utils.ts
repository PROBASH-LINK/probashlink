/** Explicit business date without changing the meaning of a UTC instant. */
export function bangladeshDateKey(instant: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
}
