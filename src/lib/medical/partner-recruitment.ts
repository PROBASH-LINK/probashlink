export interface DistrictCapacityEvidence {
  openDemand: number | null;
  eligiblePartners: number;
  remainingCapacity: number;
  verifiedAssignmentFailures: number | null;
}

export interface RecruitmentThresholds {
  targetSpareCapacity: number;
  repeatedFailures: number;
  highDemand: number;
}

export function recommendPartnerRecruitment(
  district: DistrictCapacityEvidence,
  policy: RecruitmentThresholds,
) {
  const { openDemand, eligiblePartners, remainingCapacity, verifiedAssignmentFailures } = district;
  const counts = [openDemand, eligiblePartners, remainingCapacity, verifiedAssignmentFailures];
  if (
    counts.some((value) => value !== null && (!Number.isSafeInteger(value) || value < 0)) ||
    Object.values(policy).some((value) => !Number.isSafeInteger(value) || value < 1)
  )
    return 'review_missing_evidence';
  if (!eligiblePartners) return 'no_eligible_partner';
  if (verifiedAssignmentFailures !== null && verifiedAssignmentFailures >= policy.repeatedFailures)
    return 'repeated_assignment_failures';
  if (openDemand === null || verifiedAssignmentFailures === null) return 'review_missing_evidence';
  if (remainingCapacity < openDemand) return 'capacity_gap';
  if (remainingCapacity - openDemand < policy.targetSpareCapacity) {
    return openDemand >= policy.highDemand ? 'high_demand' : 'monitor';
  }
  return 'pause_recruitment';
}

export interface PartnerEscalation {
  taskId: string;
  orderId: string;
  expectedAssignmentRevision: number;
  reason: 'confirmation_deadline' | 'license_expired' | 'availability_changed' | 'customer_complaint';
  reviewBy: string;
}
