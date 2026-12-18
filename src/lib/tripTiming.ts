/** End at the actual stop time, not when delivery forms or retries finish. */
export function tripDurationSeconds(startedAt: number, stoppedAt: number): number {
  if (!Number.isFinite(startedAt) || !Number.isFinite(stoppedAt)) {
    throw new Error('Geçersiz sefer zamanı.');
  }
  return Math.max(1, Math.floor((stoppedAt - startedAt) / 1000));
}
