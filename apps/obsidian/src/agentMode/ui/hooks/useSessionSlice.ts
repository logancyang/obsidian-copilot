import type {
  LiveChatClient,
  LiveChatCommand,
  LiveChatCommandResult,
  LiveChatState,
  LiveHostState,
} from "@/agentMode/session/types";
import { logWarn } from "@/logger";
import type { CommandResult, HostCommand } from "@copilot/protocol/commands";
import { EMPTY_HOST_STATE } from "@copilot/protocol/host";
import { EMPTY_SESSION_STATE, type LiveChatId } from "@copilot/protocol/session";
import { EMPTY_CLIENT_VIEW, type ClientView } from "@copilot/protocol/view";
import { createContext, useCallback, useContext, useRef, useSyncExternalStore } from "react";

export const SessionClientContext = createContext<LiveChatClient | null>(null);

export function useSessionSlice<K extends keyof LiveChatState>(
  liveChatId: LiveChatId,
  key: K
): LiveChatState[K] {
  return useLiveChatFeed("useSessionSlice", liveChatId, (state) => state[key]);
}

export function useLiveChatState(liveChatId: LiveChatId): LiveChatState {
  return useLiveChatFeed("useLiveChatState", liveChatId, (state) => state);
}

export function useHostSlice<K extends keyof LiveHostState>(key: K): LiveHostState[K] {
  const client = useSessionClient("useHostSlice");
  const watch = useCallback(() => client.watchHost(), [client]);
  const read = () => client.getHostState();
  return useFeedSlice<LiveHostState, LiveHostState[K]>(
    client,
    watch,
    read,
    EMPTY_HOST_STATE,
    (state) => state[key]
  );
}

export function useClientView(): ClientView {
  const client = useSessionClient("useClientView");
  const watch = useCallback(() => client.watchView(), [client]);
  const read = () => client.getView();
  return useFeedSlice(client, watch, read, EMPTY_CLIENT_VIEW, (view) => view);
}

export function useViewReader(): () => ClientView {
  const client = useSessionClient("useViewReader");
  return useCallback(() => client.getView() ?? EMPTY_CLIENT_VIEW, [client]);
}

export function useHostCommand(): (command: HostCommand) => Promise<CommandResult> {
  const client = useSessionClient("useHostCommand");
  return useCallback(
    async (command) => {
      const result = await client.hostCommand(command);
      if (!result.ok) {
        logWarn(`[AgentMode] ${command.name} refused (${result.code}): ${result.message}`);
      }
      return result;
    },
    [client]
  );
}

export function useChatCommand(
  liveChatId: LiveChatId
): (command: LiveChatCommand) => Promise<LiveChatCommandResult> {
  const client = useSessionClient("useChatCommand");
  return useCallback(
    async (command) => {
      const result = await client.command(liveChatId, command);
      if (!result.ok) {
        logWarn(`[AgentMode] ${command.name} refused (${result.code}): ${result.message}`);
      }
      return result;
    },
    [client, liveChatId]
  );
}

function useLiveChatFeed<T>(
  hook: string,
  liveChatId: LiveChatId,
  select: (state: LiveChatState) => T
): T {
  const client = useSessionClient(hook);
  const watch = useCallback(() => client.watch(liveChatId), [client, liveChatId]);
  const read = () => client.getState(liveChatId);
  return useFeedSlice(client, watch, read, EMPTY_SESSION_STATE, select);
}

function useSessionClient(hook: string): LiveChatClient {
  const client = useContext(SessionClientContext);
  if (!client) throw new Error(`${hook} needs a SessionClientContext provider above it.`);
  return client;
}

function useFeedSlice<S, T>(
  client: LiveChatClient,
  watch: () => () => void,
  read: () => S | null,
  empty: S,
  select: (state: S) => T
): T {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const release = watch();
      const unsubscribe = client.subscribe(onChange);
      return () => {
        unsubscribe();
        release();
      };
    },
    [client, watch]
  );
  // React reads a snapshot more than once before it subscribes and needs the same value each time, so a feed not yet held is asked for once. https://github.com/Brevilabs/obsidian-copilot-private/issues/611
  const firstRead = useRef<{ watch: () => () => void; state: S } | null>(null);
  const getSnapshot = () => {
    const held = read();
    if (held) return select(held);
    if (firstRead.current?.watch !== watch) {
      firstRead.current = { watch, state: readOnce(watch, read) ?? empty };
    }
    return select(firstRead.current.state);
  };
  return useSyncExternalStore(subscribe, getSnapshot);
}

// React renders before it subscribes, and an in-process host answers a subscribe before returning, so asking once here keeps a newly shown feed's first frame from painting empty. https://github.com/Brevilabs/obsidian-copilot-private/issues/609
function readOnce<S>(watch: () => () => void, read: () => S | null): S | null {
  const release = watch();
  const state = read();
  release();
  return state;
}
