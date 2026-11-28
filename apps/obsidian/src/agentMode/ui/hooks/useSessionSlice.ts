import type { LiveChatClient, LiveChatState } from "@/agentMode/session/types";
import { EMPTY_SESSION_STATE, type LiveChatId } from "@copilot/protocol/session";
import { createContext, useCallback, useContext, useRef, useSyncExternalStore } from "react";

export const SessionClientContext = createContext<LiveChatClient | null>(null);

function useLiveChatSnapshot<T>(liveChatId: LiveChatId, select: (state: LiveChatState) => T): T {
  const client = useContext(SessionClientContext);
  if (!client) throw new Error("useSessionSlice needs a SessionClientContext provider above it.");
  const subscribe = useCallback(
    (onChange: () => void) => {
      const release = client.watch(liveChatId);
      const unsubscribe = client.subscribe(onChange);
      return () => {
        unsubscribe();
        release();
      };
    },
    [client, liveChatId]
  );
  // React reads a snapshot more than once before it subscribes and needs the same value each time, so a chat not yet held is asked for once. https://github.com/Brevilabs/obsidian-copilot-private/issues/611
  const firstRead = useRef<{ liveChatId: LiveChatId; state: LiveChatState } | null>(null);
  const getSnapshot = () => {
    const held = client.getState(liveChatId);
    if (held) return select(held);
    if (firstRead.current?.liveChatId !== liveChatId) {
      firstRead.current = { liveChatId, state: readOnce(client, liveChatId) };
    }
    return select(firstRead.current.state);
  };
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function useSessionSlice<K extends keyof LiveChatState>(
  liveChatId: LiveChatId,
  key: K
): LiveChatState[K] {
  return useLiveChatSnapshot(liveChatId, (state) => state[key]);
}

export function useLiveChatState(liveChatId: LiveChatId): LiveChatState {
  return useLiveChatSnapshot(liveChatId, (state) => state);
}

// React renders before it subscribes, and an in-process host answers a subscribe before returning, so asking once here keeps a newly shown chat's first frame from painting empty. https://github.com/Brevilabs/obsidian-copilot-private/issues/609
function readOnce(client: LiveChatClient, liveChatId: LiveChatId): LiveChatState {
  const release = client.watch(liveChatId);
  const state = client.getState(liveChatId);
  release();
  return state ?? EMPTY_SESSION_STATE;
}
