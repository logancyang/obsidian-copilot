import {
  getUrlBookmarks,
  isBookmarksPluginDisabled,
  openBookmarksPluginSettings,
  subscribeToBookmarks,
} from "@/utils/obsidianBookmarks";
import { makeBookmarksApp } from "@/utils/testing/fakeBookmarks";
import type { App } from "obsidian";

interface FakeItem {
  type: string;
  url?: string;
  path?: string;
  query?: string;
  title?: string;
  ctime?: number;
  items?: FakeItem[];
}

function makeBookmarksInstance(items: FakeItem[] = []) {
  const instance = {
    items,
    addItem: jest.fn((item: FakeItem) => {
      instance.items.push(item);
    }),
    removeItem: jest.fn((item: FakeItem) => {
      const group = instance.items.find((entry) => entry.items?.includes(item));
      const list = group?.items ?? instance.items;
      list.splice(list.indexOf(item), 1);
    }),
  };
  return instance;
}

function appWithBookmarks(instance: unknown): App {
  return {
    internalPlugins: {
      getEnabledPluginById: (id: string) => (id === "bookmarks" ? instance : null),
    },
  } as unknown as App;
}

function requireUrlBookmarks(app: App) {
  const bookmarks = getUrlBookmarks(app);
  if (!bookmarks) throw new Error("Bookmarks are unavailable");
  return bookmarks;
}

const CHAT_URL = "obsidian://copilot-chat?vault=Notes&id=epoch%3A1000";
const ISSUE_1135 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";

describe("obsidianBookmarks", () => {
  describe("getUrlBookmarks()", () => {
    afterEach(() => jest.restoreAllMocks());

    it("reports a URL as bookmarked only when the Bookmarks pane holds a URL bookmark for it", () => {
      const bookmarks = requireUrlBookmarks(
        appWithBookmarks(makeBookmarksInstance([{ type: "url", url: CHAT_URL, title: "Plan" }]))
      );

      expect(bookmarks.has(CHAT_URL)).toBe(true);
      expect(bookmarks.has("obsidian://copilot-chat?vault=Notes&id=epoch%3A2000")).toBe(false);
    });

    it("adds a URL bookmark with the given title and creation time at the root of the Bookmarks pane", () => {
      jest.spyOn(Date, "now").mockReturnValue(1_760_000_000_000);
      const instance = makeBookmarksInstance();

      requireUrlBookmarks(appWithBookmarks(instance)).add(CHAT_URL, "Plan the launch");

      expect(instance.addItem).toHaveBeenCalledWith({
        type: "url",
        url: CHAT_URL,
        title: "Plan the launch",
        ctime: 1_760_000_000_000,
      });
      expect(instance.addItem.mock.calls[0]).toHaveLength(1);
    });

    it("removes the URL bookmark that points at the URL and leaves other bookmarks", () => {
      const other: FakeItem = { type: "url", url: "https://example.com", title: "Docs" };
      const chat: FakeItem = { type: "url", url: CHAT_URL, title: "Plan" };
      const instance = makeBookmarksInstance([other, chat]);

      requireUrlBookmarks(appWithBookmarks(instance)).remove(CHAT_URL);

      expect(instance.removeItem).toHaveBeenCalledWith(chat);
      expect(instance.items).toEqual([other]);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4829 finds and removes a chat bookmark the user moved into a bookmark group", () => {
      const chat: FakeItem = { type: "url", url: CHAT_URL, title: "Plan" };
      const group: FakeItem = { type: "group", title: "Chats", items: [chat] };
      const instance = makeBookmarksInstance([group]);
      const bookmarks = requireUrlBookmarks(appWithBookmarks(instance));

      expect(bookmarks.has(CHAT_URL)).toBe(true);
      bookmarks.remove(CHAT_URL);

      expect(instance.removeItem).toHaveBeenCalledWith(chat);
      expect(group.items).toEqual([]);
    });

    it(`lists every URL bookmark and the path of every bookmarked file, those inside bookmark groups included, and no folder or search bookmark (${ISSUE_1135})`, () => {
      const nested: FakeItem = { type: "url", url: "https://example.com", title: "Docs" };
      const bookmarks = requireUrlBookmarks(
        appWithBookmarks(
          makeBookmarksInstance([
            { type: "url", url: CHAT_URL, title: "Plan" },
            { type: "group", title: "Reading", items: [nested] },
            { type: "folder", path: "copilot/chats" },
            { type: "search", query: "plan" },
            { type: "file", path: "copilot/chats/plan.md" },
          ])
        )
      );

      expect([...bookmarks.targets()]).toEqual([
        CHAT_URL,
        "https://example.com",
        "copilot/chats/plan.md",
      ]);
    });

    it("removes nothing when no bookmark points at the URL", () => {
      const instance = makeBookmarksInstance([{ type: "url", url: "https://example.com" }]);

      requireUrlBookmarks(appWithBookmarks(instance)).remove(CHAT_URL);

      expect(instance.removeItem).not.toHaveBeenCalled();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/694 returns null when the Bookmarks core plugin is disabled", () => {
      expect(getUrlBookmarks(appWithBookmarks(null))).toBeNull();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/694 returns null when the Bookmarks plugin no longer has the expected shape", () => {
      expect(
        getUrlBookmarks(appWithBookmarks({ ...makeBookmarksInstance(), removeItem: undefined }))
      ).toBeNull();
      expect(
        getUrlBookmarks(appWithBookmarks({ ...makeBookmarksInstance(), items: null }))
      ).toBeNull();
      expect(getUrlBookmarks({} as App)).toBeNull();
    });
  });

  describe("subscribeToBookmarks()", () => {
    it(`calls back when a bookmark is added or removed and when a core plugin is turned on or off, until unsubscribed (${ISSUE_1135})`, () => {
      const { app, bookmarks, internalPlugins, setEnabled } = makeBookmarksApp([]);
      const onChange = jest.fn();

      const unsubscribe = subscribeToBookmarks(app, onChange);
      bookmarks.addItem({ type: "url", url: CHAT_URL });
      setEnabled(false);
      expect(onChange).toHaveBeenCalledTimes(2);

      unsubscribe();
      bookmarks.trigger("changed");
      internalPlugins.trigger("change");
      expect(onChange).toHaveBeenCalledTimes(2);
      expect(bookmarks.listenerCount() + internalPlugins.listenerCount()).toBe(0);
    });

    it(`subscribes to nothing and does not throw when Obsidian's plugin registry is missing or has another shape (${ISSUE_1135})`, () => {
      const onChange = jest.fn();

      expect(() => subscribeToBookmarks({} as App, onChange)()).not.toThrow();
      expect(() =>
        subscribeToBookmarks({ internalPlugins: { on: "change" } } as unknown as App, onChange)()
      ).not.toThrow();
    });
  });

  describe("isBookmarksPluginDisabled()", () => {
    function appWithPluginEntry(entry: unknown): App {
      return {
        internalPlugins: { getPluginById: (id: string) => (id === "bookmarks" ? entry : null) },
      } as unknown as App;
    }

    it("reports the Bookmarks core plugin as disabled only when Obsidian marks it turned off", () => {
      expect(isBookmarksPluginDisabled(appWithPluginEntry({ enabled: false }))).toBe(true);
      expect(isBookmarksPluginDisabled(appWithPluginEntry({ enabled: true }))).toBe(false);
    });

    it("reports nothing disabled when Obsidian's plugin registry is missing or has another shape", () => {
      expect(isBookmarksPluginDisabled({} as App)).toBe(false);
      expect(isBookmarksPluginDisabled(appWithPluginEntry(null))).toBe(false);
      expect(
        isBookmarksPluginDisabled({
          internalPlugins: { getPluginById: "bookmarks" },
        } as unknown as App)
      ).toBe(false);
    });
  });

  describe("openBookmarksPluginSettings()", () => {
    function settingsApp(pluginName: unknown) {
      const search = document.createElement("input");
      search.type = "search";
      const containerEl = document.createElement("div");
      containerEl.appendChild(search);
      const setting = { open: jest.fn(), openTabById: jest.fn(), activeTab: { containerEl } };
      const app = {
        setting,
        internalPlugins: {
          getPluginById: () => ({ enabled: false, instance: { name: pluginName } }),
        },
      } as unknown as App;
      return { app, setting, search };
    }

    it("opens Settings at Core plugins searched for the Bookmarks plugin's display name", () => {
      const { app, setting, search } = settingsApp("Lesezeichen");

      openBookmarksPluginSettings(app);

      expect(setting.open).toHaveBeenCalled();
      expect(setting.openTabById).toHaveBeenCalledWith("plugins");
      expect(search.value).toBe("Lesezeichen");
    });

    it("leaves the Core plugins search empty when the plugin has no display name", () => {
      const { app, search } = settingsApp(undefined);

      openBookmarksPluginSettings(app);

      expect(search.value).toBe("");
    });
  });
});
