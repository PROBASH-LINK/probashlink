const normalized = value => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
const lettersAndNumbers = value => normalized(value)
  .replace(/[০-৯]/gu, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
  .replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const absentReferences = new Set([
  'n/a', 'none', 'nil', 'pending', 'unknown', 'not applicable', 'not available', 'not provided', 'tbd',
  'নেই', 'প্রযোজ্য নয়', 'দেওয়া হয়নি', 'অপেক্ষমাণ',
].map(lettersAndNumbers));

/** A completeness check only. It has no connection to a licence issuer. */
export function hasApplicationReferenceValue(value) {
  if (typeof value !== 'string' || /[\p{Cf}\p{Cc}]/u.test(value)) return false;
  const core = lettersAndNumbers(value);
  return /[\p{L}\p{N}]/u.test(core) && !/^0+$/u.test(core) && !absentReferences.has(core);
}

export function hasVerificationReference(value) {
  return hasApplicationReferenceValue(value) && !['verified', 'approved', 'ok', 'yes', 'যাচাইকৃত', 'অনুমোদিত']
    .map(lettersAndNumbers).includes(lettersAndNumbers(value));
}

const identityFields = /** @type {const} */ (['name', 'person', 'address']);
/** @param {Partial<import('./agency-application').Organisation> | undefined} details */
function missingIdentityFields(details) {
  return identityFields.filter(field => !/[\p{L}\p{N}]/u.test(details?.[field] ?? ''));
}

/** @param {Partial<import('./agency-application').Organisation>} details */
export function applicationIdentityIssue(details) {
  return missingIdentityFields(details)[0];
}

/** @param {import('./agency-application').PartnerApplication} application */
export function applicationInformationRequired(application) {
  const missing = /** @type {import('./agency-application').ApplicationInformationField[]} */ (missingIdentityFields(application?.details));
  if (!hasApplicationReferenceValue(application?.details?.licence)) missing.push('licence');
  return missing;
}

/** @param {import('./agency-application').PartnerApplication} application */
export function applicationIdentity(application) {
  const { details } = application;
  const licence = hasApplicationReferenceValue(details.licence) ? normalized(details.licence)
    .replace(/[০-৯]/gu, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .replace(/[\s\p{Dash_Punctuation}]+/gu, '') : null;
  return {
    licence: licence ? details.type + ':' + licence : null,
    organisation: JSON.stringify([details.type, normalized(details.name), normalized(details.email)]),
  };
}
