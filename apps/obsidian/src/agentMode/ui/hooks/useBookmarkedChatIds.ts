import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { buildChatDeepLink } from "@/utils/chatDeepLink";
import { parseChatTimestamp } from "@/utils/chatHistoryUtils";
import { getUrlBookmarks, subscribeToBookmarks } from "@/utils/obsidianBookmarks";
import { useEffect, useMemo, useState } from "react";

type App = AgentChatViewProps["plugin"]["app"];

const NONE: ReadonlySet<string> = Object.freeze(new Set<string>());

function readBookmarkedUrls(app: App): ReadonlySet<string> {
  return getUrlBookmarks(app)?.urls() ?? NONE;
}

export function useBookmarkedChatIds(
  app: App,
  items: readonly ChatHistoryItem[]
): ReadonlySet<string> {
  const [urls, setUrls] = useState(() => readBookmarkedUrls(app));
  useEffect(() => subscribeToBookmarks(app, () => setUrls(readBookmarkedUrls(app))), [app]);
  return useMemo(() => {
    if (urls.size === 0) return NONE;
    const vault = app.vault.getName();
    const ids = new Set<string>();
    for (const item of items) {
      const epoch = parseChatTimestamp(app.metadataCache.getCache(item.id)?.frontmatter?.epoch);
      if (epoch && urls.has(buildChatDeepLink(vault, `epoch:${epoch}`))) ids.add(item.id);
    }
    return ids.size === 0 ? NONE : ids;
  }, [app, items, urls]);
}
