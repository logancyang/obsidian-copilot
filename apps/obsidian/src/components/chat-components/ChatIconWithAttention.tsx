import React from "react";
import { AttentionDot } from "@/components/ui/AttentionDot";

interface ChatIconWithAttentionProps {
  icon: React.ComponentType<{ className?: string }>;
  needsAttention?: boolean;
  iconClassName?: string;
}

export const ChatIconWithAttention: React.FC<ChatIconWithAttentionProps> = ({
  icon: Icon,
  needsAttention,
  iconClassName,
}) => (
  <span className="tw-relative tw-inline-flex tw-shrink-0 tw-items-center tw-justify-center">
    <Icon className={iconClassName} />
    {needsAttention && (
      <AttentionDot className="tw-absolute -tw-right-0.5 -tw-top-0.5 tw-ring-1 tw-ring-[var(--background-primary)]" />
    )}
  </span>
);
