const knownFailures = new Set([
  'INVALID_AUTH_EVENT', 'LOGIN_RECIPIENT_NOT_ALLOWED', 'NOTIFICATION_SERVER_NOT_CONFIGURED',
  'META_AUTH_NOT_CONFIGURED', 'META_TEMPLATE_UNAVAILABLE', 'META_AUTH_TEMPLATE_NOT_APPROVED',
  'META_AUTH_SEND_FAILED', 'META_AUTH_SEND_UNKNOWN',
]);

// Only fixed categories leave this boundary. Never serialize a provider exception,
// request body, OTP, phone number, or token to the logging system.
export function otpFailureCategory(error: unknown) {
  if (error instanceof Error && knownFailures.has(error.message)) return error.message;
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return 'OTP_PROVIDER_TIMEOUT';
  return 'OTP_PROVIDER_FAILED';
}
