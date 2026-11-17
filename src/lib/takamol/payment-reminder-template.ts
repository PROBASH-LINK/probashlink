import manifest from './template-manifest.json';

export const paymentReminderTemplateName = 'alislah_takamol_payment_reminder';
/** A prepared template is not provider approval. Release only the reviewed
 * approved definition; the delivery adapter also checks Meta immediately
 * before every send. */
export function paymentReminderTemplateReady() {
  const definition = manifest[paymentReminderTemplateName];
  return definition.status === 'APPROVED'
    && definition.language === 'bn'
    && definition.category === 'UTILITY'
    && /^[a-f0-9]{64}$/.test(definition.componentsSha256);
}
