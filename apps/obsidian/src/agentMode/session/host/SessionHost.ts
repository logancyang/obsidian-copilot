import type { AgentSession } from "@/agentMode/session/AgentSession";
import type { AgentTranscriptOp } from "@/agentMode/session/AgentMessageStore";
import type {
  AgentChatMessage,
  AskUserQuestionPrompt,
  LiveChatMessage,
  LiveChatState,
  QueuedPrompt,
  QuestionPrompt,
} from "@/agentMode/session/types";
import type { MessageContext } from "@/types/message";
import type { ClientFrame, HostFrame } from "@copilot/protocol/frames";
import type { QueuedPrompt as PlainQueuedPrompt } from "@copilot/protocol/messages";
import type { NoteRef } from "@copilot/protocol/messageContext";
import {
  EMPTY_SESSION_STATE,
  type LiveChatId,
  type SessionOp,
  type SliceKey,
} from "@copilot/protocol/session";
import type { TranscriptOp } from "@copilot/protocol/transcript";

export type HostChat = Pick<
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

function plainContext(context: MessageContext): MessageContext<NoteRef> {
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

function readLiveChatSlices(chat: HostChat): LiveChatSlices {
  const status = chat.getStatus();
  return {
    usage: chat.getSessionUsage(),
    planUsage: chat.getPlanUsage(),
    pendingToolPermissions: chat.getPendingToolPermissions(),
    pendingQuestions: chat.getPendingAskUserQuestions().map(plainQuestion),
    currentPlan: chat.getCurrentPlan(),
    tasks: chat.getTasks(),
    queuedPrompts: chat.getQueuedPrompts().map(plainQueuedPrompt),
    chatStates: Object.fromEntries(chat.getChatStates()),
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
    const sameShape =
      typeof a === "object" &&
      typeof b === "object" &&
      a !== null &&
      b !== null &&
      Array.isArray(a) === Array.isArray(b);
    return !(sameShape && sameEntries(a, b));
  });
}

export interface HostChats {
  getSession(id: string): HostChat | null;
}

type Connection = (frame: HostFrame<LiveChatMessage>) => void;

type LiveChatOp = SessionOp<LiveChatMessage>;

interface LiveChat {
  chat: HostChat;
  slices: LiveChatSlices;
  transcriptOps: AgentTranscriptOp[];
  seq: number;
  subscribers: Set<Connection>;
  stopListening: () => void;
}

export class SessionHost {
  private readonly liveChats = new Map<LiveChatId, LiveChat>();

  constructor(private readonly chats: HostChats) {}

  connect(connection: Connection): (frame: ClientFrame) => void {
    return (frame) => this.receive(connection, frame);
  }

  dispose(): void {
    for (const live of this.liveChats.values()) live.stopListening();
    this.liveChats.clear();
  }

  private receive(connection: Connection, frame: ClientFrame): void {
    switch (frame.type) {
      case "subscribe":
        this.subscribe(connection, frame.liveChatId);
        return;
      case "unsubscribe":
        this.unsubscribe(connection, frame.liveChatId);
        return;
    }
  }

  private subscribe(connection: Connection, liveChatId: LiveChatId): void {
    const live = this.liveChats.get(liveChatId) ?? this.open(liveChatId);
    if (!live) {
      connection({ type: "snapshot", liveChatId, seq: 0, state: EMPTY_SESSION_STATE });
      return;
    }
    // The snapshot is read from the chat itself, so changes still waiting for the chat's next notification go out first or the newcomer would apply them twice. https://github.com/Brevilabs/obsidian-copilot-private/issues/611
    this.publish(liveChatId, live);
    live.subscribers.add(connection);
    connection({
      type: "snapshot",
      liveChatId,
      seq: live.seq,
      state: { ...live.slices, transcript: live.chat.store.getMessages().map(plainMessage) },
    });
  }

  private unsubscribe(connection: Connection, liveChatId: LiveChatId): void {
    const live = this.liveChats.get(liveChatId);
    if (!live) return;
    live.subscribers.delete(connection);
    if (live.subscribers.size > 0) return;
    live.stopListening();
    this.liveChats.delete(liveChatId);
  }

  private open(liveChatId: LiveChatId): LiveChat | null {
    const chat = this.chats.getSession(liveChatId);
    if (!chat) return null;
    const live: LiveChat = {
      chat,
      slices: readLiveChatSlices(chat),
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
    });
    live.stopListening = () => {
      stopRecording();
      stopNotifications();
    };
    this.liveChats.set(liveChatId, live);
    return live;
  }

  private publish(liveChatId: LiveChatId, live: LiveChat): void {
    const ops: LiveChatOp[] = live.transcriptOps
      .splice(0)
      .map((op) => ({ type: "transcript", op: plainTranscriptOp(op) }));
    const slices = readLiveChatSlices(live.chat);
    for (const key of changedSliceKeys(live.slices, slices)) {
      ops.push({ type: "slice", key, value: slices[key] } as LiveChatOp);
      live.slices = { ...live.slices, [key]: slices[key] };
    }
    if (ops.length === 0) return;
    const from = live.seq + 1;
    live.seq += ops.length;
    for (const connection of live.subscribers) {
      connection({ type: "ops", liveChatId, from, ops });
    }
  }
}
