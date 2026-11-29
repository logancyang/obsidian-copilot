import type { AgentSession } from "@/agentMode/session/AgentSession";
import type { AgentTranscriptOp } from "@/agentMode/session/AgentMessageStore";
import {
  runChatCommand,
  type CommandChat,
  type CommandHost,
} from "@/agentMode/session/host/chatCommands";
import { setDefaultModel } from "@/agentMode/session/host/chatPickers";
import type { HostTabs } from "@/agentMode/session/host/chatTabs";
import { toReportedModel } from "@/agentMode/session/host/pickerCatalog";
import { findModelEntry } from "@/agentMode/session/translateBackendState";
import type {
  AgentChatMessage,
  AskUserQuestionPrompt,
  BackendState,
  LiveChatCommandResult,
  LiveChatMessage,
  LiveChatState,
  LiveChatTab,
  LiveHostState,
  ModelState,
  QueuedPrompt,
  QuestionPrompt,
  ViewId,
} from "@/agentMode/session/types";
import type { MessageContext } from "@/types/message";
import type { CommandResult, HostCommand } from "@copilot/protocol/commands";
import type { ClientFrame, HostFrame } from "@copilot/protocol/frames";
import type { QueuedPrompt as PlainQueuedPrompt } from "@copilot/protocol/messages";
import type { NoteRef } from "@copilot/protocol/messageContext";
import type { HostOp } from "@copilot/protocol/host";
import type { PickerCatalog } from "@copilot/protocol/pickerCatalog";
import {
  applySliceOp,
  EMPTY_SESSION_STATE,
  type ChatModeState,
  type ChatModelState,
  type LiveChatId,
  type SessionOp,
  type SliceKey,
} from "@copilot/protocol/session";
import type { TranscriptOp } from "@copilot/protocol/transcript";
import type { ClientView, ViewOp } from "@copilot/protocol/view";

export type HostChat = CommandChat &
  Pick<
    AgentSession,
    | "subscribe"
    | "store"
    | "getSessionUsage"
    | "getPlanUsage"
    | "getStatus"
    | "isReplyRunning"
    | "hasPendingPlanPermission"
    | "getCurrentPlan"
    | "getPendingToolPermissions"
    | "getPendingAskUserQuestions"
    | "getTasks"
    | "getQueuedPrompts"
    | "getChatStates"
    | "acceptsMidTurnPrompts"
    | "canSwitchModel"
    | "canSwitchEffort"
    | "canSwitchMode"
  >;

type LiveChatSlices = Omit<LiveChatState, "transcript">;

function memoized<T extends object, P>(convert: (value: T) => P): (value: T) => P {
  const copies = new WeakMap<T, P>();
  return (value) => {
    if (copies.has(value)) return copies.get(value)!;
    const copy = convert(value);
    copies.set(value, copy);
    return copy;
  };
}

function plainContext(context: MessageContext<NoteRef>): MessageContext<NoteRef> {
  return {
    ...context,
    notes: context.notes.map((note) => ({ path: note.path, basename: note.basename })),
  };
}

function plainMessage(message: AgentChatMessage): LiveChatMessage {
  return message.context?.notes.length
    ? { ...message, context: plainContext(message.context) }
    : message;
}

const queuedPromptWithPlainNotes = memoized(
  (prompt: QueuedPrompt): PlainQueuedPrompt<MessageContext<NoteRef>> => ({
    ...prompt,
    context: prompt.context && plainContext(prompt.context),
  })
);

function plainQueuedPrompt(prompt: QueuedPrompt): PlainQueuedPrompt<MessageContext<NoteRef>> {
  return prompt.context?.notes.length ? queuedPromptWithPlainNotes(prompt) : prompt;
}

function plainResult(result: LiveChatCommandResult): LiveChatCommandResult {
  return result.ok && result.withdrawnPrompts
    ? { ...result, withdrawnPrompts: result.withdrawnPrompts.map(plainQueuedPrompt) }
    : result;
}

const plainQuestion = memoized(
  ({ sessionId, requestId, questions }: AskUserQuestionPrompt): QuestionPrompt => ({
    sessionId,
    requestId,
    questions,
  })
);

function plainTranscriptOp(op: AgentTranscriptOp): TranscriptOp<LiveChatMessage> {
  switch (op.type) {
    case "add":
      return { type: "add", message: plainMessage(op.message) };
    case "replaceAll":
      return { type: "replaceAll", messages: op.messages.map(plainMessage) };
    case "restoreSavedFields":
      return {
        type: "restoreSavedFields",
        rows: op.rows.map(({ id, fields }) => ({
          id,
          fields: fields.context ? { ...fields, context: plainContext(fields.context) } : fields,
        })),
      };
    default:
      return op;
  }
}

const chatModel = memoized((model: ModelState): ChatModelState => {
  const { baseModelId, effort } = model.current;
  const entry = findModelEntry(model, baseModelId);
  return { current: { baseModelId, effort }, currentEntry: entry ? toReportedModel(entry) : null };
});

const chatMode = memoized(
  ({ current, options }: NonNullable<BackendState["mode"]>): ChatModeState => ({
    current,
    options: options.map(({ value, label }) => ({ value, label })),
  })
);

function readLiveChatSlices(chat: HostChat, tiedToAgent: boolean): LiveChatSlices {
  const status = chat.getStatus();
  const state = chat.getState();
  return {
    backendId: chat.backendId,
    usage: chat.getSessionUsage(),
    planUsage: chat.getPlanUsage(),
    pendingToolPermissions: chat.getPendingToolPermissions(),
    pendingQuestions: chat.getPendingAskUserQuestions().map(plainQuestion),
    currentPlan: chat.getCurrentPlan(),
    tasks: chat.getTasks(),
    queuedPrompts: chat.getQueuedPrompts().map(plainQueuedPrompt),
    chatStates: Object.fromEntries(chat.getChatStates()),
    canStopTasks: chat.canStopTasks(),
    canWithdrawMessages: chat.canWithdrawPrompts(),
    acceptsMidTurnMessages: chat.acceptsMidTurnPrompts(),
    canSwitchModel: chat.canSwitchModel(),
    canSwitchEffort: chat.canSwitchEffort(),
    canSwitchMode: chat.canSwitchMode(),
    canSwitchAgent: !tiedToAgent,
    model: state?.model ? chatModel(state.model) : null,
    mode: state?.mode ? chatMode(state.mode) : null,
    isStarting: status === "starting",
    isTurnInFlight: status === "running" || status === "awaiting_permission",
    isReplyRunning: chat.isReplyRunning(),
    hasPendingPlanPermission: chat.hasPendingPlanPermission(),
  };
}

function sameEntries(a: object, b: object): boolean {
  const aEntries = Object.entries(a);
  return (
    aEntries.length === Object.keys(b).length &&
    aEntries.every(([key, value]) => Object.is(value, (b as Record<string, unknown>)[key]))
  );
}

function changedSliceKeys(before: LiveChatSlices, after: LiveChatSlices): SliceKey[] {
  return (Object.keys(after) as SliceKey[]).filter((key) => {
    const a: unknown = before[key];
    const b: unknown = after[key];
    if (Object.is(a, b)) return false;
    // A chat hands out a fresh list of the same prompts, or a fresh record of the same card states, on every read, and only a real change may cost the pane a render. https://github.com/Brevilabs/obsidian-copilot-private/issues/611
    const bothObjects = typeof a === "object" && typeof b === "object" && a !== null && b !== null;
    return !(bothObjects && sameEntries(a, b));
  });
}

export interface HostChats {
  getSession(id: string): HostChat | null;
  isTiedToAgent(id: string): boolean;
}

export interface HostSliceSource<T> {
  read(): T;
  subscribe(onChange: () => void): () => void;
}

type Connection = (frame: HostFrame<LiveChatMessage, LiveChatTab>) => void;

export interface HostConnection {
  readonly view: ViewId;
  receive(frame: ClientFrame<LiveChatMessage>): void;
  close(): void;
}

type HostSlices = { [K in keyof LiveHostState]: HostSliceSource<LiveHostState[K]> };

type LiveChatOp = SessionOp<LiveChatMessage>;

interface Feed<S> {
  state: S;
  seq: number;
  subscribers: Set<Connection>;
  stopListening: () => void;
}

// The chat's store already holds the transcript, so a live chat's host state is its whole slices, and a snapshot reads the transcript from the store. https://github.com/Brevilabs/obsidian-copilot-private/issues/611
interface LiveChat extends Feed<LiveChatSlices> {
  chat: HostChat;
  transcriptOps: AgentTranscriptOp[];
}

interface ConnectionState {
  viewId: ViewId;
  viewFeed: Feed<ClientView> | null;
}

function applyToSlices(slices: LiveChatSlices, op: LiveChatOp): LiveChatSlices {
  return op.type === "slice" ? applySliceOp(slices, op) : slices;
}

export class SessionHost {
  private readonly liveChats = new Map<LiveChatId, LiveChat>();
  private hostFeed: Feed<LiveHostState> | null = null;
  private readonly connections = new Map<Connection, ConnectionState>();
  private readonly hostSlices: HostSlices;

  constructor(
    private readonly chats: HostChats,
    private readonly commandHost: CommandHost,
    pickerCatalog: HostSliceSource<PickerCatalog>,
    private readonly tabs: HostTabs
  ) {
    this.hostSlices = { pickerCatalog, tabs: tabs.tabs, isCreatingChat: tabs.isCreatingChat };
  }

  // A connection holds feeds and a view on the host until it ends, so a client that goes away without unsubscribing releases what it held. https://github.com/Brevilabs/obsidian-copilot-private/issues/612
  connect(connection: Connection): HostConnection {
    const state: ConnectionState = { viewId: this.tabs.views.open(), viewFeed: null };
    this.connections.set(connection, state);
    return {
      view: state.viewId,
      receive: (frame) => {
        if (this.connections.has(connection)) this.receive(connection, state, frame);
      },
      close: () => this.disconnect(connection),
    };
  }

  dispose(): void {
    for (const live of this.liveChats.values()) live.stopListening();
    this.liveChats.clear();
    this.hostFeed?.stopListening();
    this.hostFeed = null;
    for (const state of this.connections.values()) this.unsubscribeView(state);
    this.connections.clear();
  }

  private disconnect(connection: Connection): void {
    const state = this.connections.get(connection);
    if (!state) return;
    this.connections.delete(connection);
    for (const [liveChatId, live] of this.liveChats) {
      if (live.subscribers.has(connection) && leave(live, connection)) {
        this.liveChats.delete(liveChatId);
      }
    }
    if (this.hostFeed?.subscribers.has(connection) && leave(this.hostFeed, connection)) {
      this.hostFeed = null;
    }
    this.unsubscribeView(state);
    this.tabs.views.close(state.viewId);
  }

  private answer(connection: Connection, frame: HostFrame<LiveChatMessage, LiveChatTab>): void {
    if (this.connections.has(connection)) connection(frame);
  }

  private receive(
    connection: Connection,
    state: ConnectionState,
    frame: ClientFrame<LiveChatMessage>
  ): void {
    if (frame.feed === "view") {
      if (frame.type === "subscribe") this.subscribeView(connection, state);
      else this.unsubscribeView(state);
      return;
    }
    if (frame.feed === "host") {
      if (frame.type === "subscribe") this.subscribeHost(connection);
      else if (frame.type === "command") {
        const { id, command } = frame;
        void this.runHostCommand(command, state.viewId).then((result) =>
          this.answer(connection, { type: "result", feed: "host", id, result })
        );
      } else if (this.hostFeed && leave(this.hostFeed, connection)) this.hostFeed = null;
      return;
    }
    switch (frame.type) {
      case "subscribe":
        this.subscribe(connection, frame.liveChatId);
        return;
      case "unsubscribe": {
        const live = this.liveChats.get(frame.liveChatId);
        if (live && leave(live, connection)) this.liveChats.delete(frame.liveChatId);
        return;
      }
      case "command": {
        const { liveChatId, id, command } = frame;
        const chat = this.chats.getSession(liveChatId);
        void runChatCommand(chat, command, this.commandHost).then((result) =>
          this.answer(connection, {
            type: "result",
            feed: "chat",
            liveChatId,
            id,
            result: plainResult(result),
          })
        );
        return;
      }
    }
  }

  private runHostCommand(command: HostCommand, view: ViewId): Promise<CommandResult<never>> {
    return command.name === "setDefaultModel"
      ? setDefaultModel(command, this.commandHost.pickers)
      : this.tabs.run(command, view);
  }

  private subscribe(connection: Connection, liveChatId: LiveChatId): void {
    const live = this.liveChats.get(liveChatId) ?? this.open(liveChatId);
    if (!live) {
      connection({
        type: "snapshot",
        feed: "chat",
        liveChatId,
        seq: 0,
        state: EMPTY_SESSION_STATE,
      });
      return;
    }
    // The snapshot is read from the chat itself, so changes still waiting for the chat's next notification go out first or the newcomer would apply them twice. https://github.com/Brevilabs/obsidian-copilot-private/issues/611
    this.publish(liveChatId, live);
    live.subscribers.add(connection);
    connection({
      type: "snapshot",
      feed: "chat",
      liveChatId,
      seq: live.seq,
      state: { ...live.state, transcript: live.chat.store.getMessages().map(plainMessage) },
    });
  }

  private subscribeHost(connection: Connection): void {
    const feed = this.hostFeed ?? this.openHost();
    feed.subscribers.add(connection);
    connection({ type: "snapshot", feed: "host", seq: feed.seq, state: feed.state });
  }

  private subscribeView(connection: Connection, state: ConnectionState): void {
    const feed = state.viewFeed ?? this.openView(connection, state.viewId);
    state.viewFeed = feed;
    this.publishView(feed, state.viewId);
    connection({ type: "snapshot", feed: "view", seq: feed.seq, state: feed.state });
  }

  private unsubscribeView(state: ConnectionState): void {
    state.viewFeed?.stopListening();
    state.viewFeed = null;
  }

  private openView(connection: Connection, viewId: ViewId): Feed<ClientView> {
    const feed: Feed<ClientView> = {
      state: this.tabs.views.read(viewId),
      seq: 0,
      subscribers: new Set([connection]),
      stopListening: () => {},
    };
    feed.stopListening = this.tabs.views.subscribe(() => this.publishView(feed, viewId));
    return feed;
  }

  private open(liveChatId: LiveChatId): LiveChat | null {
    const chat = this.chats.getSession(liveChatId);
    if (!chat) return null;
    const live: LiveChat = {
      chat,
      state: readLiveChatSlices(chat, this.chats.isTiedToAgent(liveChatId)),
      transcriptOps: [],
      seq: 0,
      subscribers: new Set(),
      stopListening: () => {},
    };
    // The store only records a transcript change here; it leaves with the chat's next notification, which the chat already batches while a reply streams, so the host adds no timer of its own. https://github.com/Brevilabs/obsidian-copilot-private/issues/611
    const stopRecording = chat.store.subscribeToOps((op) => live.transcriptOps.push(op));
    const publish = () => this.publish(liveChatId, live);
    const stopNotifications = chat.subscribe({
      onMessagesChanged: publish,
      onStatusChanged: publish,
      onCurrentPlanChanged: publish,
      onTasksChanged: publish,
      onQueuedPromptsChanged: publish,
      onModelChanged: publish,
    });
    live.stopListening = () => {
      stopRecording();
      stopNotifications();
    };
    this.liveChats.set(liveChatId, live);
    return live;
  }

  private openHost(): Feed<LiveHostState> {
    const keys = Object.keys(this.hostSlices) as (keyof LiveHostState)[];
    const feed: Feed<LiveHostState> = {
      state: {
        pickerCatalog: this.hostSlices.pickerCatalog.read(),
        tabs: this.hostSlices.tabs.read(),
        isCreatingChat: this.hostSlices.isCreatingChat.read(),
      },
      seq: 0,
      subscribers: new Set(),
      stopListening: () => {},
    };
    const stops = keys.map((key) =>
      this.hostSlices[key].subscribe(() => this.publishHost(feed, key))
    );
    feed.stopListening = () => {
      for (const stop of stops) stop();
    };
    this.hostFeed = feed;
    return feed;
  }

  private publish(liveChatId: LiveChatId, live: LiveChat): void {
    const ops: LiveChatOp[] = live.transcriptOps
      .splice(0)
      .map((op) => ({ type: "transcript", op: plainTranscriptOp(op) }));
    const slices = readLiveChatSlices(live.chat, this.chats.isTiedToAgent(liveChatId));
    for (const key of changedSliceKeys(live.state, slices)) {
      ops.push({ type: "slice", key, value: slices[key] } as LiveChatOp);
    }
    broadcast(live, ops, applyToSlices, (from) => ({
      type: "ops",
      feed: "chat",
      liveChatId,
      from,
      ops,
    }));
  }

  private publishHost<K extends keyof LiveHostState>(feed: Feed<LiveHostState>, key: K): void {
    const value = this.hostSlices[key].read();
    if (Object.is(value, feed.state[key])) return;
    const ops = [{ type: "slice", key, value }] as HostOp<LiveChatTab>[];
    broadcast(feed, ops, applySliceOp, (from) => ({ type: "ops", feed: "host", from, ops }));
  }

  private publishView(feed: Feed<ClientView>, viewId: ViewId): void {
    const view = this.tabs.views.read(viewId);
    const ops = (Object.keys(view) as (keyof ClientView)[])
      .filter((key) => !Object.is(view[key], feed.state[key]))
      .map((key) => ({ type: "slice", key, value: view[key] }) as ViewOp);
    broadcast(feed, ops, applySliceOp, (from) => ({ type: "ops", feed: "view", from, ops }));
  }
}

function leave<S>(feed: Feed<S>, connection: Connection): boolean {
  feed.subscribers.delete(connection);
  if (feed.subscribers.size > 0) return false;
  feed.stopListening();
  return true;
}

function broadcast<S, O>(
  feed: Feed<S>,
  ops: O[],
  apply: (state: S, op: O) => S,
  toFrame: (from: number) => HostFrame<LiveChatMessage, LiveChatTab>
): void {
  if (ops.length === 0) return;
  const frame = toFrame(feed.seq + 1);
  feed.state = ops.reduce(apply, feed.state);
  feed.seq += ops.length;
  for (const connection of feed.subscribers) connection(frame);
}
