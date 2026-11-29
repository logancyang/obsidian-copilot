import type { ChatCommand, CommandResult, HostCommand } from "@copilot/protocol/commands";
import type { HostOp, HostState } from "@copilot/protocol/host";
import type { TranscriptMessage } from "@copilot/protocol/messages";
import type { LiveChatId, SessionOp, SessionState } from "@copilot/protocol/session";
import type { ChatTab } from "@copilot/protocol/tabs";

export type ChatFeed = { feed: "chat"; liveChatId: LiveChatId };

export type HostFeed = { feed: "host" };

export type ClientFrame =
  | ({ type: "subscribe" | "unsubscribe" } & (ChatFeed | HostFeed))
  | (ChatFeed & { type: "command"; id: number; command: ChatCommand })
  | (HostFeed & { type: "command"; id: number; command: HostCommand });

export type HostFrame<
  M extends TranscriptMessage = TranscriptMessage,
  T extends ChatTab = ChatTab,
> =
  | ((ChatFeed | HostFeed) & { type: "result"; id: number; result: CommandResult })
  | (ChatFeed & { type: "snapshot"; seq: number; state: SessionState<M> })
  | (ChatFeed & { type: "ops"; from: number; ops: readonly SessionOp<M>[] })
  | (HostFeed & { type: "snapshot"; seq: number; state: HostState<T> })
  | (HostFeed & { type: "ops"; from: number; ops: readonly HostOp<T>[] });
