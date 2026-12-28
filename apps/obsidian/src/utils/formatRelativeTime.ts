const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;

interface Age {
  value: number;
  unit: Intl.RelativeTimeFormatUnit;
  compactUnit: string;
}

function ageOf(ms: number, nowMs: number): Age | null {
  const diff = nowMs - ms;
  if (!Number.isFinite(diff) || diff < MINUTE) return null;
  if (diff < HOUR) return { value: Math.floor(diff / MINUTE), unit: "minute", compactUnit: "m" };
  if (diff < DAY) return { value: Math.floor(diff / HOUR), unit: "hour", compactUnit: "h" };
  if (diff < WEEK) return { value: Math.floor(diff / DAY), unit: "day", compactUnit: "d" };
  if (diff < MONTH) return { value: Math.floor(diff / WEEK), unit: "week", compactUnit: "w" };
  return { value: Math.floor(diff / MONTH), unit: "month", compactUnit: "mo" };
}

export function formatCompactRelativeTime(ms: number, nowMs: number = Date.now()): string {
  const age = ageOf(ms, nowMs);
  return age ? `${age.value}${age.compactUnit}` : "now";
}

export function formatRelativeTime(ms: number, nowMs: number = Date.now()): string {
  const age = ageOf(ms, nowMs);
  return age ? new Intl.RelativeTimeFormat("en").format(-age.value, age.unit) : "now";
}
