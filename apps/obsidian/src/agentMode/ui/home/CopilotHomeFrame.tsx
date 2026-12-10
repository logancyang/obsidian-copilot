import { Button } from "@/components/ui/button";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import { CopilotSearchIcon } from "@/components/ui/CopilotSearchIcon";
import { Settings } from "lucide-react";
import React from "react";

export interface CopilotHomeFrameProps {
  showTopLine: boolean;
  onOpenCopilotSearch: () => void;
  onOpenSettings: (ownerWindow: Window) => void;
  rootRef?: React.Ref<HTMLDivElement>;
  children: React.ReactNode;
}

const TOP_LINE_BUTTON =
  "tw-h-8 tw-w-7 tw-shrink-0 tw-rounded-[6px] tw-text-muted tw-shadow-none hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring";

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
        <div className="tw-flex tw-h-[30px] tw-shrink-0 tw-items-center tw-gap-0.5 tw-pl-2 tw-pr-1.5">
          <span className="tw-flex tw-items-center tw-gap-1.5 tw-pl-0.5 tw-pr-1.5 tw-text-ui-small tw-font-semibold tw-text-normal">
            <CopilotBrandIcon className="tw-size-4" />
            Copilot
          </span>
          <div className="tw-flex-1" />
          <Button
            variant="ghost2"
            size="icon"
            aria-label="Find notes with Copilot search"
            className={TOP_LINE_BUTTON}
            onClick={onOpenCopilotSearch}
          >
            <CopilotSearchIcon className="tw-size-4" />
          </Button>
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
