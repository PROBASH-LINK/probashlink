import 'server-only';
import { passportReaderService } from '@/lib/passport-reader/server';
import { AccessError } from '@/lib/security/access';
import { previewRuntime } from '@/lib/security/preview-write-policy';
import { tripHost, validTripToken } from './trip-access';

export type PickupGroupStatus = 'pending' | 'sending' | 'accepted' | 'unknown' | 'failed';
export type PickupPhotoContext = {
  available: true;
  canUpload: boolean;
  uploaded: boolean;
  received: boolean;
  groupStatus: PickupGroupStatus | null;
  arrivalAt: string;
  passengerName: string;
  passportNumber: string | null;
  representative: string;
};

export async function readPickupPhotoContext(request: Request, token: string): Promise<PickupPhotoContext | null> {
  if (!validTripToken(token) || new URL(request.url).origin !== tripHost ||
      process.env.VERCEL_ENV === 'preview' || previewRuntime(process.env)) return null;
  const { data, error } = await passportReaderService().rpc('alislah_pickup_photo_context', { p_token: token });
  if (error) throw new AccessError(503, 'PICKUP_UNAVAILABLE');
  if (!data || data.available !== true) return null;
  const statuses: Array<PickupGroupStatus | null> = [null, 'pending', 'sending', 'accepted', 'unknown', 'failed'];
  if (typeof data.canUpload !== 'boolean' || typeof data.uploaded !== 'boolean' || typeof data.received !== 'boolean' ||
      !statuses.includes(data.groupStatus) || typeof data.arrivalAt !== 'string' ||
      typeof data.passengerName !== 'string' || typeof data.representative !== 'string') throw new AccessError(503, 'PICKUP_UNAVAILABLE');
  return { available: true, canUpload: data.canUpload, uploaded: data.uploaded, received: data.received,
    groupStatus: data.groupStatus, arrivalAt: data.arrivalAt, passengerName: data.passengerName,
    passportNumber: typeof data.passportNumber === 'string' ? data.passportNumber.trim().slice(0, 240) || null : null,
    representative: data.representative };
}
