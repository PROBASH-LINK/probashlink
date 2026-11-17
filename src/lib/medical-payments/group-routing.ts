/** Owner-selected destination. Subject alone is never sufficient to send a file. */
export type MedicalCenterGroupRoute = Readonly<{
  company: 'alislah';
  centerId: string;
  medicalCode: string;
  requestedGroupName: string;
  groupId: string | null;
  enabled: boolean;
}>;

export const GULSHAN_MEDICAL_GROUP_ROUTE: MedicalCenterGroupRoute = Object.freeze({
  company: 'alislah',
  centerId: 'gulshan-s01',
  medicalCode: 'S01',
  requestedGroupName: '𝗚𝗨𝗟𝗦𝗛𝗔𝗡 𝗠𝗘𝗗𝗜𝗖𝗔𝗥𝗘- 𝗡𝗢 𝗔𝗗𝗩𝗔𝗡𝗖𝗘',
  // Resolve the unique existing WhatsApp group during the later authorized checks.
  groupId: null,
  enabled: false,
});

// The owner explicitly selected this PRIME-named group for Royal / GM55.
// Clinic identity comes from the assignment, never from words in a group subject.
export const ROYAL_MEDICAL_GROUP_ROUTE: MedicalCenterGroupRoute = Object.freeze({
  company: 'alislah',
  centerId: 'royal-gm55',
  medicalCode: 'GM55',
  requestedGroupName: '𝗣𝗥𝗜𝗠𝗘 𝗠𝗘𝗗𝗜𝗖𝗔𝗟 - 𝗡𝗢 𝗔𝗗𝗩𝗔𝗡𝗖𝗘',
  groupId: null,
  enabled: false,
});

/** Used for a later exact lookup, never as the durable group identity. */
export function normalizedMedicalGroupName(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
}

/** Future queue integration must freeze this destination with the assigned center. */
export function medicalCenterGroupDestination(
  route: MedicalCenterGroupRoute,
  assignment: {company: string; centerId: string; medicalCode: string},
) {
  if (!route.enabled || !route.groupId || !/^[0-9]{5,30}(?:-[0-9]{5,20})?@g\.us$/.test(route.groupId) ||
      route.company !== assignment.company || route.centerId !== assignment.centerId ||
      route.medicalCode !== assignment.medicalCode) {
    throw Error('MEDICAL_CENTER_GROUP_NOT_READY');
  }
  return Object.freeze({
    company: route.company, centerId: route.centerId, medicalCode: route.medicalCode,
    groupId: route.groupId, groupName: route.requestedGroupName,
  });
}
