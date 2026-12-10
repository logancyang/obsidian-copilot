import { chatBackendIcon } from "@/agentMode/ui/chatBackendIcon";
import { ChatFace, type RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ChevronLeft } from "lucide-react";
import React from "react";

export interface CopilotChatBarProps {
  title: string;
  backendId: string;
  teammate: RecentChatCardTeammate | undefined;
  onBack: () => void;
  onOpenProfile: () => void;
}

export function CopilotChatBar({
  title,
  backendId,
  teammate,
  onBack,
  onOpenProfile,
}: CopilotChatBarProps): React.ReactElement {
  const AgentIcon = chatBackendIcon({ backendId });
  return (
    <TooltipProvider>
      <div className="tw-flex tw-h-[34px] tw-shrink-0 tw-items-center tw-gap-2 tw-border-0 tw-border-b tw-border-solid tw-border-border tw-pl-3 tw-pr-2 tw-text-ui-small tw-text-normal">
        <Button
          variant="ghost2"
          size="icon"
          aria-label="Back"
          onClick={onBack}
          className="-tw-ml-1.5 tw-mr-0.5 tw-size-[26px] tw-shrink-0 tw-justify-start tw-rounded-[6px] tw-py-0 tw-pl-0.5 tw-pr-1.5 tw-text-muted tw-shadow-none hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring"
        >
          <ChevronLeft className="tw-size-[18px]" />
        </Button>
        {teammate ? (
          <ChatFace item={{ backendId }} teammate={teammate} onOpenProfile={onOpenProfile} />
        ) : (
          <AgentIcon className="tw-size-3.5 tw-shrink-0" />
        )}
        <span className="tw-min-w-0 tw-flex-1 tw-truncate" title={title}>
          {title}
        </span>
      </div>
    </TooltipProvider>
  );
}
