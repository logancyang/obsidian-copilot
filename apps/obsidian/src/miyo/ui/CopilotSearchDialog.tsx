import { ChatProjectTag } from "@/agentMode/ui/ChatProjectTag";
import { MiyoSetupButtons, MiyoSetupGuidance } from "@/components/chat-components/ui/GuidancePanel";
import { cn } from "@/lib/utils";
import { Archive, CircleX, File, LoaderCircle, Search, Sparkles, Info } from "lucide-react";
import React, { useEffect, useId, useRef, useState } from "react";

export type AiScoreTone = "strong" | "possible" | "weak";

export type CopilotSearchType = "all" | "notes" | "chats" | "actions" | "teammates" | "projects";

export const COPILOT_SEARCH_TYPES: readonly { type: CopilotSearchType; label: string }[] = [
  { type: "all", label: "All" },
  { type: "notes", label: "Notes" },
  { type: "chats", label: "Chats" },
  { type: "actions", label: "Actions" },
  { type: "teammates", label: "Teammates" },
  { type: "projects", label: "Projects" },
];

export interface CopilotSearchRow {
  readonly id: string;
  readonly name: string;
  readonly badge: string | null;
  readonly folder: string;
  readonly score: { readonly percent: number; readonly tone: AiScoreTone } | null;
  readonly time?: string;
}

export interface CopilotSearchEntry {
  readonly id: string;
  readonly icon: React.ReactNode;
  readonly title: string;
  readonly subtitle?: string;
  readonly project: string | null;
  readonly archived: boolean;
  readonly time: string | null;
  readonly meta: string;
  readonly body: string | null;
  readonly bodyFaded?: boolean;
  run(ownerWindow: Window): void;
}

export type CopilotSearchGroupContent =
  | { readonly entries: readonly CopilotSearchEntry[] }
  | { readonly notes: readonly CopilotSearchRow[] }
  | { readonly message: string }
  | { readonly miyoSetup: MiyoSetup };

export interface MiyoSetup {
  readonly remote: boolean;
  readonly downloadUrl: string;
  readonly onSetUp: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

// Mobile can't discover a Miyo running on the device, so there it connects only to a Miyo server's address.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1113
function miyoSetupDescription(remote: boolean): string {
  return remote
    ? "On mobile, connect to Miyo on a remote server in Copilot settings to search notes by meaning."
    : "Download Miyo, then connect it in Copilot settings to search notes by meaning.";
}

export interface CopilotSearchGroup {
  readonly heading: string | null;
  readonly content: CopilotSearchGroupContent;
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
  groups?: readonly CopilotSearchGroup[];
  previewEntry?: CopilotSearchEntry | null;
  type?: CopilotSearchType;
  boost?: { enabled: boolean; onClick: () => void };
  onTypeChange?: (type: CopilotSearchType) => void;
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
  "[&[type=text]:focus]:tw-shadow-none [&[type=text]:hover]:tw-bg-transparent [&[type=text]]:tw-h-7 [&[type=text]]:tw-border-none [&[type=text]]:tw-bg-transparent [&[type=text]]:tw-p-0 [&[type=text]]:tw-text-ui-medium [&[type=text]]:tw-shadow-none"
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

const HEADING_CLASS = "tw-px-3 tw-pb-1 tw-pt-1.5 tw-text-ui-smaller tw-font-medium tw-text-faint";
const BADGE_CLASS =
  "tw-shrink-0 tw-rounded-sm tw-border tw-border-solid tw-border-border tw-bg-modifier-hover tw-px-1 tw-text-ui-smaller tw-text-muted";
const ICON_BOX_CLASS =
  "tw-flex tw-size-5 tw-shrink-0 tw-items-center tw-justify-center tw-text-muted";

interface SearchOptionProps {
  id: string;
  index: number;
  activeIndex: number;
  className: string;
  onHighlight: (index: number) => void;
  onChoose: (index: number, event: React.MouseEvent) => void;
  children: React.ReactNode;
}

function SearchOption({
  id,
  index,
  activeIndex,
  className,
  onHighlight,
  onChoose,
  children,
}: SearchOptionProps) {
  return (
    <div
      id={`${id}-option-${index}`}
      role="option"
      aria-selected={index === activeIndex}
      onMouseMove={() => index !== activeIndex && onHighlight(index)}
      onClick={(event) => onChoose(index, event)}
      className={cn(
        "tw-flex tw-cursor-pointer tw-scroll-my-2 tw-rounded-md tw-px-3",
        className,
        index === activeIndex && "tw-bg-modifier-hover"
      )}
    >
      {children}
    </div>
  );
}

function NoteRowText({ row }: { row: CopilotSearchRow }) {
  return (
    <>
      <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2">
        <span className="tw-truncate tw-text-normal">{row.name}</span>
        {row.badge && <span className={BADGE_CLASS}>{row.badge}</span>}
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
        {row.time && (
          <span className="tw-ml-auto tw-shrink-0 tw-pl-2 tw-text-ui-smaller tw-text-muted">
            {row.time}
          </span>
        )}
      </div>
      {row.folder && (
        <div className="tw-truncate tw-text-ui-smaller tw-text-faint">{row.folder}</div>
      )}
    </>
  );
}

function EntryRowText({ entry }: { entry: CopilotSearchEntry }) {
  const line = (
    <span className="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-2">
      <span className="tw-truncate tw-text-normal">{entry.title}</span>
      {entry.project && <ChatProjectTag name={entry.project} />}
      {entry.time && (
        <span className="tw-ml-auto tw-flex tw-shrink-0 tw-items-center tw-gap-1.5 tw-pl-2 tw-text-ui-smaller tw-text-muted">
          {entry.archived && (
            <span className="tw-flex tw-text-faint tw-opacity-60">
              <Archive aria-hidden="true" className="tw-size-3" />
              <span className="tw-sr-only">Archived</span>
            </span>
          )}
          {entry.time}
        </span>
      )}
    </span>
  );
  return (
    <>
      <span className={ICON_BOX_CLASS}>{entry.icon}</span>
      {entry.subtitle ? (
        <span className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-px">
          {line}
          <span className="tw-truncate tw-text-ui-smaller tw-text-faint">{entry.subtitle}</span>
        </span>
      ) : (
        line
      )}
    </>
  );
}

const ROW_LINE_CLASS = "tw-items-center tw-gap-2.5 tw-rounded-[6px] tw-py-[7px]";
const OPTION_STEP = 50;

function optionsIn(content: CopilotSearchGroupContent): number {
  return (
    ("entries" in content ? content.entries.length : 0) +
    ("notes" in content ? content.notes.length : 0)
  );
}

interface SearchGroupsProps {
  id: string;
  groups: readonly CopilotSearchGroup[];
  limit: number;
  activeIndex: number;
  onHighlight: (index: number) => void;
  onChoose: (index: number, event: React.MouseEvent) => void;
}

function SearchGroups({
  id,
  groups,
  limit,
  activeIndex,
  onHighlight,
  onChoose,
}: SearchGroupsProps) {
  const option = { id, activeIndex, onHighlight, onChoose };
  let next = 0;
  const rendered = groups.map(({ heading, content }, groupIndex) => {
    const first = next;
    next += optionsIn(content);
    if (first >= limit) return null;
    const shown = limit - first;
    return (
      <div
        key={heading ?? groupIndex}
        role="group"
        aria-labelledby={heading === null ? undefined : `${id}-group-${groupIndex}`}
        className="tw-flex tw-flex-col tw-gap-0.5"
      >
        {heading !== null && (
          <div id={`${id}-group-${groupIndex}`} className={HEADING_CLASS}>
            {heading}
          </div>
        )}
        {"entries" in content &&
          content.entries.slice(0, shown).map((entry, index) => (
            <SearchOption
              key={entry.id}
              {...option}
              index={first + index}
              className={ROW_LINE_CLASS}
            >
              <EntryRowText entry={entry} />
            </SearchOption>
          ))}
        {"notes" in content &&
          content.notes.slice(0, shown).map((row, index) => (
            <SearchOption key={row.id} {...option} index={first + index} className={ROW_LINE_CLASS}>
              <span className={ICON_BOX_CLASS}>
                <File aria-hidden="true" className="tw-size-4" />
              </span>
              <span className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-px">
                <NoteRowText row={row} />
              </span>
            </SearchOption>
          ))}
        {"message" in content && (
          <div className="tw-px-3 tw-pb-2 tw-pt-1.5 tw-text-muted">{content.message}</div>
        )}
        {"miyoSetup" in content && (
          <div className="tw-flex tw-flex-col tw-gap-2 tw-px-3 tw-pb-2 tw-pt-1.5 tw-leading-normal tw-text-muted">
            <span>{miyoSetupDescription(content.miyoSetup.remote)}</span>
            <span className="tw-flex tw-flex-wrap tw-gap-1.5">
              <MiyoSetupButtons
                downloadUrl={content.miyoSetup.downloadUrl}
                onSetUp={content.miyoSetup.onSetUp}
              />
            </span>
          </div>
        )}
      </div>
    );
  });
  return <>{rendered}</>;
}

function EntryPreview({ entry }: { entry: CopilotSearchEntry }) {
  return (
    <div className="tw-text-ui-medium tw-leading-relaxed tw-text-normal">
      <div className="tw-flex tw-items-center tw-gap-2 tw-text-lg tw-font-bold">
        <span className={ICON_BOX_CLASS}>{entry.icon}</span>
        <span className="tw-min-w-0">{entry.title}</span>
      </div>
      <div className="tw-mt-1 tw-text-ui-smaller tw-text-muted">{entry.meta}</div>
      {entry.body && (
        <p
          className={cn(
            "tw-mb-0 tw-mt-3 tw-whitespace-pre-wrap",
            entry.bodyFaded && "tw-text-faint"
          )}
        >
          {entry.body}
        </p>
      )}
    </div>
  );
}

interface TypeRowProps {
  type: CopilotSearchType;
  onTypeChange: (type: CopilotSearchType) => void;
}

function TypeRow({ type, onTypeChange }: TypeRowProps) {
  const types = COPILOT_SEARCH_TYPES;
  const labelId = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const pickBeside = (index: number, step: number) => {
    const next = (index + step + types.length) % types.length;
    buttons.current[next]?.focus();
    onTypeChange(types[next].type);
  };
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelId}
      className="copilot-divider-b tw-flex tw-shrink-0 tw-gap-1 tw-px-3 tw-py-2"
    >
      <span id={labelId} className="tw-sr-only">
        Search in
      </span>
      {types.map((option, index) => (
        <button
          key={option.type}
          ref={(button) => {
            buttons.current[index] = button;
          }}
          type="button"
          role="radio"
          aria-checked={option.type === type}
          tabIndex={option.type === type ? 0 : -1}
          // A click on a type keeps the cursor in the search box, so the user goes on typing without clicking back into it.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onTypeChange(option.type)}
          onKeyDown={(event) => {
            const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
            if (step === 0) return;
            event.preventDefault();
            pickBeside(index, step);
          }}
          className={cn(
            "clickable-icon tw-h-[26px] tw-rounded-full tw-px-2.5 tw-py-0 tw-text-ui-small focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring",
            option.type === type
              ? "tw-bg-modifier-hover tw-font-medium tw-text-normal"
              : "tw-text-muted"
          )}
        >
          {option.label}
        </button>
      ))}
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
  groups,
  previewEntry = null,
  boost,
  type,
  onTypeChange,
}: CopilotSearchDialogProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const optionCount = groups
    ? groups.reduce((count, { content }) => count + optionsIn(content), 0)
    : rows.length;
  const activeId = optionCount > 0 ? `${id}-option-${activeIndex}` : undefined;
  const headingShown = !groups && heading !== null && rows.length > 0;

  const shownList = groups ?? rows;
  // Thousands of matching chats drawn at once froze Obsidian for most of a second, so a list draws 50 options at a
  // time as it is scrolled, and always every option up to the highlighted one. https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  const [drawn, setDrawn] = useState({ list: shownList, count: OPTION_STEP });
  if (drawn.list !== shownList) setDrawn({ list: shownList, count: OPTION_STEP });
  const limit = Math.max(drawn.count, activeIndex + 1);

  // A new list keeps the old list's scroll offset, so with the first row still highlighted it could sit out of view while Enter opens it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1109
  useEffect(() => {
    if (!activeId) return;
    const list = listRef.current;
    // Scrolling the first row into view left the heading above it cut off when the highlight wrapped back to the top.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1111
    if (activeIndex === 0 && list?.parentElement) list.parentElement.scrollTop = 0;
    else list?.querySelector(`[id="${activeId}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activeId, activeIndex, shownList]);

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
          aria-expanded={optionCount > 0}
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
        {boost && (
          <button
            type="button"
            aria-pressed={boost.enabled}
            onClick={boost.onClick}
            className={cn(
              "clickable-icon tw-flex tw-shrink-0 tw-items-center tw-gap-1 tw-rounded-full tw-px-2 tw-py-1 tw-text-ui-small",
              boost.enabled
                ? "tw-bg-gradient-to-r tw-from-purple-rgb/20 tw-via-pink-rgb/10 tw-to-cyan-rgb/20 tw-font-medium tw-text-accent"
                : "tw-text-muted hover:tw-text-normal"
            )}
          >
            <Sparkles
              aria-hidden="true"
              className={cn("tw-size-3.5", boost.enabled && "tw-fill-current tw-text-accent")}
            />
            {boost.enabled ? "AI boost" : "AI boost is off"}
            {!boost.enabled && <Info aria-hidden="true" className="tw-size-3.5" />}
          </button>
        )}
      </SearchBar>
      {type && onTypeChange && <TypeRow type={type} onTypeChange={onTypeChange} />}
      <div className="tw-flex tw-min-h-0 tw-flex-1">
        <div
          onScroll={(event) => {
            const scroller = event.currentTarget;
            if (limit >= optionCount) return;
            if (
              scroller.scrollTop + scroller.clientHeight >=
              scroller.scrollHeight - scroller.clientHeight
            ) {
              setDrawn({ list: shownList, count: limit + OPTION_STEP });
            }
          }}
          className={cn(
            "tw-w-full tw-overflow-y-auto tw-p-2",
            "@[40rem]/search:tw-w-96 @[40rem]/search:tw-shrink-0",
            "@[40rem]/search:tw-border-0 @[40rem]/search:tw-border-r @[40rem]/search:tw-border-solid @[40rem]/search:tw-border-border"
          )}
        >
          {headingShown && (
            <div id={`${id}-heading`} className={HEADING_CLASS}>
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
              groups && "tw-text-ui-small tw-leading-[1.4]",
              loading && "tw-opacity-60"
            )}
          >
            {(groups ? groups.length === 0 : rows.length === 0) ? (
              <div className="tw-px-3 tw-py-6 tw-text-muted">{emptyText}</div>
            ) : groups ? (
              <SearchGroups
                id={id}
                groups={groups}
                limit={limit < optionCount ? limit : Infinity}
                activeIndex={activeIndex}
                onHighlight={onHighlight}
                onChoose={onChoose}
              />
            ) : (
              rows.map((row, index) => (
                <SearchOption
                  key={row.id}
                  id={id}
                  index={index}
                  activeIndex={activeIndex}
                  onHighlight={onHighlight}
                  onChoose={onChoose}
                  className="tw-flex-col tw-gap-0.5 tw-py-2"
                >
                  <NoteRowText row={row} />
                </SearchOption>
              ))
            )}
          </div>
        </div>
        <div
          ref={previewRef}
          className="tw-hidden tw-min-w-0 tw-flex-1 tw-overflow-y-auto tw-px-8 tw-pb-7 tw-pt-5 @[40rem]/search:tw-block"
        >
          {previewEntry && <EntryPreview entry={previewEntry} />}
        </div>
      </div>
      {!groups && (
        <div className="copilot-divider-t tw-flex tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-px-4 tw-py-2 tw-text-ui-smaller tw-text-faint">
          <KeyHint keys="↑↓" action="to navigate" />
          <KeyHint keys="↵" action="to open" />
          <KeyHint keys={`${modKey}↵`} action="to open in new tab" />
          <KeyHint keys="esc" action="to dismiss" />
        </div>
      )}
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
          description={miyoSetupDescription(remote)}
          downloadUrl={miyoDownloadUrl}
          onSetUp={onSetUp}
        />
      </div>
    </div>
  );
}
