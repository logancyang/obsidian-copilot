import { HOME_GREETING } from "@/agentMode/ui/AgentHomeHeading";
import { Button } from "@/components/ui/button";
import { Settings } from "lucide-react";
import React from "react";

export interface CopilotHomeFrameProps {
  showTopLine: boolean;
  onOpenSettings: (ownerWindow: Window) => void;
  search?: React.ReactNode;
  filter?: React.ReactNode;
  relevantNotes?: React.ReactNode;
  rootRef?: React.Ref<HTMLDivElement>;
  children: React.ReactNode;
}

export const TOP_LINE_BUTTON =
  "tw-h-8 tw-w-7 tw-shrink-0 tw-rounded-[6px] tw-text-muted tw-shadow-none hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring";

export function CopilotHomeFrame({
  showTopLine,
  onOpenSettings,
  search,
  filter,
  relevantNotes,
  rootRef,
  children,
}: CopilotHomeFrameProps): React.ReactElement {
  return (
    <div
      ref={rootRef}
      data-copilot-home=""
      className="tw-relative tw-flex tw-size-full tw-flex-col tw-overflow-hidden"
    >
      {showTopLine && (
        <div className="tw-mb-1 tw-ml-2 tw-mr-1.5 tw-mt-1.5 tw-flex tw-h-8 tw-shrink-0 tw-items-center tw-justify-end tw-gap-0.5">
          {search}
          {filter}
          {relevantNotes}
          <Button
            variant="ghost2"
            size="icon"
            aria-label="Copilot settings"
            className={TOP_LINE_BUTTON}
            onClick={(event) => onOpenSettings(event.currentTarget.win)}
          >
            <Settings className="tw-size-4" />
          </Button>
        </div>
      )}
      <div className="tw-relative tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">{children}</div>
    </div>
  );
}

export function CopilotHomeGreeting(): React.ReactElement {
  return (
    // A short pane keeps the input at full size, so the greeting shows only where its whole line fits.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
    <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-items-center tw-justify-center tw-overflow-hidden tw-px-5 tw-py-3.5 tw-text-base [container-type:size]">
      <div className="tw-invisible tw-text-center tw-text-base tw-font-semibold tw-leading-[1.4] tw-text-normal [@container(min-height:1.4em)]:tw-visible">
        {HOME_GREETING}
      </div>
    </div>
  );
}
