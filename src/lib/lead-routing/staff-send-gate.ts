/** Only the explicitly enabled Vercel production release may submit a routed reply. */
export function staffSendEnabled(env: NodeJS.ProcessEnv) {
  const mode = env.PROBASHLINK_ROUTED_REPLY_MODE;
  return env.NODE_ENV === 'production' &&
    env.VERCEL_ENV === 'production' &&
    env.APP_ENV !== 'isolated' &&
    !env.ROUTING_FIXTURE_DATABASE &&
    env.UPGRADE_PREVIEW !== 'true' &&
    env.LEAD_ROUTING_STAFF_INBOX_ENABLED === 'true' &&
    (mode === 'smoke' || mode === 'enabled' || (mode === undefined && env.PROBASHLINK_COMMUNICATION_MODE === 'central'));
}
