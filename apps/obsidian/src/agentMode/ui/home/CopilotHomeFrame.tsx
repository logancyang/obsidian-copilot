import { HOME_GREETING } from "@/agentMode/ui/AgentHomeHeading";
import { cn } from "@/lib/utils";
import React from "react";

export interface CopilotHomeFrameProps {
  header: React.ReactNode;
  rootRef?: React.Ref<HTMLDivElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  children: React.ReactNode;
}

export const TOP_LINE_BUTTON =
  "tw-h-8 tw-w-7 tw-shrink-0 tw-rounded-[6px] tw-text-muted tw-shadow-none hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring";

export function CopilotHomeFrame({
  header,
  rootRef,
  onKeyDown,
  children,
}: CopilotHomeFrameProps): React.ReactElement {
  return (
    <div
      ref={rootRef}
      data-copilot-home=""
      className="tw-relative tw-flex tw-size-full tw-flex-col tw-overflow-hidden"
      onKeyDown={onKeyDown}
    >
      {header}
      <div className="tw-relative tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">{children}</div>
    </div>
  );
}

export function CopilotHomeGreeting(): React.ReactElement {
  return (
    <div className="tw-px-1 tw-pb-3.5 tw-text-2xl tw-font-semibold tw-leading-[1.4] tw-text-normal">
      {HOME_GREETING}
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
          "tw-flex tw-w-full tw-max-w-[680px] tw-flex-col tw-px-3",
          !centered && "tw-min-h-0 tw-flex-1"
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
        {/* The home counts its chats again when the input or the font sizes change, through elements its count never
            resizes: the input's box and an empty mark as tall as 1rem plus the UI text size.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1146 */}
        <div data-chat-room-watch="">
          {input}
          <span
            aria-hidden
            data-chat-room-watch=""
            className="tw-invisible tw-absolute tw-left-0 tw-top-0 tw-h-[calc(1rem+var(--font-ui-medium))] tw-w-0"
          />
        </div>
        {below}
      </div>
      {room}
    </div>
  );
}
