import {readTripFile} from '@/lib/ksa-work/trip-access';
import {unavailableTrip} from '@/lib/ksa-work/trip-page';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(request:Request,route:{params:Promise<{token:string;kind:string}>}) {
  const {token,kind}=await route.params;
  try { return await readTripFile(request,token,kind); }
  catch(error) { return unavailableTrip(error); }
}
