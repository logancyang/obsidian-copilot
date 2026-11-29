import type { AgentChatMessage } from "./types";

export interface AgentChatBackend {
  subscribe(listener: () => void): () => void;
  acceptsMidTurnMessages(): boolean;
  getTaskMessages(toolCallId: string): readonly AgentChatMessage[];
  canSwitchModel(): boolean | null;
  canSwitchEffort(): boolean | null;
  canSwitchMode(): boolean | null;
}
