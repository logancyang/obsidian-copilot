import type { MessageRowKind } from "@/agentMode/ui/messageRowKinds";
import { memorySaveRowKind, savedRuleLines } from "@/agents/agentMode/memorySaveCards";
import { askedTeammateRowKind } from "@/agents/agentMode/ui/AgentReplyMessage";
import type { App } from "obsidian";

export function messageRowKinds(app: App): readonly MessageRowKind<unknown>[] {
  return Object.freeze([askedTeammateRowKind(savedRuleLines(app)), memorySaveRowKind(app)]);
}
