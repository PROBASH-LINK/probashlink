/** In-app alerts are mandatory. Browser/OS audio permissions still apply. */
let context: AudioContext | null = null;
let lastPlayed = 0;
function audioContext() {
  if (!context || context.state === 'closed') context = new AudioContext();
  return context;
}
export function unlockChatAudio() {
  try { void audioContext().resume().catch(() => {}); } catch { /* No supported audio device. */ }
}
export function playChatAlert() {
  try {
    const audio = audioContext();
    if (audio.state !== 'running' || Date.now() - lastPlayed < 1200) return;
    lastPlayed = Date.now();
    const tone = audio.createOscillator(), gain = audio.createGain();
    tone.connect(gain); gain.connect(audio.destination);
    tone.frequency.setValueAtTime(660, audio.currentTime);
    tone.frequency.setValueAtTime(880, audio.currentTime + .12);
    gain.gain.setValueAtTime(.06, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .3);
    tone.start(); tone.stop(audio.currentTime + .3);
    tone.onended = () => { tone.disconnect(); gain.disconnect(); };
  } catch { /* Keep the visible unread badge if browser audio is unavailable. */ }
}
export type AlertConversation = {id: string | null; unread_count?: number};
export function incomingUnread(previous: Map<string, number> | null, rows: AlertConversation[]) {
  return previous !== null && rows.some(row => row.id && (row.unread_count || 0) > (previous.get(row.id) || 0));
}
export type UnreadRow = {id: string; unread: number; lastAt: string};
export type UnreadTotal = {owner: string; total: number; rows?: UnreadRow[]};
/**
 * True when the same reader gained unread Central messages: the total grew, an inquiry already shown has more
 * unread, or a newer inquiry with unread messages appeared. A first load and a changed account, scope or filter
 * are a new baseline and stay silent, as does reading a chat.
 */
export function unreadTotalIncreased(previous: UnreadTotal | null, next: UnreadTotal) {
  if (previous === null || previous.owner !== next.owner) return false;
  if (next.total > previous.total) return true;
  const before = new Map((previous.rows || []).map(row => [row.id, row]));
  const newest = (previous.rows || []).reduce((max, row) => (row.lastAt > max ? row.lastAt : max), '');
  return (next.rows || []).some(row => {
    const seen = before.get(row.id);
    return seen ? row.unread > seen.unread : row.unread > 0 && row.lastAt > newest;
  });
}
