import 'server-only';
import { AccessError } from '@/lib/security/access';
import { requireMasterOwner } from '@/lib/security/master-owner';

// Local applications have no tenant allocation. Review stays with the original
// Master until there is an approved mapping for delegated reviewers.
export const canReviewLocalApplications = (master: { masterStaffId: string }) =>
  master.masterStaffId === '7';

export async function requireAgencyApplicationReviewer() {
  // The route verifies loopback and Origin itself. Resolve the reviewer's
  // organisation from the verified browser session, without a caller header.
  const master = await requireMasterOwner();
  if (!canReviewLocalApplications(master)) throw new AccessError(403, 'REVIEW_ACCESS_DENIED');
  return master;
}
