/** A stalled play request or buffering event must leave a recoverable control.
 * The caller owns attempt identity and decides whether the timeout is current. */
export const AUDIO_PLAYBACK_WAIT_MS = 20_000;

export class AudioPlaybackDeadline {
  private timer: ReturnType<typeof setTimeout> | null = null;

  arm(expire: () => void) {
    // Repeated waiting events do not extend one stalled playback phase.
    if (this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      expire();
    }, AUDIO_PLAYBACK_WAIT_MS);
  }

  clear() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
