import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { buildChatDeepLink } from "@/utils/chatDeepLink";
import { parseChatTimestamp } from "@/utils/chatHistoryUtils";
import { getUrlBookmarks, subscribeToBookmarks } from "@/utils/obsidianBookmarks";
import { useEffect, useMemo, useState } from "react";

type App = AgentChatViewProps["plugin"]["app"];

const NONE: ReadonlySet<string> = Object.freeze(new Set<string>());

function readBookmarkTargets(app: App): ReadonlySet<string> {
  return getUrlBookmarks(app)?.targets() ?? NONE;
}

export function bookmarkedChatIds(
  app: App,
  items: readonly ChatHistoryItem[],
  targets: ReadonlySet<string> = readBookmarkTargets(app)
): ReadonlySet<string> {
  if (targets.size === 0) return NONE;
  const vault = app.vault.getName();
  const ids = new Set<string>();
  for (const item of items) {
    const epoch = parseChatTimestamp(app.metadataCache.getCache(item.id)?.frontmatter?.epoch);
    if (
      epoch &&
      (targets.has(item.id) || targets.has(buildChatDeepLink(vault, `epoch:${epoch}`)))
    ) {
      ids.add(item.id);
    }
  }
  return ids.size === 0 ? NONE : ids;
}

export function useBookmarkedChatIds(
  app: App,
  items: readonly ChatHistoryItem[]
): ReadonlySet<string> {
  const [targets, setTargets] = useState(() => readBookmarkTargets(app));
  useEffect(() => subscribeToBookmarks(app, () => setTargets(readBookmarkTargets(app))), [app]);
  return useMemo(() => bookmarkedChatIds(app, items, targets), [app, items, targets]);
}
