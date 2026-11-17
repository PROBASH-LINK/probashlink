/** Authorization uses a verified DB mapping, never a display name or browser role. */
export function isMasterOwner(mapping: {legacy_table?: unknown; legacy_id?: unknown; verified_at?: unknown} | null, staff: {id?: unknown; role?: unknown} | null) {
  return mapping?.legacy_table === 'staff_list' && String(mapping.legacy_id) === '7' &&
    Boolean(mapping.verified_at) && String(staff?.id) === '7' && staff?.role === 'Admin';
}

/** A real Admin staff mapping is necessary but is never sufficient for delegated Master access. */
export function isVerifiedManagementAdmin(mapping:{legacy_table?:unknown;legacy_id?:unknown;verified_at?:unknown}|null,staff:{id?:unknown;role?:unknown}|null){
 return mapping?.legacy_table==='staff_list'&&Boolean(mapping.verified_at)&&/^[1-9]\d*$/.test(String(mapping.legacy_id))&&String(mapping.legacy_id)===String(staff?.id)&&staff?.role==='Admin';
}
