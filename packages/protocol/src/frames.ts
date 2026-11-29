import type { ChatCommand, CommandResult, HostCommand } from "@copilot/protocol/commands";
import type { HostOp, HostState } from "@copilot/protocol/host";
import type { TranscriptMessage } from "@copilot/protocol/messages";
import type { LiveChatId, SessionOp, SessionState } from "@copilot/protocol/session";
import type { ChatTab } from "@copilot/protocol/tabs";
import type { ClientView, ViewOp } from "@copilot/protocol/view";

export type ChatFeed = { feed: "chat"; liveChatId: LiveChatId };

export type HostFeed = { feed: "host" };

export type ViewFeed = { feed: "view" };

export type ClientFrame<M extends TranscriptMessage = TranscriptMessage> =
  | ({ type: "subscribe" | "unsubscribe" } & (ChatFeed | HostFeed | ViewFeed))
  | (ChatFeed & {
      type: "command";
      id: number;
      command: ChatCommand<Exclude<M["context"], undefined>>;
    })
  | (HostFeed & { type: "command"; id: number; command: HostCommand });

export type HostFrame<
  M extends TranscriptMessage = TranscriptMessage,
  T extends ChatTab = ChatTab,
> =
  | (ChatFeed & {
      type: "result";
      id: number;
      result: CommandResult<Exclude<M["context"], undefined>>;
    })
  | (HostFeed & { type: "result"; id: number; result: CommandResult<never> })
  | (ChatFeed & { type: "snapshot"; seq: number; state: SessionState<M> })
  | (ChatFeed & { type: "ops"; from: number; ops: readonly SessionOp<M>[] })
  | (HostFeed & { type: "snapshot"; seq: number; state: HostState<T> })
  | (HostFeed & { type: "ops"; from: number; ops: readonly HostOp<T>[] })
  | (ViewFeed & { type: "snapshot"; seq: number; state: ClientView })
  | (ViewFeed & { type: "ops"; from: number; ops: readonly ViewOp[] });
