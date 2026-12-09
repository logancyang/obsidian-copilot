import React from "react";
import { AttentionDot } from "@/components/ui/AttentionDot";

interface ChatIconWithAttentionProps {
  icon: React.ComponentType<{ className?: string }>;
  needsAttention?: boolean;
  isSessionLive?: boolean;
  iconClassName?: string;
}

export const ChatIconWithAttention: React.FC<ChatIconWithAttentionProps> = ({
  icon: Icon,
  needsAttention,
  isSessionLive,
  iconClassName,
}) => (
  <span className="tw-relative tw-inline-flex tw-shrink-0 tw-items-center tw-justify-center">
    <Icon className={iconClassName} />
    {isSessionLive && <span className="tw-sr-only">Running</span>}
    {needsAttention ? (
      <AttentionDot className="tw-absolute -tw-bottom-0.5 -tw-right-0.5 tw-ring-1 tw-ring-[var(--background-primary)]" />
    ) : (
      isSessionLive && (
        <span
          aria-hidden="true"
          className="tw-absolute -tw-bottom-0.5 -tw-right-0.5 tw-size-1.5 tw-rounded-full tw-bg-current tw-text-loading tw-ring-1 tw-ring-[var(--background-primary)]"
        />
      )
    )}
  </span>
);
