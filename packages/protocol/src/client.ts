import type {
  ChatCommand,
  CommandRefusal,
  CommandResult,
  HostCommand,
} from "@copilot/protocol/commands";
import type {
  ChatFeed,
  ClientFrame,
  HostFeed,
  HostFrame,
  ViewFeed,
} from "@copilot/protocol/frames";
import type { HostState } from "@copilot/protocol/host";
import type { TranscriptMessage } from "@copilot/protocol/messages";
import {
  applySessionOp,
  applySliceOp,
  type LiveChatId,
  type SessionState,
} from "@copilot/protocol/session";
import type { ChatTab } from "@copilot/protocol/tabs";
import type { ClientView } from "@copilot/protocol/view";

interface Feed<S> {
  watchers: number;
  replica: { state: S; seq: number; awaitingSnapshot: boolean } | null;
}

type FeedFrame<S, O> =
  | { type: "snapshot"; seq: number; state: S }
  | { type: "ops"; from: number; ops: readonly O[] };

const DISCONNECTED: CommandRefusal = Object.freeze({
  ok: false,
  code: "disconnected",
  message: "The chat client closed before the host answered.",
});

export class SessionClient<
  M extends TranscriptMessage = TranscriptMessage,
  T extends ChatTab = ChatTab,
> {
  private readonly chats = new Map<LiveChatId, Feed<SessionState<M>>>();
  private readonly host: Feed<HostState<T>> = { watchers: 0, replica: null };
  private readonly view: Feed<ClientView> = { watchers: 0, replica: null };
  private readonly listeners = new Set<() => void>();
  private readonly inFlight = new Map<
    number,
    (result: CommandResult<Exclude<M["context"], undefined>>) => void
  >();
  private lastCommandId = 0;
  private disposed = false;

  constructor(
    private readonly send: (frame: ClientFrame<M>) => void,
    private readonly disconnect: () => void = () => {}
  ) {}

  command(
    liveChatId: LiveChatId,
    command: ChatCommand<Exclude<M["context"], undefined>>
  ): Promise<CommandResult<Exclude<M["context"], undefined>>> {
    return this.request((id) => ({ type: "command", feed: "chat", liveChatId, id, command }));
  }

  hostCommand(command: HostCommand): Promise<CommandResult> {
    return this.request((id) => ({ type: "command", feed: "host", id, command }));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.disconnect();
    const settles = [...this.inFlight.values()];
    this.inFlight.clear();
    for (const settle of settles) settle(DISCONNECTED);
  }

  receive(frame: HostFrame<M, T>): void {
    if (frame.type === "result") {
      this.inFlight.get(frame.id)?.(frame.result);
      this.inFlight.delete(frame.id);
      return;
    }
    if (frame.feed === "host") {
      this.receiveFeed(this.host, { feed: "host" }, frame, applySliceOp<HostState<T>>);
      return;
    }
    if (frame.feed === "view") {
      this.receiveFeed(this.view, { feed: "view" }, frame, applySliceOp<ClientView>);
      return;
    }
    const chat = this.chats.get(frame.liveChatId);
    if (!chat) return;
    this.receiveFeed(
      chat,
      { feed: "chat", liveChatId: frame.liveChatId },
      frame,
      applySessionOp<M>
    );
  }

  watch(liveChatId: LiveChatId): () => void {
    let chat = this.chats.get(liveChatId);
    if (!chat) {
      chat = { watchers: 0, replica: null };
      this.chats.set(liveChatId, chat);
    }
    return this.watchFeed(chat, { feed: "chat", liveChatId }, () => this.chats.delete(liveChatId));
  }

  watchHost(): () => void {
    return this.watchFeed(this.host, { feed: "host" }, () => {});
  }

  watchView(): () => void {
    return this.watchFeed(this.view, { feed: "view" }, () => {});
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getState(liveChatId: LiveChatId): SessionState<M> | null {
    return this.chats.get(liveChatId)?.replica?.state ?? null;
  }

  getHostState(): HostState<T> | null {
    return this.host.replica?.state ?? null;
  }

  getView(): ClientView | null {
    return this.view.replica?.state ?? null;
  }

  private request(
    frame: (id: number) => ClientFrame<M>
  ): Promise<CommandResult<Exclude<M["context"], undefined>>> {
    if (this.disposed) return Promise.resolve(DISCONNECTED);
    const id = ++this.lastCommandId;
    return new Promise((settle) => {
      this.inFlight.set(id, settle);
      this.send(frame(id));
    });
  }

  private watchFeed<S>(
    feed: Feed<S>,
    target: ChatFeed | HostFeed | ViewFeed,
    forget: () => void
  ): () => void {
    feed.watchers += 1;
    if (feed.watchers === 1) this.send({ type: "subscribe", ...target });
    return () => {
      feed.watchers -= 1;
      if (feed.watchers > 0) return;
      feed.replica = null;
      forget();
      this.send({ type: "unsubscribe", ...target });
    };
  }

  private receiveFeed<S, O>(
    feed: Feed<S>,
    target: ChatFeed | HostFeed | ViewFeed,
    frame: FeedFrame<S, O>,
    apply: (state: S, op: O) => S
  ): void {
    if (feed.watchers === 0) return;
    if (frame.type === "snapshot") {
      feed.replica = { state: frame.state, seq: frame.seq, awaitingSnapshot: false };
      this.notify();
      return;
    }
    const replica = feed.replica;
    if (!replica || replica.awaitingSnapshot) return;
    if (frame.from !== replica.seq + 1) {
      replica.awaitingSnapshot = true;
      this.send({ type: "subscribe", ...target });
      return;
    }
    replica.state = frame.ops.reduce(apply, replica.state);
    replica.seq += frame.ops.length;
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
