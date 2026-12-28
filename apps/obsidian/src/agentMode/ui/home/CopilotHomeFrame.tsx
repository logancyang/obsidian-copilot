import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import React, { forwardRef, useId } from "react";

export interface CopilotHomeFrameProps {
  header: React.ReactNode;
  sidebar?: React.ReactNode;
  rootRef?: React.Ref<HTMLDivElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  children: React.ReactNode;
}

export const TOP_LINE_BUTTON =
  "tw-h-8 tw-w-7 tw-shrink-0 tw-rounded-[6px] tw-text-muted tw-shadow-none hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring";

export function CopilotHomeFrame({
  header,
  sidebar,
  rootRef,
  onKeyDown,
  children,
}: CopilotHomeFrameProps): React.ReactElement {
  return (
    <div
      ref={rootRef}
      data-copilot-home=""
      className="tw-relative tw-flex tw-size-full tw-overflow-hidden"
      onKeyDown={onKeyDown}
    >
      {sidebar}
      <div className="tw-relative tw-flex tw-min-w-0 tw-flex-1 tw-flex-col">
        {header}
        <div className="tw-relative tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">{children}</div>
      </div>
    </div>
  );
}

interface ChatsSidebarToggleProps {
  shown: boolean;
  onToggle: () => void;
}

export const ChatsSidebarToggle = forwardRef<HTMLButtonElement, ChatsSidebarToggleProps>(
  function ChatsSidebarToggle({ shown, onToggle }, ref) {
    const Icon = shown ? PanelLeftClose : PanelLeftOpen;
    return (
      <Button
        ref={ref}
        variant="ghost2"
        size="icon"
        aria-label={shown ? "Hide chats sidebar" : "Show chats sidebar"}
        className={TOP_LINE_BUTTON}
        onClick={onToggle}
      >
        <Icon className="tw-size-4" />
      </Button>
    );
  }
);

interface CopilotHomeSidebarProps {
  toggle: React.ReactNode;
  children: React.ReactNode;
}

export function CopilotHomeSidebar({
  toggle,
  children,
}: CopilotHomeSidebarProps): React.ReactElement {
  const headingId = useId();
  return (
    <nav
      aria-labelledby={headingId}
      className="tw-flex tw-w-64 tw-shrink-0 tw-flex-col tw-border-0 tw-border-r tw-border-solid tw-border-border tw-bg-secondary"
    >
      <div className="tw-flex tw-h-[42px] tw-shrink-0 tw-items-center tw-gap-1 tw-px-2">
        {toggle}
        <h2 id={headingId} className="tw-m-0 tw-text-ui-small tw-font-semibold tw-text-muted">
          Chats
        </h2>
      </div>
      <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">{children}</div>
    </nav>
  );
}

export function CopilotHomeGreeting(): React.ReactElement {
  return (
    <div className="tw-px-1 tw-pb-3.5 tw-text-2xl tw-font-semibold tw-leading-[1.4] tw-text-normal">
      What can I do for you?
    </div>
  );
}

interface CopilotHomeLayoutProps {
  rootRef?: React.Ref<HTMLDivElement>;
  compact?: boolean;
  who?: React.ReactNode;
  input: React.ReactNode;
  below: React.ReactNode;
  centered?: boolean;
}

// The input keeps one place in the tree whichever page shows, so a draft and its cursor survive a visit to All chats.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
export function CopilotHomeLayout({
  rootRef,
  compact = false,
  who,
  input,
  below,
  centered = false,
}: CopilotHomeLayoutProps): React.ReactElement {
  const room = centered && !compact && (
    <div aria-hidden="true" className="tw-min-h-4 tw-flex-1 tw-basis-0" />
  );
  // A short pane keeps the input up under the header and gives the chats every line below it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
  const top = compact ? <div aria-hidden="true" className="tw-h-3.5 tw-shrink-0" /> : room;
  return (
    // The column keeps the board's 12px from the pane's edges, so it takes back the chat view's landing padding.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
    <div
      ref={rootRef}
      className="-tw-mx-2 tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-items-center"
    >
      {top}
      <div
        className={cn(
          "tw-flex tw-min-h-0 tw-w-full tw-max-w-[680px] tw-flex-col tw-px-3",
          !centered && "tw-flex-1"
        )}
      >
        {centered && !compact && <CopilotHomeGreeting />}
        {who && (
          <div
            className={cn(
              "tw-flex tw-h-10 tw-shrink-0 tw-items-center tw-justify-between tw-px-0.5",
              compact && "tw-h-[38px]"
            )}
          >
            {who}
          </div>
        )}
        <div className="tw-shrink-0">{input}</div>
        {below}
      </div>
      {room}
    </div>
  );
}
