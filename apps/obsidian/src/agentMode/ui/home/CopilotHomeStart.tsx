import { HOME_GREETING } from "@/agentMode/ui/AgentHomeHeading";
import { useIsShorterThan } from "@/hooks/useIsShorterThan";
import { cn } from "@/lib/utils";
import React, { useState } from "react";

// The greeting is the first thing to give way, once the home is too short to hold it above the row of faces.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
export const GREETING_ROOM_PX = 160;

export interface CopilotHomeStartProps {
  greeting: boolean;
  list?: React.ReactNode;
  children: React.ReactNode;
}

export function CopilotHomeStart({
  greeting,
  list,
  children,
}: CopilotHomeStartProps): React.ReactElement {
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const short = useIsShorterThan(rootEl, GREETING_ROOM_PX);
  return (
    <div
      ref={setRootEl}
      className={cn(
        "tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-overflow-y-auto",
        list ? "tw-pb-1" : "tw-pb-2"
      )}
    >
      <div
        className={cn(
          "tw-flex tw-w-full tw-shrink-0 tw-flex-col",
          greeting && !list && "tw-my-auto"
        )}
      >
        {greeting && !short && (
          <div
            className={cn(
              "tw-text-center tw-text-base tw-font-semibold tw-leading-[1.4] tw-text-normal",
              list ? "tw-pb-2.5 tw-pt-[18px]" : "tw-pb-3.5"
            )}
          >
            {HOME_GREETING}
          </div>
        )}
        {children}
      </div>
      {list}
    </div>
  );
}
