import { Button, TextButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { patternName, type PatternKey } from "@/slopCheck/ui/patterns";
import { SlopScore } from "@/slopCheck/ui/SlopScore";
import { MarkLine } from "@/slopCheck/ui/MarkLine";
import type {
  PassageScore,
  SlopCheckFailure,
  SlopCheckState,
  SlopReading,
} from "@/slopCheck/ui/slopCheckState";
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import React, { useId, useState } from "react";

const FAILURES: Record<SlopCheckFailure, string> = {
  unreachable: "Brevilabs didn’t answer. Check your connection and try again.",
  license: "Brevilabs didn’t accept your license for this check.",
  limit: "You’ve reached this hour’s limit for checks. Try again later.",
};
const MAX_SEGMENTS = 40;

export interface SlopCheckActions {
  onStep: (direction: 1 | -1) => void;
  onGoToPattern: (pattern: PatternKey) => void;
  onGoToPassage: (passage: Pick<PassageScore, "from" | "to">) => void;
  onRestoreDismissed: () => void;
  onRetry: () => void;
  onOpenLicenseSettings: () => void;
  onClose: () => void;
}

export interface SlopCheckBarProps extends SlopCheckActions {
  state: SlopCheckState;
  currentMark?: number;
  startsExpanded?: boolean;
}

function segmentsOf(passages: readonly PassageScore[]): PassageScore[] {
  const size = Math.ceil(passages.length / MAX_SEGMENTS);
  return Array.from({ length: Math.ceil(passages.length / size) }, (_, i) => {
    const group = passages.slice(i * size, (i + 1) * size);
    const sentences = group.reduce((sum, passage) => sum + passage.sentences, 0);
    const score = group.reduce((sum, p) => sum + p.score * p.sentences, 0) / sentences;
    return { from: group[0].from, to: group.at(-1)!.to, sentences, score };
  });
}

function PassageStrip({
  reading,
  onGoToPassage,
}: { reading: SlopReading } & Pick<SlopCheckActions, "onGoToPassage">) {
  const headingId = useId();
  if (reading.passages.length < 2) return null;
  return (
    <div>
      <div id={headingId} className="tw-mb-1 tw-font-medium tw-text-normal">
        Where the smell is, from the top of the note to the end
      </div>
      <div role="group" aria-labelledby={headingId} className="tw-flex tw-h-5 tw-gap-0.5">
        {segmentsOf(reading.passages).map((segment) => (
          <button
            key={segment.from}
            type="button"
            aria-label={`Score ${Math.round(segment.score)}`}
            disabled={!reading.marks.some(({ from }) => from >= segment.from && from < segment.to)}
            className="clickable-icon tw-h-full tw-min-w-0 tw-basis-0 tw-overflow-hidden tw-rounded-sm tw-border-none tw-bg-[var(--background-modifier-border)] tw-p-0 tw-shadow-none hover:tw-bg-[var(--background-modifier-border)]"
            style={{ flexGrow: segment.sentences }}
            onClick={() => onGoToPassage(segment)}
          >
            <span
              className="tw-block tw-size-full tw-bg-[var(--color-orange)]"
              style={{ opacity: segment.score / 100 }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function PatternList({
  reading,
  onGoToPattern,
}: { reading: SlopReading } & Pick<SlopCheckActions, "onGoToPattern">) {
  const headingId = useId();
  if (reading.patterns.length === 0) return null;
  const most = Math.max(...reading.patterns.map(({ points }) => points));
  return (
    <div>
      <div id={headingId} className="tw-mb-1 tw-font-medium tw-text-normal">
        AI patterns, by how much they add to the score
      </div>
      <ul aria-labelledby={headingId} className="tw-m-0 tw-list-none tw-p-0">
        {reading.patterns.map(({ pattern, strength, marks, points }) => (
          <li key={pattern}>
            <button
              type="button"
              disabled={marks === 0}
              className="clickable-icon tw-flex tw-h-auto tw-w-full tw-items-center tw-justify-start tw-gap-2 tw-border-none tw-bg-transparent tw-px-1 tw-py-1.5 tw-text-left tw-text-ui-small tw-text-normal tw-shadow-none enabled:hover:tw-bg-modifier-hover"
              onClick={() => onGoToPattern(pattern)}
            >
              <MarkLine strength={strength} />
              <span className="tw-min-w-0 tw-flex-1 tw-whitespace-normal tw-break-keep">
                {patternName(pattern, reading.lang)}
              </span>
              <span aria-hidden="true" className="tw-h-1.5 tw-w-12 tw-shrink-0 tw-rounded-sm">
                <span
                  className="tw-ml-auto tw-block tw-h-full tw-min-w-0.5 tw-rounded-sm tw-bg-[var(--color-orange)]"
                  style={{ width: `${(100 * points) / most}%` }}
                />
              </span>
              <span className="tw-min-w-14 tw-shrink-0 tw-text-right tw-tabular-nums tw-text-muted">
                {marks === 0 ? "Too faint to mark" : `${marks} ${marks === 1 ? "mark" : "marks"}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Details({
  reading,
  onRestoreDismissed,
  ...actions
}: { reading: SlopReading } & Pick<
  SlopCheckActions,
  "onGoToPattern" | "onGoToPassage" | "onRestoreDismissed"
>) {
  return (
    <div className="tw-grid tw-max-h-[40vh] tw-grid-cols-1 tw-gap-x-8 tw-gap-y-3 tw-overflow-y-auto tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-border tw-px-4 tw-py-3 @[48rem]/slop:tw-grid-cols-2">
      <div className="tw-flex tw-flex-col tw-gap-3">
        <div className="tw-text-muted">
          The slop score says how much this note sounds like AI slop to a reader, from 0 to 100. It
          can’t tell who wrote the note, and a low score doesn’t mean an AI detector will pass it.
          Marks are suggestions, because people use these patterns too.
        </div>
        <PassageStrip reading={reading} onGoToPassage={actions.onGoToPassage} />
        {reading.dismissed > 0 && (
          <div className="tw-flex tw-items-center tw-gap-2 tw-text-muted">
            {reading.dismissed === 1 ? "1 mark dismissed" : `${reading.dismissed} marks dismissed`}
            <TextButton onClick={onRestoreDismissed}>Show again</TextButton>
          </div>
        )}
      </div>
      <PatternList reading={reading} onGoToPattern={actions.onGoToPattern} />
    </div>
  );
}

function FailureMessage({
  failure,
  lead,
  onRetry,
  onOpenLicenseSettings,
}: { failure: SlopCheckFailure; lead?: string } & Pick<
  SlopCheckActions,
  "onRetry" | "onOpenLicenseSettings"
>) {
  return (
    <div role="alert" className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1">
      <span>
        {lead} {FAILURES[failure]}
      </span>
      {failure === "license" && (
        <Button variant="secondary" size="sm" onClick={onOpenLicenseSettings}>
          Open license settings
        </Button>
      )}
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function Status({
  state,
  onRetry,
  onOpenLicenseSettings,
}: Pick<SlopCheckBarProps, "state" | "onRetry" | "onOpenLicenseSettings">) {
  switch (state.kind) {
    case "nothingToCheck":
      return <span>There’s nothing to check yet. Write a sentence or two first.</span>;
    case "otherLanguage":
      return (
        <span>
          The AI slop check reads English and Chinese, and this note is mostly in another language.
        </span>
      );
    case "checking":
      return (
        <span role="status" className="tw-flex tw-items-center tw-gap-2 tw-text-muted">
          <Loader2 aria-hidden="true" className="tw-size-4 tw-animate-spin" />
          {state.checked === 0
            ? `Checking ${state.sentences} ${state.sentences === 1 ? "sentence" : "sentences"}`
            : `Checked ${state.checked} of ${state.sentences} sentences`}
        </span>
      );
    case "failed":
      return (
        <FailureMessage
          failure={state.failure}
          onRetry={onRetry}
          onOpenLicenseSettings={onOpenLicenseSettings}
        />
      );
    case "ready":
      return <SlopScore score={state.reading.score} settling={state.recheck === "running"} />;
  }
}

export function SlopCheckBar({
  state,
  currentMark,
  startsExpanded = false,
  onClose,
  onStep,
  ...actions
}: SlopCheckBarProps) {
  const [expanded, setExpanded] = useState(startsExpanded);
  const detailsId = useId();
  const reading = state.kind === "ready" ? state.reading : null;
  const total = reading?.marks.length ?? 0;
  return (
    <div className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-border tw-bg-primary tw-text-ui-small tw-text-normal tw-@container/slop">
      <div className="tw-flex tw-min-h-10 tw-items-center tw-gap-2 tw-px-4 tw-py-1">
        <div className="tw-min-w-0 tw-flex-1">
          <Status state={state} {...actions} />
        </div>
        {reading && total === 0 && <span className="tw-text-muted">Nothing to mark</span>}
        {total > 0 && (
          <div className="tw-flex tw-shrink-0 tw-items-center">
            <span className="tw-pr-1 tw-tabular-nums tw-text-muted">
              {currentMark === undefined
                ? `${total} ${total === 1 ? "mark" : "marks"}`
                : `${currentMark + 1} of ${total}`}
            </span>
            <Button
              variant="ghost2"
              size="icon"
              aria-label="Previous mark"
              onClick={() => onStep(-1)}
            >
              <ChevronLeft className="tw-size-4" />
            </Button>
            <Button variant="ghost2" size="icon" aria-label="Next mark" onClick={() => onStep(1)}>
              <ChevronRight className="tw-size-4" />
            </Button>
          </div>
        )}
        <div className="tw-flex tw-shrink-0 tw-items-center">
          {reading && (
            <Button
              variant="ghost2"
              size="fit"
              aria-expanded={expanded}
              aria-controls={detailsId}
              className="tw-h-7 tw-px-2 tw-text-ui-small tw-text-muted"
              onClick={() => setExpanded(!expanded)}
            >
              Details
              <ChevronDown
                aria-hidden="true"
                className={cn("tw-size-4 tw-transition-transform", expanded && "tw-rotate-180")}
              />
            </Button>
          )}
          <Button variant="ghost2" size="icon" aria-label="Close AI slop check" onClick={onClose}>
            <X className="tw-size-4" />
          </Button>
        </div>
      </div>
      {state.kind === "ready" && state.recheck !== "none" && state.recheck !== "running" && (
        <div className="tw-px-4 tw-pb-2">
          <FailureMessage
            failure={state.recheck}
            lead="Your latest changes aren’t checked yet."
            {...actions}
          />
        </div>
      )}
      <div id={detailsId}>{expanded && reading && <Details reading={reading} {...actions} />}</div>
    </div>
  );
}
