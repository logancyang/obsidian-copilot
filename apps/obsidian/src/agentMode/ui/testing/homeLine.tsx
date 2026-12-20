import { cn } from "@/lib/utils";
import { ChevronDown, CircleSlash, Folder } from "lucide-react";
import React from "react";

export function ProjectButtonFixture({ name }: { name?: string }): React.ReactElement {
  return (
    <>
      <span className="tw-flex-1" />
      <button
        type="button"
        className="clickable-icon tw-flex tw-h-6 tw-w-auto tw-min-w-0 tw-items-center tw-gap-1.5 tw-overflow-hidden tw-rounded-[6px] tw-py-0 tw-pl-1 tw-pr-1.5 tw-text-ui-smaller tw-font-normal tw-text-muted tw-opacity-100 tw-shadow-none"
      >
        {name ? (
          <Folder className="tw-size-3.5 tw-shrink-0" />
        ) : (
          <CircleSlash className="tw-size-3.5 tw-shrink-0" />
        )}
        <span className={cn("tw-min-w-0 tw-truncate", name && "tw-font-semibold tw-text-normal")}>
          {name ?? "No project"}
        </span>
        <ChevronDown className="tw-size-3 tw-shrink-0" />
      </button>
    </>
  );
}

export function HomeComposerFixture({ text }: { text: string }): React.ReactElement {
  return (
    <div className="tw-flex tw-min-h-32 tw-flex-col tw-justify-between tw-rounded-lg tw-border tw-border-solid tw-border-border tw-bg-primary tw-px-3.5 tw-pb-2.5 tw-pt-3 tw-text-text tw-leading-[1.4] tw-shadow-[shadow:var(--shadow-s)]">
      <div className="tw-truncate tw-text-muted">{text}</div>
      <div className="tw-truncate tw-text-muted">Default (recommended) · high</div>
    </div>
  );
}

export function LandingFixture({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <div className="tw-flex tw-size-full tw-flex-col tw-overflow-y-auto tw-px-2">{children}</div>
  );
}
