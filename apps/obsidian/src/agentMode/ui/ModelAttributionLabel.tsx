import { formatModelAttribution } from "@/agentMode/ui/modelAttributionDisplay";
import type { MessageModelAttribution } from "@/agentMode/session/types";
import { cn } from "@/lib/utils";
import { Cpu } from "lucide-react";
import React from "react";

export interface ModelAttributionLabelProps {
  attribution: MessageModelAttribution | null | undefined;
  className?: string;
  withIcon?: boolean;
}

export const ModelAttributionLabel: React.FC<ModelAttributionLabelProps> = ({
  attribution,
  className,
  withIcon = true,
}) => {
  // A reply saved before the model key existed, or one whose model was never reported, shows no label at all rather than the model selected now.
  // https://github.com/logancyang/obsidian-copilot/issues/5049
  const label = formatModelAttribution(attribution);
  if (!label) return null;
  return (
    <span
      className={cn(
        "tw-inline-flex tw-min-w-0 tw-items-center tw-gap-1 tw-text-ui-small tw-text-muted",
        className
      )}
    >
      {withIcon ? <Cpu className="tw-size-icon-xs tw-shrink-0" aria-hidden /> : null}
      <span className="tw-truncate" title={label}>
        {label}
      </span>
    </span>
  );
};
