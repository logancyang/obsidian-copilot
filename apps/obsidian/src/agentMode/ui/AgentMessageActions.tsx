import { AgentTurnDurationIndicator } from "@/agentMode/ui/AgentTurnDurationIndicator";
import { ModelAttributionLabel } from "@/agentMode/ui/ModelAttributionLabel";
import type { MessageModelAttribution } from "@/agentMode/session/types";
import { CopyButton } from "@/components/chat-components/CopyButton";
import { MessageActionButton } from "@/components/chat-components/MessageActionButton";
import { AssistantResponseFooter } from "@/components/ui/AssistantResponseFooter";
import { insertAtCursor } from "@/utils";
import { GitBranchPlus, TextCursorInput } from "lucide-react";
import { App } from "obsidian";
import React from "react";

interface AgentMessageActionsProps {
  text: string;
  app: App;
  durationMs?: number;
  timestampMs?: number;
  modelAttribution?: MessageModelAttribution | null;
  onContinue?: () => void;
}

export const AgentMessageActions: React.FC<AgentMessageActionsProps> = ({
  text,
  app,
  durationMs,
  timestampMs,
  modelAttribution,
  onContinue,
}) => {
  // A finished reply's footer also carries its model label, so it shows whenever either one exists.
  // https://github.com/logancyang/obsidian-copilot/issues/5049
  const leading =
    durationMs !== undefined || modelAttribution ? (
      <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2">
        {durationMs !== undefined ? (
          <AgentTurnDurationIndicator status="complete" durationMs={durationMs} inline />
        ) : null}
        <ModelAttributionLabel attribution={modelAttribution} />
      </div>
    ) : undefined;
  return (
    <AssistantResponseFooter
      leading={leading}
      timestampMs={timestampMs}
      actions={
        <div className="tw-flex tw-items-center tw-gap-1">
          <MessageActionButton
            label="Insert / Replace at cursor"
            icon={TextCursorInput}
            onClick={() => void insertAtCursor(app, text)}
          />
          <CopyButton text={text} />
          {onContinue && (
            <MessageActionButton
              label="Continue from here in a new chat"
              icon={GitBranchPlus}
              onClick={onContinue}
            />
          )}
        </div>
      }
    />
  );
};
