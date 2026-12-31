import { Bell, CircleHelp, LoaderCircle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import React, { useId } from "react";

export type SessionStatus = "idle" | "running" | "waiting" | "unread";

export const AI_DECIDED_WAITING_LABEL = "Copilot's AI decided this chat needs you";

function AiDecidedWaitingIcon(): React.ReactElement {
  const labelId = useId();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-labelledby={labelId} className="tw-flex tw-shrink-0">
          <CircleHelp className="tw-size-3.5 tw-text-error" />
          <span id={labelId} className="tw-sr-only">
            {AI_DECIDED_WAITING_LABEL}
          </span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{AI_DECIDED_WAITING_LABEL}</TooltipContent>
    </Tooltip>
  );
}

interface SessionStatusIconProps {
  status: SessionStatus;
  decidedByAi?: boolean;
}

export const SessionStatusIcon: React.FC<SessionStatusIconProps> = ({ status, decidedByAi }) => {
  switch (status) {
    case "running":
      return (
        <span className="tw-flex tw-shrink-0">
          <LoaderCircle className="tw-size-3.5 tw-animate-spin tw-text-accent" />
          <span className="tw-sr-only">Responding</span>
        </span>
      );
    case "waiting":
      // A chat flagged by Copilot's AI verdict, not by a pending request, tells the user why it needs them on hover.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1187
      if (decidedByAi) return <AiDecidedWaitingIcon />;
      return (
        <span className="tw-flex tw-shrink-0">
          <CircleHelp className="tw-size-3.5 tw-text-error" />
          <span className="tw-sr-only">Waiting for you</span>
        </span>
      );
    case "unread":
      return (
        <span className="tw-flex tw-shrink-0">
          <Bell className="tw-size-3.5 tw-text-accent" />
          <span className="tw-sr-only">Unread result</span>
        </span>
      );
    case "idle":
      return null;
  }
};
