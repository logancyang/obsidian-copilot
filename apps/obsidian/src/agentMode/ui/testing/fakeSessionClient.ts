import type {
  LiveChatClient,
  LiveChatCommand,
  LiveChatCommandResult,
  LiveChatMessage,
  LiveChatState,
  LiveChatTab,
  LiveHostState,
} from "@/agentMode/session/types";
import { SessionClient } from "@copilot/protocol/client";
import type { CommandResult, HostCommand } from "@copilot/protocol/commands";
import type { ClientFrame } from "@copilot/protocol/frames";
import { EMPTY_HOST_STATE, type HostOp } from "@copilot/protocol/host";
import { EMPTY_SESSION_STATE, type SessionOp } from "@copilot/protocol/session";
import { EMPTY_CLIENT_VIEW, type ClientView, type ViewOp } from "@copilot/protocol/view";

export interface SentCommand {
  liveChatId: string;
  command: LiveChatCommand;
}

export type CommandScript = (sent: SentCommand) => LiveChatCommandResult | null;

export interface FakeSessionClient {
  client: LiveChatClient;
  commands: SentCommand[];
  hostCommands: HostCommand[];
  answerCommands(script: CommandScript): void;
  answerHostCommands(script: (command: HostCommand) => CommandResult<never>): void;
  settleCommand(index: number, result: LiveChatCommandResult): void;
  setState(liveChatId: string, state: Partial<LiveChatState>): void;
  setHostState(state: Partial<LiveHostState>): void;
  setView(view: Partial<ClientView>): void;
  watchedLiveChats(): string[];
  watchesHost(): boolean;
}

function opsFor(next: Partial<LiveChatState>): SessionOp<LiveChatMessage>[] {
  return (Object.keys(next) as (keyof LiveChatState)[]).map((key) =>
    key === "transcript"
      ? { type: "transcript", op: { type: "replaceAll", messages: next.transcript! } }
      : ({ type: "slice", key, value: next[key] } as SessionOp<LiveChatMessage>)
  );
}

export function fakeSessionClient(
  states: Record<string, Partial<LiveChatState>> = {},
  hostState: Partial<LiveHostState> = {},
  view: Partial<ClientView> = {}
): FakeSessionClient {
  const current = new Map<string, { state: LiveChatState; seq: number }>(
    Object.entries(states).map(([liveChatId, state]) => [
      liveChatId,
      { state: { ...EMPTY_SESSION_STATE, ...state }, seq: 0 },
    ])
  );
  const host = {
    state: { ...EMPTY_HOST_STATE, ...hostState } as LiveHostState,
    seq: 0,
    watched: false,
  };
  const shown = { state: { ...EMPTY_CLIENT_VIEW, ...view }, seq: 0, watched: false };
  const watched = new Set<string>();
  const commands: SentCommand[] = [];
  const commandIds: number[] = [];
  let script: CommandScript = () => ({ ok: true });
  const hostCommands: HostCommand[] = [];
  let hostScript = (_: HostCommand): CommandResult<never> => ({ ok: true });
  const entry = (liveChatId: string) => {
    if (!current.has(liveChatId)) current.set(liveChatId, { state: EMPTY_SESSION_STATE, seq: 0 });
    return current.get(liveChatId)!;
  };
  const answer = (frame: ClientFrame<LiveChatMessage>): void => {
    if (frame.feed === "host" && frame.type === "command") {
      hostCommands.push(frame.command);
      client.receive({
        type: "result",
        feed: "host",
        id: frame.id,
        result: hostScript(frame.command),
      });
    } else if (frame.feed === "view") {
      shown.watched = frame.type === "subscribe";
      if (shown.watched) {
        client.receive({ type: "snapshot", feed: "view", seq: shown.seq, state: shown.state });
      }
    } else if (frame.feed === "host") {
      host.watched = frame.type === "subscribe";
      if (host.watched) {
        client.receive({ type: "snapshot", feed: "host", seq: host.seq, state: host.state });
      }
    } else if (frame.type === "subscribe") {
      watched.add(frame.liveChatId);
      const { state, seq } = entry(frame.liveChatId);
      client.receive({ type: "snapshot", feed: "chat", liveChatId: frame.liveChatId, seq, state });
    } else if (frame.type === "unsubscribe") {
      watched.delete(frame.liveChatId);
    } else if (frame.type === "command") {
      const sent = { liveChatId: frame.liveChatId, command: frame.command };
      commands.push(sent);
      commandIds.push(frame.id);
      const result = script(sent);
      if (result) settle(commands.length - 1, result);
    }
  };
  const settle = (index: number, result: LiveChatCommandResult): void => {
    const { liveChatId } = commands[index];
    client.receive({ type: "result", feed: "chat", liveChatId, id: commandIds[index], result });
  };
  const client = new SessionClient<LiveChatMessage, LiveChatTab>(answer);
  return {
    client,
    commands,
    hostCommands,
    answerCommands: (next) => (script = next),
    answerHostCommands: (next) => (hostScript = next),
    settleCommand: settle,
    setState(liveChatId, next) {
      const held = entry(liveChatId);
      const ops = opsFor(next);
      const from = held.seq + 1;
      held.state = { ...held.state, ...next };
      held.seq += ops.length;
      if (watched.has(liveChatId))
        client.receive({ type: "ops", feed: "chat", liveChatId, from, ops });
    },
    setHostState(next) {
      const ops = (Object.keys(next) as (keyof LiveHostState)[]).map(
        (key) => ({ type: "slice", key, value: next[key] }) as HostOp<LiveChatTab>
      );
      const from = host.seq + 1;
      host.state = { ...host.state, ...next };
      host.seq += ops.length;
      if (host.watched) client.receive({ type: "ops", feed: "host", from, ops });
    },
    setView(next) {
      const ops = (Object.keys(next) as (keyof ClientView)[]).map(
        (key) => ({ type: "slice", key, value: next[key] }) as ViewOp
      );
      const from = shown.seq + 1;
      shown.state = { ...shown.state, ...next };
      shown.seq += ops.length;
      if (shown.watched) client.receive({ type: "ops", feed: "view", from, ops });
    },
    watchedLiveChats: () => [...watched],
    watchesHost: () => host.watched,
  };
}
