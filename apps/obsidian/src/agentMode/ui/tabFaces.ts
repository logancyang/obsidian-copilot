import type { LiveChatTab } from "@/agentMode/session/types";
import type React from "react";
import { createContext } from "react";

export type TabDot = "waiting" | "done" | "error";

export interface TabFaceLook {
  size: "xs" | "s";
  running: boolean;
  className: string;
}

export type DrawTabFace = (tab: LiveChatTab, look: TabFaceLook) => React.ReactNode;

export interface TabFace {
  useDrawFace(): DrawTabFace;
  dot: (tab: LiveChatTab, active: boolean) => TabDot | null;
}

const DOT_URGENCY: readonly TabDot[] = ["error", "done", "waiting"];

// A chat's dot says why it wants the user: orange while it waits on the user, green once it is done while the user was elsewhere.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/948
export function agentTabDot(tab: Pick<LiveChatTab, "status" | "needsAttention">): TabDot | null {
  const { status } = tab;
  if (status === "running") return null;
  if (!tab.needsAttention) return status === "error" ? "error" : null;
  return status === "awaiting_permission" ? "waiting" : "done";
}

// A dotted chat moved into the "…" menu would go unseen, so the menu's button carries the most urgent of their dots.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/948
export function overflowDot(dots: readonly (TabDot | null)[]): TabDot | null {
  return dots.reduce<TabDot | null>(
    (urgent, dot) =>
      dot && (!urgent || DOT_URGENCY.indexOf(dot) > DOT_URGENCY.indexOf(urgent)) ? dot : urgent,
    null
  );
}

const NO_FACE: DrawTabFace = () => null;

export const AGENT_TAB_FACE: TabFace = Object.freeze({
  useDrawFace: () => NO_FACE,
  dot: agentTabDot,
});

export const TabFaceContext = createContext<TabFace>(AGENT_TAB_FACE);
