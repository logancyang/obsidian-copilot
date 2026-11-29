import { GLOBAL_SCOPE, type ProjectScopeId } from "@copilot/protocol/scope";
import type { LiveChatId, SliceOp } from "@copilot/protocol/session";

export interface ClientView {
  shown: LiveChatId | null;
  scopeId: ProjectScopeId;
}

export const EMPTY_CLIENT_VIEW: ClientView = Object.freeze({ shown: null, scopeId: GLOBAL_SCOPE });

export type ViewOp = SliceOp<ClientView>;
