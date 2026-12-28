import { SlopMarkCard } from "@/slopCheck/ui/SlopMarkCard";
import { SlopScore } from "@/slopCheck/ui/SlopScore";
import React, { useId } from "react";

export function SlopExample() {
  const captionId = useId();
  return (
    <figure
      aria-labelledby={captionId}
      className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-3"
    >
      <figcaption id={captionId} className="tw-text-ui-small">
        <SlopScore score={75} />
      </figcaption>
      <p className="tw-m-0 tw-text-normal">
        We moved the weekly meeting to Thursday.{" "}
        <span className="copilot-slop-mark" data-strength="strong">
          It isn’t a schedule change. It’s a new way of working.
        </span>{" "}
        <span className="copilot-slop-mark" data-strength="medium">
          Small shifts create lasting momentum.
        </span>{" "}
        The room is free until noon.
      </p>
      <div className="tw-rounded-md tw-border tw-border-solid tw-border-border tw-p-3 tw-shadow-sm">
        <SlopMarkCard mark={{ pattern: "contrast", strength: "strong" }} lang="en" />
      </div>
    </figure>
  );
}
