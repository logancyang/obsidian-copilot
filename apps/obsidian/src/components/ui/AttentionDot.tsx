import { cn } from "@/lib/utils";
import React from "react";

export interface AttentionDotProps {
  className?: string;
}

// Every dot that marks a chat needing the user looks the same and sits at its target's top right, so its color and place never have to be learned.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1122
export function AttentionDot({ className }: AttentionDotProps): React.ReactElement {
  return (
    <span
      aria-hidden="true"
      data-attention-dot=""
      className={cn("tw-size-1.5 tw-shrink-0 tw-rounded-full tw-bg-[var(--color-blue)]", className)}
    />
  );
}
