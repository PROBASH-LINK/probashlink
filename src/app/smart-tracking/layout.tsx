import { redirect } from 'next/navigation';
import { requirePermission } from '@/lib/security/access';

export const dynamic = 'force-dynamic';
export default async function TrackingLayout({ children }: { children: React.ReactNode }) {
  try {
    const actor = await requirePermission('portal.management');
    if (actor.membership.portal !== 'management') throw Error('ACCESS_DENIED');
  } catch {
    redirect('/login?next=/smart-tracking');
  }
  return children;
}
