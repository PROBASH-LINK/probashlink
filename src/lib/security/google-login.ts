/** Google identifies the user; existing server-side memberships alone grant workspace access. */
export function googleLoginRollout(env: Record<string, string | undefined>, preview: boolean) {
  return env.GOOGLE_AUTH_ENABLED === 'true' && !preview && env.APP_ENV !== 'isolated' && env.UPGRADE_PREVIEW !== 'true';
}
/** Provider identity creation and approved application membership are separate. */
export function googleProviderReady(settings: unknown, requirePrecreatedAccount: boolean) {
  if (!settings || typeof settings !== 'object') return false;
  const value = settings as {external?: {google?: unknown}; disable_signup?: unknown};
  return value.external?.google === true && (!requirePrecreatedAccount || value.disable_signup === true);
}
export function oauthCallbackCode(url: string): string | null {
  const query = new URL(url).searchParams;
  if (query.has('error') || query.getAll('code').length !== 1) return null;
  const code = query.get('code');
  return code && code.length <= 2048 && !/[\s\u0000-\u001f]/.test(code) ? code : null;
}
/** Provider connectivity failure does not establish that a password is wrong. */
export function passwordSignInError(error: {name?:string;status?:number;code?:string}): 'AUTH_UNAVAILABLE'|'INVALID_LOGIN' {
 // A gateway 401 (for example an invalid API key) has not verified the password.
 // Only the provider's explicit credential rejection can make this claim.
 return error.code === 'invalid_credentials' && [400, 401].includes(error.status ?? 0)
  ? 'INVALID_LOGIN' : 'AUTH_UNAVAILABLE';
}
export function loginError(code: string): string {
  const messages: Record<string, string> = {
    AUTH_NOT_CONFIGURED: 'Sign-in is temporarily unavailable. Please try again shortly.',
    AUTH_UNAVAILABLE: 'Sign-in is temporarily unavailable. Please check your connection and try again.',
    INVALID_LOGIN: 'The email address or password is incorrect. Please try again.',
    PREVIEW_OWNER_REQUIRED: 'This account cannot access this preview. Please use an approved account.',
    ACCESS_MAPPING_REQUIRED: 'Your account does not have workspace access. Please contact your administrator.',
    ACCESS_MAPPING_NOT_READY: 'We could not check your workspace access. Please try again.',
    MAPPING_NOT_READY: 'Your workspace access is not ready. Please contact your administrator.',
    ORGANIZATION_SELECTION_REQUIRED: 'Your workspace access needs review. Please contact your administrator.',
    SIGN_IN_REQUIRED: 'Please sign in again to continue.',
    ACCESS_DENIED: 'Workspace access is unavailable for this account. Please contact your administrator.',
    ACCOUNT_SETUP_REQUIRED: 'Set your password to finish your account setup.',
    INVALID_PHONE: 'Enter your registered WhatsApp number, including the country code.',
    WHATSAPP_UNAVAILABLE: 'We could not send a code. Please try again or sign in with email.',
    WHATSAPP_CODE_INVALID: 'This code is invalid or has expired. Please request a new code.',
    GOOGLE_UNAVAILABLE: 'Google sign-in is not available yet. Please sign in with email.',
    GOOGLE_FAILED: 'Google sign-in was not completed. Please try again or use your email and password.',
    GOOGLE_ACCOUNT_NOT_REGISTERED: 'Use the Google email registered to your active staff account. Contact your administrator if you need access.',
    FOUNDER_ACCOUNT_REQUIRED: 'Grand Master requires the authorized Founder account. Sign out of this browser session and select the Founder account in Google.',
    FOUNDER_MEMBERSHIP_REQUIRED: 'Your Google identity was verified. Grand Master requires an active, verified Central management membership and Master access. Ask your Central administrator to verify your account’s access.',
    RECOVERY_FAILED: 'We could not send the reset link. Please try again shortly.',
    RECOVERY_PREVIEW: 'Password reset emails cannot be sent from this preview.',
  };
  return messages[code] || 'We could not complete sign-in. Please try again.';
}
