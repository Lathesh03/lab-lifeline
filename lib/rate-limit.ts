export const HINTS_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;

export function countRecentHints(timestamps: string[], now: Date): number {
  const cutoff = now.getTime() - HOUR_MS;
  return timestamps.filter((stamp) => {
    const time = Date.parse(stamp);
    return Number.isFinite(time) && time > cutoff;
  }).length;
}

export function isOverHintLimit(timestamps: string[], now: Date): boolean {
  return countRecentHints(timestamps, now) >= HINTS_PER_HOUR;
}
