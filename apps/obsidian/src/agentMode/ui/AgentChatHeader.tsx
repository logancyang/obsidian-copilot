import { Button } from "@/components/ui/button";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import { CopilotSearchIcon } from "@/components/ui/CopilotSearchIcon";
import { COMMAND_IDS, COMMAND_NAMES } from "@/constants";
import { cn } from "@/lib/utils";
import { Search, Settings } from "lucide-react";
import React from "react";

export const CHAT_HEADER_CLASS =
  "tw-flex tw-w-full tw-shrink-0 tw-items-center tw-gap-1 tw-border-0 tw-border-b tw-border-solid tw-border-border tw-p-2";

export interface AgentChatHeaderProps {
  breadcrumb?: React.ReactNode;
  onLeaveBreadcrumb?: () => void;
  onOpenCopilotSearch: () => void;
  onOpenSettings: (ownerWindow: Window) => void;
  actions?: React.ReactNode;
  plainSearchIcon?: boolean;
}

export function AgentChatHeader({
  breadcrumb,
  onLeaveBreadcrumb,
  onOpenCopilotSearch,
  onOpenSettings,
  actions,
  plainSearchIcon = false,
}: AgentChatHeaderProps): React.ReactElement {
  const brandName = (
    <span
      className={cn(
        "tw-text-ui-medium tw-font-semibold tw-text-normal",
        breadcrumb && "tw-hidden @[320px]/chat-header:tw-inline",
        onLeaveBreadcrumb &&
          "group-hover:tw-text-accent group-hover:tw-underline group-focus-visible:tw-text-accent group-focus-visible:tw-underline"
      )}
    >
      Copilot
    </span>
  );
  return (
    <div className={cn(CHAT_HEADER_CLASS, "tw-relative tw-@container/chat-header")}>
      {onLeaveBreadcrumb ? (
        <Button
          variant="ghost2"
          size="sm"
          onClick={onLeaveBreadcrumb}
          className="tw-group tw-flex tw-shrink-0 tw-cursor-pointer tw-items-center tw-gap-1.5 tw-px-1.5 tw-text-normal"
        >
          <CopilotBrandIcon className="tw-size-4" />
          {brandName}
        </Button>
      ) : (
        <span className="tw-flex tw-shrink-0 tw-items-center tw-gap-1.5 tw-px-1.5">
          <CopilotBrandIcon className="tw-size-4" />
          {brandName}
        </span>
      )}
      {breadcrumb && (
        <>
          <span aria-hidden="true" className="tw-shrink-0 tw-text-ui-small tw-text-faint">
            /
          </span>
          {breadcrumb}
        </>
      )}
      <div className="tw-flex-1" />
      <Button
        variant="ghost2"
        size="icon"
        // The new home's search finds chats, actions, teammates and projects too, so it takes the command's name.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
        aria-label={
          plainSearchIcon
            ? COMMAND_NAMES[COMMAND_IDS.OPEN_COPILOT_SEARCH]
            : "Find notes with Copilot search"
        }
        className={cn(
          "tw-h-8 tw-w-7 tw-shrink-0 tw-text-muted hover:tw-text-normal",
          // In a narrow sidebar the project name would shrink to nothing, so search stays in the command palette there.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1110
          breadcrumb && "tw-hidden @[240px]/chat-header:tw-inline-flex"
        )}
        onClick={(event) => {
          // A click that makes Copilot Chat the active pane moves the cursor into its input before the click lands, and
          // the search hands the keyboard back to what held it when it opened. https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
          event.currentTarget.focus();
          onOpenCopilotSearch();
        }}
      >
        {plainSearchIcon ? (
          <Search className="tw-size-4" />
        ) : (
          <CopilotSearchIcon className="tw-size-4" />
        )}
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
