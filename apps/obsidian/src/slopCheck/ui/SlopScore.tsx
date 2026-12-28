import { cn } from "@/lib/utils";
import { smellOf } from "@/slopCheck/ui/patterns";
import React from "react";

interface SlopScoreProps {
  score: number;
  settling?: boolean;
}

export function SlopScore({ score, settling = false }: SlopScoreProps) {
  return (
    <div
      className={cn(
        "tw-flex tw-min-w-0 tw-items-center tw-gap-2 tw-transition-opacity",
        settling && "tw-opacity-50"
      )}
    >
      <span className="tw-shrink-0 tw-text-muted">Slop score</span>
      <span className="tw-text-ui-medium tw-font-semibold tw-tabular-nums tw-text-normal">
        {score}
      </span>
      <span
        aria-hidden="true"
        className="tw-hidden tw-h-1.5 tw-w-20 tw-overflow-hidden tw-rounded-sm tw-bg-[var(--background-modifier-border)] @[34rem]/slop:tw-block"
      >
        <span
          className="tw-block tw-h-full tw-rounded-sm tw-bg-[var(--color-orange)]"
          style={{ width: `${score}%` }}
        />
      </span>
      <span className="tw-hidden tw-truncate tw-text-normal @[26rem]/slop:tw-block">
        {smellOf(score)}
      </span>
    </div>
  );
}
