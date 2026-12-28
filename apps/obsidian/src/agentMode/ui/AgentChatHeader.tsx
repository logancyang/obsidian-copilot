import { Button } from "@/components/ui/button";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import { COMMAND_IDS, COMMAND_NAMES } from "@/constants";
import { cn } from "@/lib/utils";
import { Search, Settings } from "lucide-react";
import React from "react";

export const CHAT_HEADER_CLASS =
  "tw-flex tw-w-full tw-shrink-0 tw-items-center tw-gap-1 tw-border-0 tw-border-b tw-border-solid tw-border-border tw-p-2";

export interface AgentChatHeaderProps {
  onOpenCopilotSearch: () => void;
  onOpenSettings: (ownerWindow: Window) => void;
  actions?: React.ReactNode;
  leading?: React.ReactNode;
}

export function AgentChatHeader({
  onOpenCopilotSearch,
  onOpenSettings,
  actions,
  leading,
}: AgentChatHeaderProps): React.ReactElement {
  return (
    <div className={cn(CHAT_HEADER_CLASS, "tw-relative")}>
      {leading}
      <span className="tw-flex tw-shrink-0 tw-items-center tw-gap-1.5 tw-px-1.5">
        <CopilotBrandIcon className="tw-size-4" />
        <span className="tw-text-ui-medium tw-font-semibold tw-text-normal">Copilot</span>
      </span>
      <div className="tw-flex-1" />
      <Button
        variant="ghost2"
        size="icon"
        aria-label={COMMAND_NAMES[COMMAND_IDS.OPEN_COPILOT_SEARCH]}
        className="tw-h-8 tw-w-7 tw-shrink-0 tw-text-muted hover:tw-text-normal"
        onClick={(event) => {
          // A click that makes Copilot Chat the active pane moves the cursor into its input before the click lands, and
          // the search hands the keyboard back to what held it when it opened. https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
          event.currentTarget.focus();
          onOpenCopilotSearch();
        }}
      >
        <Search className="tw-size-4" />
      </Button>
      {actions}
      <Button
        variant="ghost2"
        size="icon"
        aria-label="Copilot settings"
        className="tw-h-8 tw-w-7 tw-shrink-0 tw-text-muted hover:tw-text-normal"
        onClick={(event) => onOpenSettings(event.currentTarget.win)}
      >
        <Settings className="tw-size-4" />
      </Button>
    </div>
  );
}
