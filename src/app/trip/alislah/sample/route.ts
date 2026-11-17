import {sampleTripPage} from '@/lib/ksa-work/trip-page';
export const dynamic='force-dynamic';
export async function GET() { return sampleTripPage(); }
