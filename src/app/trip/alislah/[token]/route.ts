import {tripContext} from '@/lib/ksa-work/trip-access';
import {renderTrip,unavailableTrip} from '@/lib/ksa-work/trip-page';
export const dynamic='force-dynamic';
export async function GET(request:Request,route:{params:Promise<{token:string}>}) {
  const {token}=await route.params;
  try { return renderTrip(await tripContext(request,token),token,{language:new URL(request.url).searchParams.get('lang')==='bn'?'bn':'en'}); }
  catch(error) { return unavailableTrip(error); }
}
