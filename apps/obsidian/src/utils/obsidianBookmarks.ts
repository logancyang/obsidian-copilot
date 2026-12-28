import { openCorePluginSettings } from "@/settings/openSettings";
import { callMethod, isRecord, readProperty } from "@/utils/obsidianInternals";
import type { App } from "obsidian";

export interface UrlBookmarks {
  has(url: string): boolean;
  add(url: string, title: string): void;
  remove(url: string): void;
}

function getBookmarksPlugin(app: App, lookup: "getPluginById" | "getEnabledPluginById"): unknown {
  return callMethod(readProperty(app, "internalPlugins"), lookup, "bookmarks");
}

function findUrlBookmark(items: unknown, url: string): unknown {
  if (!Array.isArray(items)) return undefined;
  for (const item of items) {
    const type = readProperty(item, "type");
    if (type === "url" && readProperty(item, "url") === url) return item;
    const nested = type === "group" ? findUrlBookmark(readProperty(item, "items"), url) : undefined;
    if (nested !== undefined) return nested;
  }
  return undefined;
}

export function getUrlBookmarks(app: App): UrlBookmarks | null {
  const instance = getBookmarksPlugin(app, "getEnabledPluginById");
  // The Bookmarks core plugin has no public API, so a changed shape must hide bookmarking rather than throw.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/694
  if (
    !isRecord(instance) ||
    typeof instance.addItem !== "function" ||
    typeof instance.removeItem !== "function" ||
    !Array.isArray(instance.items)
  ) {
    return null;
  }
  // Obsidian 1.16 dropped urlBookmarkLookup, so search the saved bookmark list that every version keeps.
  // https://github.com/logancyang/obsidian-copilot/issues/4829
  const findBookmark = (url: string) => findUrlBookmark(instance.items, url);
  return {
    has: (url) => findBookmark(url) !== undefined,
    add: (url, title) => {
      callMethod(instance, "addItem", { type: "url", url, title, ctime: Date.now() });
    },
    remove: (url) => {
      const item = findBookmark(url);
      if (item) callMethod(instance, "removeItem", item);
    },
  };
}

export function isBookmarksPluginDisabled(app: App): boolean {
  return readProperty(getBookmarksPlugin(app, "getPluginById"), "enabled") === false;
}

export function openBookmarksPluginSettings(app: App): void {
  const name = readProperty(
    readProperty(getBookmarksPlugin(app, "getPluginById"), "instance"),
    "name"
  );
  openCorePluginSettings(app, typeof name === "string" ? name : "");
}
