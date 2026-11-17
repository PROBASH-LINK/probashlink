/** Downsample the actual decoded signal; silence stays silent rather than showing invented peaks. */
export function audioWaveform(channels: readonly Float32Array[], barCount = 40): number[] {
  const count = Number.isFinite(barCount) ? Math.max(1, Math.min(80, Math.floor(barCount))) : 40;
  const length = Math.max(0, ...channels.map(channel => channel.length));
  if (!length) return Array<number>(count).fill(0);
  const levels = Array.from({length: count}, (_, index) => {
    const start = Math.floor(index * length / count);
    const end = Math.min(length, Math.max(start + 1, Math.floor((index + 1) * length / count)));
    let squareSum = 0, samples = 0;
    for (const channel of channels) {
      const stride = Math.max(1, Math.floor((end - start) / 256));
      for (let offset = start; offset < end && offset < channel.length; offset += stride) {
        const value = channel[offset];
        if (!Number.isFinite(value)) continue;
        squareSum += value * value;
        samples++;
      }
    }
    return samples ? Math.sqrt(squareSum / samples) : 0;
  });
  const peak = Math.max(...levels);
  return peak > 0 ? levels.map(level => Math.sqrt(level / peak)) : levels;
}
