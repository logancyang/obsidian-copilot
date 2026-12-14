import { cn } from "@/lib/utils";
import { ChevronDown, Folder } from "lucide-react";
import React from "react";

export function ProjectButtonFixture({ name }: { name?: string }): React.ReactElement {
  return (
    <>
      <span className="tw-flex-1" />
      <button
        type="button"
        className="clickable-icon tw-flex tw-h-6 tw-w-auto tw-min-w-0 tw-items-center tw-gap-1.5 tw-overflow-hidden tw-rounded-[6px] tw-py-0 tw-pl-1 tw-pr-1.5 tw-text-ui-smaller tw-font-normal tw-text-muted tw-opacity-100 tw-shadow-none"
      >
        <Folder className="tw-size-3.5 tw-shrink-0" />
        <span className={cn("tw-min-w-0 tw-truncate", name && "tw-font-semibold tw-text-normal")}>
          {name ?? "No project"}
        </span>
        <ChevronDown className="tw-size-3 tw-shrink-0" />
      </button>
    </>
  );
}
