import type { QueuedAgentMessage } from "@/agentMode/session/AgentInputDraftStore";
import type { QueuedPrompt } from "@copilot/protocol/messages";
import { Button } from "@/components/ui/button";
import { Clock, X } from "lucide-react";
import React from "react";

interface QueuedMessageListProps {
  delivering: readonly QueuedPrompt[];
  held: readonly QueuedAgentMessage[];
  onRemove: (id: string) => void;
  onWithdraw?: (id: string) => void;
  onSendNow?: () => void;
}

interface RemoveButtonProps {
  label: string;
  onClick: () => void;
}

const RemoveButton: React.FC<RemoveButtonProps> = ({ label, onClick }) => (
  <Button
    variant="ghost2"
    size="fit"
    className="tw-shrink-0 tw-text-muted hover:tw-text-error"
    onClick={onClick}
    aria-label={label}
  >
    <X className="tw-size-3" />
  </Button>
);

interface QueuedMessageRowProps {
  message: QueuedPrompt;
  children: React.ReactNode;
}

const QueuedMessageRow: React.FC<QueuedMessageRowProps> = ({ message, children }) => {
  // Image-only turns need a visible queue label after the composer clears.
  // https://github.com/logancyang/obsidian-copilot/issues/2850
  const label =
    message.text ||
    (message.promptContent?.some((block) => block.type === "image")
      ? "Image attachment"
      : "Empty message");
  return (
    <div
      className="tw-flex tw-min-w-0 tw-items-center tw-gap-2 tw-rounded-md tw-bg-secondary-alt tw-px-2 tw-py-1 tw-text-ui-smaller"
      title={label}
    >
      <Clock className="tw-size-3 tw-shrink-0 tw-text-muted" />
      <span className="tw-min-w-0 tw-flex-1 tw-truncate tw-whitespace-nowrap tw-text-normal">
        {label}
      </span>
      {children}
    </div>
  );
};

interface GroupCaptionProps {
  children: React.ReactNode;
}

const GroupCaption: React.FC<GroupCaptionProps> = ({ children }) => (
  <div className="tw-px-1 tw-text-ui-smaller tw-text-muted">{children}</div>
);

export const QueuedMessageList: React.FC<QueuedMessageListProps> = ({
  delivering,
  held,
  onRemove,
  onWithdraw,
  onSendNow,
}) => {
  return (
    <div className="tw-flex tw-max-h-24 tw-flex-col tw-gap-1 tw-overflow-y-auto tw-px-2 tw-pb-1">
      {delivering.length > 0 && (
        <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2">
          <div className="tw-min-w-0 tw-flex-1 tw-truncate tw-px-1 tw-text-ui-smaller tw-text-muted">
            The agent reads these at its next step
          </div>
          {/* Interrupting hands Claude every waiting message at once, so Send now belongs to the section, not to a row. https://github.com/Brevilabs/obsidian-copilot-private/issues/789 */}
          {onSendNow && (
            <Button
              variant="ghost2"
              size="fit"
              className="tw-shrink-0 tw-whitespace-nowrap tw-text-ui-smaller tw-text-muted"
              aria-label="Send waiting messages now"
              title="Stop the agent's current reply and have it read these now"
              onClick={onSendNow}
            >
              Send now
            </Button>
          )}
        </div>
      )}
      {delivering.map((m) => (
        <QueuedMessageRow key={m.id} message={m}>
          {onWithdraw && (
            <RemoveButton label="Withdraw queued message" onClick={() => onWithdraw(m.id)} />
          )}
        </QueuedMessageRow>
      ))}
      {held.length > 0 && <GroupCaption>Sends when the agent finishes</GroupCaption>}
      {held.map((m) => (
        <QueuedMessageRow key={m.id} message={m}>
          <RemoveButton label="Remove queued message" onClick={() => onRemove(m.id)} />
        </QueuedMessageRow>
      ))}
    </div>
  );
};
