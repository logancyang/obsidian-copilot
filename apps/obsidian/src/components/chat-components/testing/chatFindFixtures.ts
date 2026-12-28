import type { ChatFind } from "@/hooks/useChatFind";

export function chatFind(overrides: Partial<ChatFind> = {}): ChatFind {
  return {
    open: true,
    focusRequest: 1,
    query: "quoted",
    setQuery: () => {},
    current: 2,
    total: 12,
    next: () => {},
    previous: () => {},
    close: () => {},
    revealMessageId: undefined,
    ...overrides,
  };
}
