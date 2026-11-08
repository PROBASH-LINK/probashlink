/** Authorization uses a verified DB mapping, never a display name or browser role. */
export function isMasterOwner(mapping: {legacy_table?: unknown; legacy_id?: unknown; verified_at?: unknown} | null, staff: {id?: unknown; role?: unknown} | null) {
  return mapping?.legacy_table === 'staff_list' && String(mapping.legacy_id) === '7' &&
    Boolean(mapping.verified_at) && String(staff?.id) === '7' && staff?.role === 'Admin';
}
