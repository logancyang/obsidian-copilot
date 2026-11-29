import type {
  LiveChatMessage,
  PermissionRequester,
  TurnFileChange,
} from "@/agentMode/session/types";
import type { AgentTrailExtras } from "@/agentMode/ui/AgentTrailView";
import type React from "react";
import { createContext } from "react";

export interface MessageRowContext {
  openFileChange?: (change: TurnFileChange) => void;
}

export interface MessageRowDraw {
  above?: React.ReactNode;
  body?: React.ReactNode;
  trail?: AgentTrailExtras;
}

export interface MessageRowKind<D> {
  id: string;
  claim(messages: readonly LiveChatMessage[]): ReadonlyMap<string, D>;
  render(message: LiveChatMessage, data: D, row: MessageRowContext): MessageRowDraw;
  typedByUser?: boolean;
  requester?(requester: PermissionRequester): React.ReactNode | undefined;
}

export interface ClaimedRow {
  kind: MessageRowKind<unknown>;
  data: unknown;
}

export function defineMessageRowKind<D>(kind: MessageRowKind<D>): MessageRowKind<unknown> {
  return Object.freeze(kind);
}

// A pane without the app's row kinds would draw every message a feature claims as its plain text, so claiming rows
// throws to surface the missing provider. https://github.com/Brevilabs/obsidian-copilot-private/issues/995
const UNPROVIDED_MESSAGE_ROW_KINDS: readonly MessageRowKind<unknown>[] = Object.freeze([
  defineMessageRowKind({
    id: "unprovided-message-row-kinds",
    claim(): never {
      throw new Error(
        "No message row kinds are provided to draw a chat's messages. Render the pane under MessageRowKindsContext.Provider."
      );
    },
    render: () => ({}),
  }),
]);

export const MessageRowKindsContext = createContext<readonly MessageRowKind<unknown>[]>(
  UNPROVIDED_MESSAGE_ROW_KINDS
);

export function claimMessageRows(
  messages: readonly LiveChatMessage[],
  kinds: readonly MessageRowKind<unknown>[]
): ReadonlyMap<string, ClaimedRow> {
  const claimed = new Map<string, ClaimedRow>();
  for (const kind of kinds) {
    for (const [id, data] of kind.claim(messages)) {
      if (!claimed.has(id)) claimed.set(id, { kind, data });
    }
  }
  return claimed;
}

export function rowKindRequester(
  kinds: readonly MessageRowKind<unknown>[],
  requester: PermissionRequester
): React.ReactNode | undefined {
  for (const kind of kinds) {
    const drawn = kind.requester?.(requester);
    if (drawn !== undefined) return drawn;
  }
  return undefined;
}
