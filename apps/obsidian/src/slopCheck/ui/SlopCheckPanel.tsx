import { Button, TextButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MarkLine } from "@/slopCheck/ui/MarkLine";
import { patternName, smellOf, type Lang } from "@/slopCheck/ui/patterns";
import { SlopCheckStart } from "@/slopCheck/ui/SlopCheckStart";
import { SlopMarkCard } from "@/slopCheck/ui/SlopMarkCard";
import {
  FAILURES,
  type SlopCheckFailure,
  type SlopCheckState,
  type SlopMark,
  type SlopPanel,
  type SlopReading,
} from "@/slopCheck/ui/slopCheckState";
import { Loader2, X } from "lucide-react";
import React, { memo, useEffect, useId, useRef } from "react";

export interface SlopCheckPanelActions {
  onCheck: () => void;
  onStop: () => void;
  onToggleMark: (mark: SlopMark) => void;
  onDismiss: (mark: SlopMark) => void;
  onRestoreDismissed: () => void;
  onRetry: () => void;
  onOpenLicenseSettings: () => void;
}

export interface SlopCheckPanelProps extends SlopCheckPanelActions {
  panel: SlopPanel;
}

interface MarkRowProps extends Pick<SlopCheckPanelActions, "onToggleMark" | "onDismiss"> {
  mark: SlopMark;
  lang: Lang;
  isOpen: boolean;
}

const MarkRow = memo(function MarkRow({
  mark,
  lang,
  isOpen,
  onToggleMark,
  onDismiss,
}: MarkRowProps) {
  const rowRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (isOpen) rowRef.current?.scrollIntoView({ block: "nearest" });
  }, [isOpen]);
  return (
    <li
      ref={rowRef}
      className={cn(
        "tw-rounded-lg tw-border tw-border-solid tw-border-transparent",
        isOpen && "tw-border-border tw-bg-primary tw-shadow-sm"
      )}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        className={cn(
          "clickable-icon tw-flex tw-h-auto tw-w-full tw-flex-col tw-items-start tw-justify-start tw-gap-1.5 tw-whitespace-normal tw-rounded-lg tw-border-none tw-bg-transparent tw-p-2.5 tw-text-left tw-text-ui-small tw-leading-normal tw-text-normal tw-shadow-none hover:tw-text-normal",
          isOpen ? "hover:tw-bg-transparent" : "hover:tw-bg-modifier-hover"
        )}
        onClick={() => onToggleMark(mark)}
      >
        <span className={cn("tw-break-words", !isOpen && "tw-line-clamp-2")}>
          {mark.pieces.map(({ text }) => text).join(" · ")}
        </span>
        {!isOpen && (
          <span className="tw-flex tw-items-center tw-gap-2 tw-text-muted">
            <MarkLine strength={mark.strength} />
            {patternName(mark.pattern, lang)}
          </span>
        )}
      </button>
      {isOpen && (
        <div className="tw-px-2.5 tw-pb-2.5">
          <SlopMarkCard mark={mark} lang={lang} onDismiss={() => onDismiss(mark)} />
        </div>
      )}
    </li>
  );
});

function Marks({
  reading,
  openedId,
  onToggleMark,
  onDismiss,
}: { reading: SlopReading; openedId?: string } & Pick<
  SlopCheckPanelActions,
  "onToggleMark" | "onDismiss"
>) {
  const headingId = useId();
  const { lang, marks } = reading;
  if (marks.length === 0) return <div className="tw-px-2.5">Nothing to mark</div>;
  return (
    <div>
      <div id={headingId} className="tw-px-2.5 tw-pb-1 tw-text-muted">
        {marks.length === 1 ? "1 mark" : `${marks.length.toLocaleString("en")} marks`}
      </div>
      <ul aria-labelledby={headingId} className="tw-m-0 tw-list-none tw-p-0">
        {marks.map((mark) => (
          <MarkRow
            key={mark.id}
            mark={mark}
            lang={lang}
            isOpen={mark.id === openedId}
            onToggleMark={onToggleMark}
            onDismiss={onDismiss}
          />
        ))}
      </ul>
    </div>
  );
}

function Score({ score, isSettling }: { score: number; isSettling: boolean }) {
  return (
    <div className={cn("tw-transition-opacity", isSettling && "tw-opacity-50")}>
      <div className="tw-flex tw-items-baseline tw-gap-2">
        <span className="tw-text-3xl tw-font-bold tw-tabular-nums">{score}</span>
        <span className="tw-text-ui-medium tw-font-semibold">{smellOf(score)}</span>
        <span className="tw-ml-auto tw-text-muted">Slop score</span>
      </div>
      <div
        aria-hidden="true"
        className="tw-mt-2 tw-h-1.5 tw-overflow-hidden tw-rounded-sm tw-bg-[var(--background-modifier-border)]"
      >
        <div
          className="tw-h-full tw-rounded-sm tw-bg-[var(--color-orange)]"
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
}

function FailureMessage({
  failure,
  lead,
  onRetry,
  onOpenLicenseSettings,
}: { failure: SlopCheckFailure; lead?: string } & Pick<
  SlopCheckPanelActions,
  "onRetry" | "onOpenLicenseSettings"
>) {
  return (
    <div role="alert" className="tw-flex tw-flex-col tw-items-start tw-gap-2">
      <span>
        {lead} {FAILURES[failure]}
      </span>
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        {failure === "license" && (
          <Button variant="secondary" size="sm" onClick={onOpenLicenseSettings}>
            Open license settings
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

function Status({
  state,
  ...actions
}: { state: SlopCheckState } & Pick<SlopCheckPanelActions, "onRetry" | "onOpenLicenseSettings">) {
  switch (state.kind) {
    case "nothingToCheck":
      return <div>There’s nothing to check yet. Write a sentence or two first.</div>;
    case "otherLanguage":
      return (
        <div>
          The AI slop check reads English and Chinese, and this note is mostly in another language.
        </div>
      );
    case "checking":
      return (
        <div role="status" className="tw-flex tw-items-center tw-gap-2 tw-text-muted">
          <Loader2 aria-hidden="true" className="tw-size-4 tw-animate-spin" />
          {state.checked === 0
            ? `Checking ${state.sentences} ${state.sentences === 1 ? "sentence" : "sentences"}`
            : `Checked ${state.checked} of ${state.sentences} sentences`}
        </div>
      );
    case "failed":
      return <FailureMessage failure={state.failure} {...actions} />;
    case "ready":
      return (
        <>
          <Score score={state.reading.score} isSettling={state.recheck === "running"} />
          {state.recheck !== "none" && state.recheck !== "running" && (
            <FailureMessage
              failure={state.recheck}
              lead="Your latest changes aren’t checked yet."
              {...actions}
            />
          )}
        </>
      );
  }
}

function AboutTheScore({
  reading: { dismissed, lang, unmarked },
  onRestoreDismissed,
}: { reading: SlopReading } & Pick<SlopCheckPanelActions, "onRestoreDismissed">) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-2 tw-px-2.5 tw-text-ui-smaller tw-text-muted">
      {dismissed > 0 && (
        <div className="tw-flex tw-items-center tw-gap-2">
          {dismissed === 1 ? "1 mark dismissed" : `${dismissed} marks dismissed`}
          <TextButton onClick={onRestoreDismissed}>Show again</TextButton>
        </div>
      )}
      {unmarked.length > 0 && (
        <div>
          In the score, but too faint to mark:{" "}
          {unmarked.map((pattern) => patternName(pattern, lang)).join(", ")}
        </div>
      )}
      <div>
        The slop score says how much this note sounds like AI slop to a reader. It can’t tell who
        wrote the note, and a low score doesn’t mean an AI detector will pass it. Marks are
        suggestions, because people use these patterns too.
      </div>
    </div>
  );
}

function OpenCheck({
  panel: { note, state, openedId },
  onStop,
  ...actions
}: { panel: Extract<SlopPanel, { kind: "open" }> } & Omit<SlopCheckPanelActions, "onCheck">) {
  return (
    <div className="tw-flex tw-size-full tw-flex-col">
      <div className="tw-flex tw-flex-col tw-gap-3 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-border tw-px-4 tw-pb-4 tw-pt-2">
        <div className="tw-flex tw-items-center tw-gap-2">
          <div
            className="tw-min-w-0 tw-flex-1 tw-truncate tw-font-medium tw-text-muted"
            title={note}
          >
            {note}
          </div>
          <Button
            variant="ghost2"
            size="icon"
            aria-label="Stop checking this note"
            onClick={onStop}
          >
            <X className="tw-size-4" />
          </Button>
        </div>
        <Status state={state} {...actions} />
      </div>
      {state.kind === "ready" && (
        <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-gap-4 tw-overflow-y-auto tw-px-1.5 tw-pb-6 tw-pt-3">
          <Marks reading={state.reading} openedId={openedId} {...actions} />
          <AboutTheScore reading={state.reading} {...actions} />
        </div>
      )}
    </div>
  );
}

export function SlopCheckPanel({ panel, onCheck, ...actions }: SlopCheckPanelProps) {
  if (panel.kind === "open") return <OpenCheck panel={panel} {...actions} />;
  return (
    <div className="tw-flex tw-size-full tw-flex-col tw-gap-4 tw-overflow-y-auto tw-p-4">
      {panel.kind === "noNote" ? (
        <div className="tw-text-muted">Open a note to check it for AI slop.</div>
      ) : (
        <SlopCheckStart longNote={panel.longNote} onCheck={onCheck} />
      )}
    </div>
  );
}
