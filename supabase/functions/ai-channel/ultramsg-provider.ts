// Shared server/Edge adapter. Never import credentials into a browser component.
export type UltraConfig = { instance: string; token: string };
export type UltraMessage = { text: string; media?: { type: 'image' | 'document'; source: string; filename?: string } };
export async function sendUltraMessage(config: UltraConfig, phone: string, payload: UltraMessage, signal = AbortSignal.timeout(15000), transport: typeof fetch = fetch) {
  if (!/^instance[0-9]+$/.test(config.instance) || !config.token) throw Error('ULTRAMSG_NOT_CONFIGURED');
  if (!/^[1-9][0-9]{7,14}$/.test(phone) || !payload.text || payload.text.length > (payload.media ? 1024 : 4096)) throw Error('INVALID_ULTRAMSG_MESSAGE');
  const type = payload.media?.type || 'chat';
  const body = new URLSearchParams({ token: config.token, to: phone });
  if (payload.media) {
    body.set(type, payload.media.source.startsWith('data:') ? payload.media.source.slice(payload.media.source.indexOf(',') + 1) : payload.media.source);
    body.set('caption', payload.text);
    if (type === 'document') body.set('filename', payload.media.filename || 'document.pdf');
  } else body.set('body', payload.text);
  // One POST only. A timeout or malformed response never triggers another provider.
  const response = await transport(`https://api.ultramsg.com/${config.instance}/messages/${type}`, {
    method: 'POST', body, signal, redirect: 'error', cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'AL-ISLAH-Server/1.0' },
  });
  if (!response.ok) throw Error('ULTRAMSG_SEND_REJECTED');
  const result = await response.json();
  if (![true, 'true'].includes(result.sent) || !/^[0-9]+$/.test(String(result.id || ''))) throw Error('ULTRAMSG_SEND_UNKNOWN');
  return { provider: 'ultramsg' as const, providerId: `ultramsg:${result.id}`, state: 'accepted' as const };
}






