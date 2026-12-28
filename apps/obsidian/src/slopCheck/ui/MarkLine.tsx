import { cn } from "@/lib/utils";
import type { Strength } from "@/slopCheck/ui/patterns";
import React from "react";

export const STRENGTH_LABELS: Record<Strength, string> = {
  strong: "Strong",
  medium: "Medium",
  light: "Light",
};

const LINES: Record<Strength, string> = {
  strong: cn("tw-border-t-[3px] tw-border-solid"),
  medium: cn("tw-border-t-[1.5px] tw-border-solid"),
  light: cn("tw-border-t-[2px] tw-border-dotted"),
};

export function MarkLine({ strength }: { strength: Strength }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "tw-inline-block tw-w-5 tw-shrink-0 tw-border-x-0 tw-border-b-0 tw-border-[color:var(--color-orange)]",
        LINES[strength]
      )}
    />
  );
}
