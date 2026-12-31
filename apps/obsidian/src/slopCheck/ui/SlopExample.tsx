import { SlopMarkCard } from "@/slopCheck/ui/SlopMarkCard";
import React from "react";

export function SlopExample() {
  return (
    <figure className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-3">
      <p className="tw-m-0 tw-text-normal">
        We moved the meeting to Thursday.{" "}
        <span className="copilot-slop-mark" data-strength="strong">
          It isn’t a schedule change. It’s a new way of working.
        </span>
      </p>
      <SlopMarkCard mark={{ pattern: "contrast", strength: "strong" }} lang="en" />
    </figure>
  );
}
