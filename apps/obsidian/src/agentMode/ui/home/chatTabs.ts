import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";

export type ChatTab = readonly string[];

export const CHAT_TABS_STORAGE_KEY = "copilot-chat-tabs";

type TabStorage = Pick<
  AgentChatViewProps["plugin"]["app"],
  "loadLocalStorage" | "saveLocalStorage"
>;

const NO_TABS: readonly ChatTab[] = Object.freeze([]);

function readTabs(stored: unknown): readonly ChatTab[] {
  if (!Array.isArray(stored)) return NO_TABS;
  const tabs = stored
    .map((tab: unknown) =>
      Array.isArray(tab)
        ? tab.filter((id): id is string => typeof id === "string" && id !== "")
        : []
    )
    .filter((tab) => tab.length > 0);
  return tabs.length > 0 ? tabs : NO_TABS;
}

export function findChatTab(tabs: readonly ChatTab[], chatIds: readonly string[]): number {
  return tabs.findIndex((tab) => tab.some((id) => chatIds.includes(id)));
}

export class ChatTabStore {
  private tabs: readonly ChatTab[];
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage: TabStorage) {
    this.tabs = readTabs(storage.loadLocalStorage(CHAT_TABS_STORAGE_KEY));
  }

  getTabs = (): readonly ChatTab[] => this.tabs;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  open(chatIds: readonly string[]): void {
    if (chatIds.length === 0) return;
    if (findChatTab(this.tabs, chatIds) >= 0) this.update(chatIds);
    else this.set([...this.tabs, [...chatIds]]);
  }

  update(chatIds: readonly string[]): void {
    const index = findChatTab(this.tabs, chatIds);
    if (index < 0) return;
    const tab = this.tabs[index];
    const added = chatIds.filter((id) => !tab.includes(id));
    if (added.length === 0) return;
    this.set(this.tabs.map((existing, i) => (i === index ? [...existing, ...added] : existing)));
  }

  close(chatIds: readonly string[]): void {
    const index = findChatTab(this.tabs, chatIds);
    if (index >= 0) this.set(this.tabs.filter((_, i) => i !== index));
  }

  retain(isKnown: (chatId: string) => boolean): void {
    const kept = this.tabs.filter((tab) => tab.some(isKnown));
    if (kept.length !== this.tabs.length) this.set(kept);
  }

  private set(tabs: readonly ChatTab[]): void {
    this.tabs = tabs.length > 0 ? tabs : NO_TABS;
    this.storage.saveLocalStorage(CHAT_TABS_STORAGE_KEY, this.tabs);
    this.listeners.forEach((listener) => listener());
  }
}

const stores = new WeakMap<TabStorage, ChatTabStore>();

export function chatTabStoreFor(app: TabStorage): ChatTabStore {
  let store = stores.get(app);
  if (!store) {
    store = new ChatTabStore(app);
    stores.set(app, store);
  }
  return store;
}
