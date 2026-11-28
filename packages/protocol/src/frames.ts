import type { TranscriptMessage } from "@copilot/protocol/messages";
import type { LiveChatId, SessionOp, SessionState } from "@copilot/protocol/session";

export type ClientFrame =
  | { type: "subscribe"; liveChatId: LiveChatId }
  | { type: "unsubscribe"; liveChatId: LiveChatId };

export type HostFrame<M extends TranscriptMessage = TranscriptMessage> =
  | { type: "snapshot"; liveChatId: LiveChatId; seq: number; state: SessionState<M> }
  | { type: "ops"; liveChatId: LiveChatId; from: number; ops: readonly SessionOp<M>[] };
