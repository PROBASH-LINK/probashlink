export const FLIGHT_TICKET_BUCKET = 'alislah-flight-tickets';
export const FLIGHT_TICKET_LIMIT = 10 * 1024 * 1024;
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const keyPattern = new RegExp('^(?:passport:[1-9][0-9]{0,15}|processing:' + uuid + ')$');

export function validFlightKey(key: unknown): key is string {
  return typeof key === 'string' && keyPattern.test(key);
}

export function flightTicketFolder(key: string) {
  if (!validFlightKey(key)) throw Error('INVALID_FLIGHT_KEY');
  return 'alislah/' + key.replace(':', '/');
}

export function validFlightFileName(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && value.length > 4 && value.length <= 200 &&
    /\.pdf$/i.test(value) && !/[\\/\u0000-\u001f\u007f]/u.test(value);
}

type FlightZone = 'Dhaka' | 'Riyadh';

export function flightTimeInput(iso: string | null, zone: FlightZone = 'Dhaka') {
  if (!iso || !Number.isFinite(Date.parse(iso))) return '';
  const offsetHours = zone === 'Dhaka' ? 6 : 3;
  return new Date(Date.parse(iso) + offsetHours * 60 * 60 * 1000).toISOString().slice(0, 16);
}

export function flightTimeIso(local: string, zone: FlightZone = 'Dhaka') {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local)) throw Error('INVALID_FLIGHT_TIME');
  const instant = Date.parse(local + (zone === 'Dhaka' ? ':00+06:00' : ':00+03:00'));
  if (!Number.isFinite(instant) || flightTimeInput(new Date(instant).toISOString(), zone) !== local) throw Error('INVALID_FLIGHT_TIME');
  return new Date(instant).toISOString();
}

export function validAirport(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && value.length >= 2 && value.length <= 120 &&
    !/[\u0000-\u001f\u007f]/u.test(value);
}

export function receiptReminderLocal(arrivalAt: string | null) {
  if (!arrivalAt || !Number.isFinite(Date.parse(arrivalAt))) return '';
  const reminderAt = new Date(Date.parse(arrivalAt) + 3 * 60 * 60 * 1000);
  return flightTimeInput(reminderAt.toISOString(), 'Riyadh').replace('T',' ');
}
