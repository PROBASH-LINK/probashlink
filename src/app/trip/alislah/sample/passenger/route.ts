import { renderTrip } from '@/lib/ksa-work/trip-page';
import type { TripContext } from '@/lib/ksa-work/trip-access';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const language = new URL(request.url).searchParams.get('lang') === 'bn' ? 'bn' : 'en';
  const bengali = language === 'bn';
  const sample: TripContext = {
    role: 'passenger',
    accessScope: 'trip',
    ticketFileToken: null,
    key: 'sample',
    assignmentVersion: 1,
    passengerName: bengali ? 'রাফি হাসান' : 'Rafi Hasan',
    passportNumber: 'DEMO-P001',
    representative: bengali ? 'সামি' : 'Sami',
    representativePhone: '+12025550123',
    departureAirport: bengali ? 'ঢাকা (DAC)' : 'Dhaka (DAC)',
    arrivalAirport: bengali ? 'জেদ্দা (JED)' : 'Jeddah (JED)',
    flightAt: '2026-12-15T04:00:00Z',
    arrivalAt: '2026-12-15T11:00:00Z',
    received: false,
    due: 8600,
    documents: [
      { kind: 'ticket', mime: 'application/pdf' },
      { kind: 'passport', mime: 'application/pdf' },
      { kind: 'visa', mime: 'application/pdf' },
      { kind: 'ec', mime: 'application/pdf' },
    ],
  };
  return renderTrip(sample, 'sample', { language, sample: true });
}
