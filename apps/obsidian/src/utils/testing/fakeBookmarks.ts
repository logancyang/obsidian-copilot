import { buildChatDeepLink } from "@/utils/chatDeepLink";
import type { getUrlBookmarks } from "@/utils/obsidianBookmarks";

type App = Parameters<typeof getUrlBookmarks>[0];

export interface FakeBookmark {
  type: string;
  url?: string;
  title?: string;
  path?: string;
  items?: FakeBookmark[];
}

interface EventRef {
  event: string;
  listener: () => void;
}

class FakeEvents {
  private readonly listeners = new Map<string, Set<() => void>>();

  on(event: string, listener: () => void): EventRef {
    const set = this.listeners.get(event) ?? new Set();
    set.add(listener);
    this.listeners.set(event, set);
    return { event, listener };
  }

  offref(ref: EventRef): void {
    this.listeners.get(ref.event)?.delete(ref.listener);
  }

  trigger(event: string): void {
    for (const listener of [...(this.listeners.get(event) ?? [])]) listener();
  }

  listenerCount(): number {
    return [...this.listeners.values()].reduce((count, set) => count + set.size, 0);
  }
}

export const FAKE_VAULT = "Notes";

export function chatBookmark(epoch: number): FakeBookmark {
  return { type: "url", url: buildChatDeepLink(FAKE_VAULT, `epoch:${epoch}`), title: "Chat" };
}

export function makeBookmarksApp(items: FakeBookmark[], epochs: Record<string, number> = {}) {
  const bookmarks = Object.assign(new FakeEvents(), {
    items,
    addItem: (item: FakeBookmark) => {
      bookmarks.items.push(item);
      bookmarks.trigger("changed");
    },
    removeItem: (item: FakeBookmark) => {
      bookmarks.items = bookmarks.items.filter((entry) => entry !== item);
      bookmarks.trigger("changed");
    },
  });
  const entry = { enabled: true, instance: bookmarks };
  const internalPlugins = Object.assign(new FakeEvents(), {
    getPluginById: (id: string) => (id === "bookmarks" ? entry : null),
    getEnabledPluginById: (id: string) =>
      id === "bookmarks" && entry.enabled ? entry.instance : null,
  });
  const app = {
    vault: { getName: () => FAKE_VAULT },
    metadataCache: {
      getCache: (path: string) =>
        path in epochs ? { frontmatter: { epoch: epochs[path] } } : null,
      on: () => ({}),
      offref: () => {},
    },
    internalPlugins,
  } as unknown as App;
  return {
    app,
    bookmarks,
    internalPlugins,
    setEnabled(enabled: boolean) {
      entry.enabled = enabled;
      internalPlugins.trigger("change");
    },
  };
}
