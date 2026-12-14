import { TruncatedText } from "@/components/TruncatedText";
import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import React from "react";

export const HOME_GREETING = "What can I do for you?";

interface AgentHomeHeadingProps {
  projectName: string | null;
  shortPane: boolean;
  showBrandIcon: boolean;
}

export function AgentHomeHeading({
  projectName,
  shortPane,
  showBrandIcon,
}: AgentHomeHeadingProps): React.ReactElement | null {
  // A short pane needs the greeting's room for the chat input; a project name still says where the chat goes.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1078
  if (projectName === null && shortPane) return null;
  const text = projectName === null ? HOME_GREETING : `Chat in ${projectName}`;
  return (
    <div className="tw-flex tw-min-w-0 tw-items-center tw-justify-center tw-gap-3">
      {showBrandIcon && <CopilotBrandIcon className="tw-size-6 tw-shrink-0 tw-text-normal" />}
      <TruncatedText
        className="tw-min-w-0 tw-text-3xl tw-font-[330] tw-text-normal"
        tooltipContent={text}
      >
        {text}
      </TruncatedText>
    </div>
  );
}
