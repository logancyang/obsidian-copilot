import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import React from "react";

export interface CopilotHomeFrameProps {
  showTopLine: boolean;
  onOpenCopilotSearch: () => void;
  onOpenSettings: (ownerWindow: Window) => void;
  rootRef?: React.Ref<HTMLDivElement>;
  children: React.ReactNode;
}

export function CopilotHomeFrame({
  showTopLine,
  onOpenCopilotSearch,
  onOpenSettings,
  rootRef,
  children,
}: CopilotHomeFrameProps): React.ReactElement {
  return (
    <div ref={rootRef} className="tw-relative tw-flex tw-size-full tw-flex-col tw-overflow-hidden">
      {showTopLine && (
        <AgentChatHeader
          divider={false}
          onOpenCopilotSearch={onOpenCopilotSearch}
          onOpenSettings={onOpenSettings}
        />
      )}
      <div className="tw-relative tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">{children}</div>
    </div>
  );
}
