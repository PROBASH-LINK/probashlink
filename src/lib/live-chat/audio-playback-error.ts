/** Inspect only the player's existing authenticated source after an actual failure.
 * Keep diagnostics local: no audio bytes, URLs, account details or telemetry are returned.
 */
export async function audioPlaybackError(source: string, code: number, signal: AbortSignal, transport: typeof fetch = fetch) {
  const native = `AUDIO_${[1, 2, 3, 4].includes(code) ? code : 'UNKNOWN'}`;
  if (!source.startsWith('/') || source.startsWith('//') || source.includes('\\')) return native;
  try {
    const response = await transport(source, {
      credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: {Range: 'bytes=0-255'}, signal,
    });
    const mime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    await response.body?.cancel();
    // Do not echo arbitrary response text, signed URLs or provider errors into the UI.
    const format = /^(audio\/(ogg|webm|mpeg|mp4|aac|wav|x-wav)|application\/json)$/.test(mime) ? ` · ${mime}` : '';
    return `${native} · HTTP_${response.status}${format}`;
  } catch {
    return signal.aborted ? native : `${native} · REQUEST_FAILED`;
  }
}
