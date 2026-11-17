import {readPickupPhotoContext} from '@/lib/ksa-work/pickup-photo-context';
import {renderPickupPhotoPage} from '@/lib/ksa-work/pickup-photo-page';
import {tripFailure,validTripToken} from '@/lib/ksa-work/trip-access';
import {unavailableTrip} from '@/lib/ksa-work/trip-page';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request, route: {params: Promise<{token: string}>}) {
  const {token} = await route.params;
  const language=new URL(request.url).searchParams.get('lang')==='en'?'en':'bn';
  if (token === 'sample') return renderPickupPhotoPage({passengerName:language==='bn'?'রাফি হাসান':'Rafi Hasan',passportNumber:'DEMO-P001',representative:'নমুনা প্রতিনিধি',canUpload:false,uploaded:false,received:false,arrivalAt:null,groupStatus:null},null,language);
  try {
    if (!validTripToken(token)) throw tripFailure();
    const context = await readPickupPhotoContext(request,token);
    if (!context || !context.available) throw tripFailure();
    return renderPickupPhotoPage(context,token,language);
  } catch (error) { return unavailableTrip(error); }
}
