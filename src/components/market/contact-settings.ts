/** Safe to serialize to the public review. Provider identifiers never belong here. */
export type PublicContact = {
  number: string;
  display: string;
  accountLabel: string;
};

export function projectPublicContact(
  publicNumber: string | undefined,
  display: string | undefined,
  accountLabel: string | undefined,
  providerIdentifiers: (string | undefined)[],
): PublicContact | null {
  const number = publicNumber?.trim().replace(/^\+/, '');
  if (!number || !/^[1-9]\d{6,14}$/.test(number) || providerIdentifiers.some(id => id?.trim() === number)) return null;
  const formatted = display?.trim();
  // Changing only the number must never leave the previous number on the screen.
  const displayMatches = formatted && /^\+[\d ()-]+$/.test(formatted) && formatted.replace(/\D/g, '') === number;
  return { number, display: displayMatches ? formatted : '+' + number, accountLabel: accountLabel?.trim() || '' };
}
