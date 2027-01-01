import { cn } from "@/lib/utils";
import React from "react";

const TONES = {
  success: "tw-bg-success tw-text-success",
  error: "tw-bg-error tw-text-error",
  accent: "tw-bg-interactive-accent-hsl/15 tw-text-accent",
  neutral: "tw-border tw-border-solid tw-border-border tw-text-muted",
} as const;

export interface StatusPillProps {
  tone: keyof typeof TONES;
  className?: string;
  children: React.ReactNode;
}

export function StatusPill({ tone, className, children }: StatusPillProps) {
  return (
    <span
      className={cn(
        "tw-box-border tw-inline-flex tw-h-5 tw-flex-none tw-items-center tw-gap-1 tw-whitespace-nowrap tw-rounded-full tw-px-2 tw-text-xs tw-font-medium",
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
