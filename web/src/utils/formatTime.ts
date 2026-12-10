/** Formats a clock as m:ss, or s.t with tenths below ten seconds; '∞' when unlimited. */
export function formatTime(ms: number, unlimited = false): string {
  if (unlimited) return '∞'
  const totalSecs = Math.max(0, Math.floor(ms / 1000))
  const mins = Math.floor(totalSecs / 60)
  const secs = totalSecs % 60
  if (mins === 0 && totalSecs < 10 && ms > 0) {
    const tenths = Math.floor((ms % 1000) / 100)
    return `${secs}.${tenths}`
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`
}
