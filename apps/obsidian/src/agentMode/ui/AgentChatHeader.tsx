import { CornerChatDot } from "@/agentMode/ui/AgentTabStrip";
import { Button } from "@/components/ui/button";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import { cn } from "@/lib/utils";
import { PanelRight, Settings } from "lucide-react";
import React from "react";

export interface AgentChatHeaderProps {
  breadcrumb?: React.ReactNode;
  onLeaveBreadcrumb?: () => void;
  onOpenSettings: (ownerWindow: Window) => void;
  navigatorOpen: boolean;
  navigatorDot?: React.ComponentProps<typeof CornerChatDot>["dot"] | null;
  onToggleNavigator: () => void;
}

export function AgentChatHeader({
  breadcrumb,
  onLeaveBreadcrumb,
  onOpenSettings,
  navigatorOpen,
  navigatorDot = null,
  onToggleNavigator,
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
    <div className="tw-flex tw-w-full tw-shrink-0 tw-items-center tw-gap-1 tw-border-0 tw-border-b tw-border-solid tw-border-border tw-p-2 tw-@container/chat-header">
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
        aria-label="Copilot settings"
        className="tw-size-8 tw-shrink-0 tw-text-muted hover:tw-text-normal"
        onClick={(event) => onOpenSettings(event.currentTarget.win)}
      >
        <Settings className="tw-size-4" />
      </Button>
      <Button
        variant="ghost2"
        size="icon"
        aria-label="Copilot Navigator"
        aria-pressed={navigatorOpen}
        className={cn(
          "tw-relative tw-size-8 tw-shrink-0 tw-text-muted hover:tw-text-normal",
          navigatorOpen && "tw-bg-modifier-hover tw-text-normal"
        )}
        onClick={onToggleNavigator}
      >
        <PanelRight className="tw-size-4" />
        {/* A chat that needs the user may be in another project or out of sight, so the Navigator button carries the most urgent tab dot.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1103 */}
        {navigatorDot && <CornerChatDot dot={navigatorDot} />}
      </Button>
    </div>
  );
}
