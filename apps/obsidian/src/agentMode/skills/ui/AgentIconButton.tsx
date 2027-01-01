import { cn } from "@/lib/utils";
import React from "react";

interface AgentIconButtonProps {
  Icon: React.ComponentType<{ className?: string }>;
  agentId: string;
  agentName?: string;
  enabled: boolean;
  disabled?: boolean;
  onClick?: () => void;
  title?: string;
}

export const AgentIconButton: React.FC<AgentIconButtonProps> = ({
  Icon,
  agentId,
  agentName,
  enabled,
  disabled = false,
  onClick,
  title,
}) => {
  const label = agentName ?? agentId;
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      onClick={disabled ? undefined : onClick}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick?.();
        }
      }}
      aria-pressed={enabled}
      aria-label={title ?? `${enabled ? "Disable" : "Enable"} ${label}`}
      className={cn(
        "tw-box-border tw-flex tw-size-[30px] tw-items-center tw-justify-center tw-rounded-md tw-border tw-border-solid tw-transition-colors",
        disabled ? "tw-cursor-not-allowed tw-opacity-40" : "hover:tw-border-interactive-accent",
        enabled
          ? "tw-border-interactive-accent tw-bg-interactive-accent-hsl/15 tw-text-accent"
          : "tw-border-border tw-bg-transparent tw-text-faint"
      )}
    >
      <Icon className="tw-size-3.5" />
    </div>
  );
};
