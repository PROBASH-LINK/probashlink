// Keep all channels off until their individual deployment approval.
export function officialMetaChannelEnabled(env: (name: string) => string | undefined, channel: string) {
  return ['whatsapp', 'messenger', 'comment', 'call'].includes(channel) &&
    (env('OFFICIAL_META_ENABLED_CHANNELS')?.split(',').includes(channel) ?? false);
}
