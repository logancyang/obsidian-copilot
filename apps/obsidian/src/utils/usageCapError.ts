import { USAGE_DASHBOARD_URL } from "@/constants";

interface CapErrorFields {
  type?: string;
  dashboard_url?: string;
  credits_hint?: string;
  message?: string;
  cap_window?: string;
  reset_at?: number;
}

const CAP_WINDOW_LABELS: Record<string, string> = { "5h": "5-hour", weekly: "weekly" };

const CAP_TYPE = "token_limit_error";
const MAX_SEARCH_DEPTH = 6;

// An agent reports the provider's JSON body inside a plain-text message, one line per copy of it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1051
function parseEmbeddedJson(text: string): unknown {
  for (const line of text.split("\n")) {
    const start = line.indexOf("{");
    if (start < 0) continue;
    try {
      return JSON.parse(line.slice(start));
    } catch {
      continue;
    }
  }
  return null;
}

function findCapFields(
  value: unknown,
  depth = 0,
  seen = new Set<unknown>()
): CapErrorFields | null {
  if (typeof value === "string" && value.includes(CAP_TYPE) && depth <= MAX_SEARCH_DEPTH) {
    return findCapFields(parseEmbeddedJson(value), depth + 1, seen);
  }
  if (!value || typeof value !== "object" || depth > MAX_SEARCH_DEPTH || seen.has(value)) {
    return null;
  }
  seen.add(value);

  const obj = value as Record<string, unknown>;
  const isCap =
    obj.type === CAP_TYPE ||
    typeof obj.dashboard_url === "string" ||
    typeof obj.credits_hint === "string";
  if (isCap) {
    return {
      type: typeof obj.type === "string" ? obj.type : undefined,
      dashboard_url: typeof obj.dashboard_url === "string" ? obj.dashboard_url : undefined,
      credits_hint: typeof obj.credits_hint === "string" ? obj.credits_hint : undefined,
      message: typeof obj.message === "string" ? obj.message : undefined,
      cap_window: typeof obj.cap_window === "string" ? obj.cap_window : undefined,
      reset_at:
        typeof obj.reset_at === "number" && Number.isFinite(obj.reset_at)
          ? obj.reset_at
          : undefined,
    };
  }

  for (const child of Object.values(obj)) {
    const found = findCapFields(child, depth + 1, seen);
    if (found) return found;
  }
  return null;
}

function formatResetTime(resetAtSeconds: number, now: Date): string {
  // The server's reset lands a second before the window boundary, which would read as 11:59 for a noon reset.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1051
  const reset = new Date(Math.round(resetAtSeconds / 60) * 60_000);
  const time = { hour: "numeric", minute: "2-digit" } as const;
  return reset.toDateString() === now.toDateString()
    ? reset.toLocaleTimeString([], time)
    : reset.toLocaleString([], { weekday: "short", ...time });
}

export function formatUsageCapError(error: unknown, now: Date = new Date()): string | null {
  const fields = findCapFields(error);
  if (!fields) return null;
  const url = fields.dashboard_url || USAGE_DASHBOARD_URL;
  const windowLabel = fields.cap_window ? CAP_WINDOW_LABELS[fields.cap_window] : undefined;
  const reached = `You've reached your ${windowLabel ? `${windowLabel} ` : ""}usage cap.`;
  const resets =
    fields.reset_at === undefined ? "" : ` It resets at ${formatResetTime(fields.reset_at, now)}.`;
  return (
    `${reached}${resets} To keep going beyond your plan's limit, ` +
    `purchase credits on your usage dashboard: ${url}`
  );
}
