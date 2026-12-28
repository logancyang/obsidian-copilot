import { Button } from "@/components/ui/button";
import { AI_PATTERNS, patternName, type Lang } from "@/slopCheck/ui/patterns";
import { MarkLine, STRENGTH_LABELS } from "@/slopCheck/ui/MarkLine";
import type { SlopMark } from "@/slopCheck/ui/slopCheckState";
import React from "react";

interface SlopMarkCardProps {
  mark: Pick<SlopMark, "pattern" | "strength">;
  lang: Lang;
  titleId?: string;
  onDismiss?: () => void;
}

export function SlopMarkCard({ mark, lang, titleId, onDismiss }: SlopMarkCardProps) {
  const { meaning, fix } = AI_PATTERNS[mark.pattern];
  return (
    <div className="tw-flex tw-flex-col tw-gap-2 tw-text-ui-small">
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-3">
        <div id={titleId} className="tw-break-keep tw-font-semibold tw-text-normal">
          {patternName(mark.pattern, lang)}
        </div>
        <span className="tw-flex tw-shrink-0 tw-items-center tw-gap-1.5 tw-text-ui-smaller tw-text-muted">
          <MarkLine strength={mark.strength} />
          {STRENGTH_LABELS[mark.strength]}
        </span>
      </div>
      <div className="tw-text-normal">{meaning}</div>
      <div className="tw-rounded-md tw-bg-secondary tw-p-2 tw-text-normal">
        <span className="tw-font-medium">Try this: </span>
        {fix}
      </div>
      {onDismiss && (
        <div className="tw-flex tw-justify-end">
          <Button variant="secondary" size="sm" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      )}
    </div>
  );
}
