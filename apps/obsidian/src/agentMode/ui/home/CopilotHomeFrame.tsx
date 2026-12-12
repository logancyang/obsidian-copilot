import { HOME_GREETING } from "@/agentMode/ui/AgentHomeHeading";
import { Button } from "@/components/ui/button";
import { Settings } from "lucide-react";
import React from "react";

export interface CopilotHomeFrameProps {
  showTopLine: boolean;
  onOpenSettings: (ownerWindow: Window) => void;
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
  filter,
  relevantNotes,
  rootRef,
  children,
}: CopilotHomeFrameProps): React.ReactElement {
  return (
    <div ref={rootRef} className="tw-relative tw-flex tw-size-full tw-flex-col tw-overflow-hidden">
      {showTopLine && (
        <div className="tw-mb-1 tw-ml-2 tw-mr-1.5 tw-mt-1.5 tw-flex tw-h-8 tw-shrink-0 tw-items-center tw-justify-end tw-gap-0.5">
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
    <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-items-center tw-justify-center tw-overflow-hidden tw-px-5 tw-py-3.5">
      <div className="tw-text-center tw-text-base tw-font-semibold tw-leading-[1.4] tw-text-normal">
        {HOME_GREETING}
      </div>
    </div>
  );
}
