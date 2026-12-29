export function formatContextWindow(context?: number): string {
  if (!context) return "";
  if (context >= 1_000_000) return `${(context / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (context >= 1_000) return `${Math.round(context / 1_000)}K`;
  return String(context);
}

const TOKENS_PER_UNIT: Record<string, number> = { "": 1, k: 1_000, m: 1_000_000 };
const SMALLEST_CONTEXT_WINDOW = 1_000;

// Returns undefined for a blank field and null for text that is no usable size. "128" is refused
// because it almost certainly means 128k. https://github.com/logancyang/obsidian-copilot/issues/5014
export function parseContextWindow(text: string): number | undefined | null {
  const compact = text.replace(/[\s,_]/g, "").toLowerCase();
  if (!compact) return undefined;
  const match = /^(\d+(?:\.\d+)?)([km]?)$/.exec(compact);
  if (!match) return null;
  const tokens = Math.round(Number(match[1]) * TOKENS_PER_UNIT[match[2]]);
  return tokens >= SMALLEST_CONTEXT_WINDOW ? tokens : null;
}

export function formatReleaseDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
}
