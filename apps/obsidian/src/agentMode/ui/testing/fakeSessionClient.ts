import type { LiveChatClient, LiveChatMessage, LiveChatState } from "@/agentMode/session/types";
import { SessionClient } from "@copilot/protocol/client";
import type { ClientFrame } from "@copilot/protocol/frames";
import { EMPTY_SESSION_STATE, type SessionOp } from "@copilot/protocol/session";

export interface FakeSessionClient {
  client: LiveChatClient;
  setState(liveChatId: string, state: Partial<LiveChatState>): void;
  watchedLiveChats(): string[];
}

function opsFor(next: Partial<LiveChatState>): SessionOp<LiveChatMessage>[] {
  return (Object.keys(next) as (keyof LiveChatState)[]).map((key) =>
    key === "transcript"
      ? { type: "transcript", op: { type: "replaceAll", messages: next.transcript! } }
      : ({ type: "slice", key, value: next[key] } as SessionOp<LiveChatMessage>)
  );
}

export function fakeSessionClient(
  states: Record<string, Partial<LiveChatState>> = {}
): FakeSessionClient {
  const current = new Map<string, { state: LiveChatState; seq: number }>(
    Object.entries(states).map(([liveChatId, state]) => [
      liveChatId,
      { state: { ...EMPTY_SESSION_STATE, ...state }, seq: 0 },
    ])
  );
  const watched = new Set<string>();
  const entry = (liveChatId: string) => {
    if (!current.has(liveChatId)) current.set(liveChatId, { state: EMPTY_SESSION_STATE, seq: 0 });
    return current.get(liveChatId)!;
  };
  const answer = (frame: ClientFrame): void => {
    if (frame.type === "subscribe") {
      watched.add(frame.liveChatId);
      const { state, seq } = entry(frame.liveChatId);
      client.receive({ type: "snapshot", liveChatId: frame.liveChatId, seq, state });
    } else if (frame.type === "unsubscribe") {
      watched.delete(frame.liveChatId);
    }
  };
  const client = new SessionClient<LiveChatMessage>(answer);
  return {
    client,
    setState(liveChatId, next) {
      const held = entry(liveChatId);
      const ops = opsFor(next);
      const from = held.seq + 1;
      held.state = { ...held.state, ...next };
      held.seq += ops.length;
      if (watched.has(liveChatId)) client.receive({ type: "ops", liveChatId, from, ops });
    },
    watchedLiveChats: () => [...watched],
  };
}
