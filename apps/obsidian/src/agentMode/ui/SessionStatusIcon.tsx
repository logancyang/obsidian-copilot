import { Bell, CircleHelp, LoaderCircle, Sparkles } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import React, { useId } from "react";

export type SessionStatus = "idle" | "running" | "waiting" | "unread";

const AI_DETECTED_WAITING_LABEL = "Copilot detects this chat needs you";

function AiDetectedWaitingIcon(): React.ReactElement {
  const labelId = useId();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-labelledby={labelId} className="tw-flex tw-shrink-0">
          <Sparkles className="tw-size-3.5 tw-fill-current tw-text-accent" />
          <span id={labelId} className="tw-sr-only">
            {AI_DETECTED_WAITING_LABEL}
          </span>
        </span>
      </TooltipTrigger>
      {/* The popover is a React child of the chat's button, so a click on its guide link would also open the chat.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1187 */}
      <TooltipContent
        aria-label={AI_DETECTED_WAITING_LABEL}
        collisionPadding={8}
        className="tw-flex tw-flex-col tw-gap-0.5"
        onClick={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.stopPropagation()}
      >
        <span>{AI_DETECTED_WAITING_LABEL}</span>
        <a
          href="https://docs.obsidiancopilot.com/ai-chat-status/"
          target="_blank"
          rel="noopener noreferrer"
          className="tw-self-start tw-text-accent tw-no-underline hover:tw-underline"
        >
          How it works ↗
        </a>
      </TooltipContent>
    </Tooltip>
  );
}

interface SessionStatusIconProps {
  status: SessionStatus;
  detectedByAi?: boolean;
}

export const SessionStatusIcon: React.FC<SessionStatusIconProps> = ({ status, detectedByAi }) => {
  switch (status) {
    case "running":
      return (
        <span className="tw-flex tw-shrink-0">
          <LoaderCircle className="tw-size-3.5 tw-animate-spin tw-text-accent" />
          <span className="tw-sr-only">Responding</span>
        </span>
      );
    case "waiting":
      // A chat Copilot flagged from its reply, not from a pending request, tells the user why it needs them on hover.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1187
      if (detectedByAi) return <AiDetectedWaitingIcon />;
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
