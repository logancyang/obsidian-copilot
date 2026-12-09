import { MiyoSetupGuidance } from "@/components/chat-components/ui/GuidancePanel";
import { cn } from "@/lib/utils";
import { CircleX, LoaderCircle, Search } from "lucide-react";
import React, { useEffect, useId, useRef } from "react";

export type AiScoreTone = "strong" | "possible" | "weak";

export interface CopilotSearchRow {
  readonly id: string;
  readonly name: string;
  readonly badge: string | null;
  readonly folder: string;
  readonly score: { readonly percent: number; readonly tone: AiScoreTone } | null;
}

export interface CopilotSearchDialogProps {
  query: string;
  placeholder: string;
  rows: readonly CopilotSearchRow[];
  heading: string | null;
  activeIndex: number;
  loading: boolean;
  emptyText: string;
  modKey: string;
  mountPreview: ((pane: HTMLElement) => () => void) | null;
  onQueryChange: (query: string) => void;
  onClear: () => void;
  onHighlight: (index: number) => void;
  onChoose: (index: number, event: React.MouseEvent) => void;
}

// Obsidian's light-theme green and yellow read at about 2:1 on white, so the light theme darkens them toward the text color.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/516
const AI_SCORE_TONE_CLASS: Record<AiScoreTone, string> = {
  strong:
    "tw-text-success [.theme-light_&]:tw-text-[color:color-mix(in_srgb,var(--text-success)_50%,var(--text-normal))]",
  possible:
    "tw-text-[color:var(--color-yellow)] [.theme-light_&]:tw-text-[color:color-mix(in_srgb,var(--color-yellow)_50%,var(--text-normal))]",
  weak: "tw-text-muted",
};

const SEARCH_INPUT_CLASS = cn(
  "tw-min-w-0 tw-flex-1 tw-text-normal placeholder:tw-text-faint",
  "[&[type=text]:focus]:tw-shadow-none [&[type=text]:hover]:tw-bg-transparent [&[type=text]]:tw-h-auto [&[type=text]]:tw-border-none [&[type=text]]:tw-bg-transparent [&[type=text]]:tw-p-0 [&[type=text]]:tw-text-ui-medium [&[type=text]]:tw-shadow-none"
);

function SearchBar({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "copilot-divider-b tw-flex tw-items-center tw-gap-2.5 tw-px-4 tw-py-3",
        "[.is-mobile_&]:tw-pr-12"
      )}
    >
      <Search aria-hidden="true" className="tw-size-4 tw-shrink-0 tw-text-faint" />
      {children}
    </div>
  );
}

function KeyHint({ keys, action }: { keys: string; action: string }) {
  return (
    <span>
      <kbd className="tw-font-sans tw-font-semibold tw-text-muted">{keys}</kbd> {action}
    </span>
  );
}

export function CopilotSearchDialog({
  query,
  placeholder,
  rows,
  heading,
  activeIndex,
  loading,
  emptyText,
  modKey,
  mountPreview,
  onQueryChange,
  onClear,
  onHighlight,
  onChoose,
}: CopilotSearchDialogProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const activeId = rows.length > 0 ? `${id}-option-${activeIndex}` : undefined;
  const headingShown = heading !== null && rows.length > 0;

  // A new list keeps the old list's scroll offset, so with the first row still highlighted it could sit out of view while Enter opens it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1109
  useEffect(() => {
    if (!activeId) return;
    const list = listRef.current;
    // Scrolling the first row into view left the heading above it cut off when the highlight wrapped back to the top.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1111
    if (activeIndex === 0 && list?.parentElement) list.parentElement.scrollTop = 0;
    else list?.querySelector(`[id="${activeId}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activeId, activeIndex, rows]);

  useEffect(() => {
    const pane = previewRef.current;
    return pane && mountPreview ? mountPreview(pane) : undefined;
  }, [mountPreview]);

  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-@container/search">
      <SearchBar>
        <label id={`${id}-label`} htmlFor={`${id}-input`} className="tw-sr-only">
          Copilot search
        </label>
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={rows.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          autoComplete="off"
          spellCheck={false}
          autoFocus
          value={query}
          placeholder={placeholder}
          onChange={(event) => onQueryChange(event.target.value)}
          className={SEARCH_INPUT_CLASS}
        />
        {(loading || query !== "") && (
          <button
            type="button"
            aria-label="Clear search"
            tabIndex={-1}
            onClick={() => {
              onClear();
              inputRef.current?.focus();
            }}
            className="clickable-icon tw-group tw-flex tw-size-7 tw-shrink-0 tw-items-center tw-justify-center tw-p-0 tw-text-faint hover:tw-text-normal"
          >
            {loading && (
              <LoaderCircle
                aria-hidden="true"
                className="tw-size-4 tw-animate-spin group-hover:tw-hidden motion-reduce:tw-animate-none"
              />
            )}
            <CircleX
              aria-hidden="true"
              className={cn("tw-size-4", loading && "tw-hidden group-hover:tw-block")}
            />
          </button>
        )}
      </SearchBar>
      <div className="tw-flex tw-min-h-0 tw-flex-1">
        <div
          className={cn(
            "tw-w-full tw-overflow-y-auto tw-p-2",
            "@[40rem]/search:tw-w-96 @[40rem]/search:tw-shrink-0",
            "@[40rem]/search:tw-border-0 @[40rem]/search:tw-border-r @[40rem]/search:tw-border-solid @[40rem]/search:tw-border-border"
          )}
        >
          {headingShown && (
            <div
              id={`${id}-heading`}
              className="tw-px-3 tw-pb-1 tw-pt-1.5 tw-text-ui-smaller tw-font-medium tw-text-faint"
            >
              {heading}
            </div>
          )}
          <div
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-labelledby={headingShown ? `${id}-heading` : `${id}-label`}
            aria-busy={loading}
            className={cn(
              "tw-flex tw-flex-col tw-gap-0.5 tw-transition-opacity",
              loading && "tw-opacity-60"
            )}
          >
            {rows.length === 0 ? (
              <div className="tw-px-3 tw-py-6 tw-text-muted">{emptyText}</div>
            ) : (
              rows.map((row, index) => (
                <div
                  key={row.id}
                  id={`${id}-option-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  onMouseMove={() => index !== activeIndex && onHighlight(index)}
                  onClick={(event) => onChoose(index, event)}
                  className={cn(
                    "tw-flex tw-cursor-pointer tw-scroll-my-2 tw-flex-col tw-gap-0.5 tw-rounded-md tw-px-3 tw-py-2",
                    index === activeIndex && "tw-bg-modifier-hover"
                  )}
                >
                  <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2">
                    <span className="tw-truncate tw-text-normal">{row.name}</span>
                    {row.badge && (
                      <span className="tw-shrink-0 tw-rounded-sm tw-border tw-border-solid tw-border-border tw-bg-modifier-hover tw-px-1 tw-text-ui-smaller tw-text-muted">
                        {row.badge}
                      </span>
                    )}
                    {row.score && (
                      <span
                        className={cn(
                          "tw-ml-auto tw-shrink-0 tw-pl-2 tw-text-ui-smaller tw-tabular-nums",
                          AI_SCORE_TONE_CLASS[row.score.tone]
                        )}
                      >
                        {row.score.percent}%
                      </span>
                    )}
                  </div>
                  {row.folder && (
                    <div className="tw-truncate tw-text-ui-smaller tw-text-faint">{row.folder}</div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
        <div
          ref={previewRef}
          className="tw-hidden tw-min-w-0 tw-flex-1 tw-overflow-y-auto tw-px-8 tw-pb-7 tw-pt-5 @[40rem]/search:tw-block"
        />
      </div>
      <div className="copilot-divider-t tw-flex tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-px-4 tw-py-2 tw-text-ui-smaller tw-text-faint">
        <KeyHint keys="↑↓" action="to navigate" />
        <KeyHint keys="↵" action="to open" />
        <KeyHint keys={`${modKey}↵`} action="to open in new tab" />
        <KeyHint keys="esc" action="to dismiss" />
      </div>
    </div>
  );
}

export interface CopilotSearchSetupDialogProps {
  placeholder: string;
  remote: boolean;
  miyoDownloadUrl: string;
  onSetUp: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export function CopilotSearchSetupDialog({
  placeholder,
  remote,
  miyoDownloadUrl,
  onSetUp,
}: CopilotSearchSetupDialogProps) {
  const id = useId();
  // Mobile can't discover a Miyo running on the device, so there it connects only to a Miyo server's address.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1113
  const description = remote
    ? "On mobile, connect to Miyo on a remote server in Copilot settings to search notes by meaning."
    : "Download Miyo, then connect it in Copilot settings to search notes by meaning.";
  return (
    <div className="tw-flex tw-h-full tw-flex-col">
      <SearchBar>
        <label htmlFor={`${id}-input`} className="tw-sr-only">
          Copilot search
        </label>
        <input
          id={`${id}-input`}
          type="text"
          disabled
          placeholder={placeholder}
          className={SEARCH_INPUT_CLASS}
        />
      </SearchBar>
      <div className="tw-flex tw-flex-1 tw-items-center tw-justify-center tw-p-4">
        <MiyoSetupGuidance
          title="Copilot search needs Miyo"
          description={description}
          downloadUrl={miyoDownloadUrl}
          onSetUp={onSetUp}
        />
      </div>
    </div>
  );
}
