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
  onToggleNavigator: () => void;
}

export function AgentChatHeader({
  breadcrumb,
  onLeaveBreadcrumb,
  onOpenSettings,
  navigatorOpen,
  onToggleNavigator,
}: AgentChatHeaderProps): React.ReactElement {
  const brandName = (
    <span
      className={cn(
        "tw-text-ui-medium tw-font-semibold tw-text-normal",
        breadcrumb && "tw-hidden @[320px]/chat-header:tw-inline"
      )}
    >
      Copilot
    </span>
  );
  return (
    <div className="tw-flex tw-h-9 tw-w-full tw-shrink-0 tw-items-center tw-gap-1 tw-px-2 tw-@container/chat-header">
      {onLeaveBreadcrumb ? (
        <Button
          variant="ghost2"
          size="sm"
          aria-label="Copilot home"
          onClick={onLeaveBreadcrumb}
          className="tw-flex tw-shrink-0 tw-items-center tw-gap-1.5 tw-px-1.5 tw-text-normal"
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
        className="tw-size-7 tw-shrink-0 tw-text-muted hover:tw-text-normal"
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
          "tw-size-7 tw-shrink-0 tw-text-muted hover:tw-text-normal",
          navigatorOpen && "tw-bg-modifier-hover tw-text-normal"
        )}
        onClick={onToggleNavigator}
      >
        <PanelRight className="tw-size-4" />
      </Button>
    </div>
  );
}
