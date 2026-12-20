import type { MessageModelAttribution } from "@/agentMode/session/types";

export function formatModelAttribution(attribution: MessageModelAttribution | null | undefined) {
  if (!attribution?.displayName) return null;
  return attribution.effort
    ? `${attribution.displayName} · ${attribution.effort}`
    : attribution.displayName;
}
