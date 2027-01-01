import { CopilotBrandIcon } from "@/components/ui/CopilotBrandIcon";
import { cn } from "@/lib/utils";
import React from "react";

export interface LicenseCardSurfaceProps {
  className?: string;
  children: React.ReactNode;
}

export function LicenseCardSurface({ className, children }: LicenseCardSurfaceProps) {
  return (
    <section
      className={cn(
        "tw-relative tw-isolate tw-flex tw-flex-col tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-[color:color-mix(in_srgb,var(--interactive-accent)_16%,transparent)] tw-bg-interactive-accent/10",
        "tw-shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_12px_32px_color-mix(in_srgb,var(--interactive-accent)_16%,transparent)]",
        className
      )}
    >
      <CopilotBrandIcon className="tw-absolute -tw-right-10 -tw-top-12 tw-z-[-1] tw-size-[220px] tw-text-accent tw-opacity-10" />
      {children}
    </section>
  );
}
