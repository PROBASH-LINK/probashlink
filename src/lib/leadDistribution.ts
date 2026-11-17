import 'server-only';
import { AccessError } from '@/lib/security/access';

/** The source snapshot contained a self-importing API route here, not a distributor.
 * Activation requires a verified organization/staff mapping and transactional assignment.
 * Never fall back to country, a display name, or a browser-provided assignee.
 */
export async function distributeLead(_input: {
 name: string; mobile: string; city?: string; targetCountry?: string;
 trade?: string; source: string; notes?: string;
}): Promise<never> {
 throw new AccessError(503,'LEAD_ASSIGNMENT_MAPPING_REQUIRED');
}
