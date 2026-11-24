import { partnerDistricts } from './partner-geography';
import { partnerAssignable, partnerEffectiveState, type PartnerProfile } from './partner-registry';
import { recommendPartnerRecruitment, type RecruitmentThresholds } from './partner-recruitment';

interface ReviewedDemand {
  openDemand: number;
  verifiedAssignmentFailures: number;
}

export function summarizePartnerCoverage(
  profiles: readonly PartnerProfile[],
  now = Date.now(),
  demandByDistrict: ReadonlyMap<string, ReviewedDemand> = new Map(),
  policy: RecruitmentThresholds = { targetSpareCapacity: 2, repeatedFailures: 3, highDemand: 5 },
) {
  return partnerDistricts.map((location) => {
    const applicants = profiles.filter((profile) => profile.coverageDistricts.includes(location.district));
    const active = applicants.filter((profile) => {
      const state = partnerEffectiveState(profile, now);
      return (
        (state === 'active' || state === 'unavailable') &&
        profile.verification.identity &&
        !!profile.partnerId &&
        profile.capabilities.length > 0
      );
    });
    const available = active.filter((profile) =>
      profile.capabilities.some((cap) => partnerAssignable(profile, cap, location.district, 1, now)),
    );
    // Capacity in each district is a projection. A shared institution must not
    // be counted twice when allocating across overlapping coverage areas.
    const remainingCapacity = available.reduce(
      (capacity, profile) =>
        capacity +
        Math.max(
          0,
          profile.availability.capacity - profile.tasks.filter((task) => task.status !== 'complete').length,
        ),
      0,
    );
    const pendingApplications = applicants.filter((profile) =>
      ['submitted', 'under_review', 'information_required', 'verified'].includes(
        partnerEffectiveState(profile, now),
      ),
    ).length;
    const demand = demandByDistrict.get(location.district);
    const recruitment = recommendPartnerRecruitment(
      {
        openDemand: demand?.openDemand ?? null,
        verifiedAssignmentFailures: demand?.verifiedAssignmentFailures ?? null,
        eligiblePartners: available.length,
        remainingCapacity,
      },
      policy,
    );
    return {
      ...location,
      activePartners: active.length,
      availablePartners: available.length,
      pendingApplications,
      remainingCapacity,
      coverage: active.length
        ? ('covered' as const)
        : pendingApplications
          ? ('pending' as const)
          : ('uncovered' as const),
      recruitment,
    };
  });
}
