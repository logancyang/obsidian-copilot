import { ChatQuoteActions } from "@/agentMode/ui/ChatQuotePopover";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import React from "react";

export interface NoteSelectionActionsProps {
  onAdd: () => void;
  onQuickAsk?: () => void;
}

export function NoteSelectionActions({ onAdd, onQuickAsk }: NoteSelectionActionsProps) {
  return (
    <div className="tw-flex tw-items-center tw-gap-1">
      <div className="tw-flex tw-items-center tw-self-stretch tw-border-0 tw-border-r tw-border-solid tw-border-border tw-pl-1.5 tw-pr-2">
        <CopilotBrandIcon className="tw-size-4 tw-text-normal" />
      </div>
      <ChatQuoteActions onAdd={onAdd} onQuickAsk={onQuickAsk} />
    </div>
  );
}
