import { ChatProjectTag } from "@/agentMode/ui/ChatProjectTag";
import { MiyoSetupButtons, MiyoSetupGuidance } from "@/components/chat-components/ui/GuidancePanel";
import { cn } from "@/lib/utils";
import { Archive, CircleX, File, LoaderCircle, Search } from "lucide-react";
import React, { useEffect, useId, useRef } from "react";

export type AiScoreTone = "strong" | "possible" | "weak";

export interface CopilotSearchRow {
  readonly id: string;
  readonly name: string;
  readonly badge: string | null;
  readonly folder: string;
  readonly score: { readonly percent: number; readonly tone: AiScoreTone } | null;
}

export interface CopilotSearchEntry {
  readonly id: string;
  readonly icon: React.ReactNode;
  readonly title: string;
  readonly project: string | null;
  readonly archived: boolean;
  readonly time: string | null;
  readonly meta: string;
  readonly body: string | null;
  run(ownerWindow: Window): void;
}

export type CopilotSearchGroupContent =
  | { readonly entries: readonly CopilotSearchEntry[] }
  | { readonly notes: readonly CopilotSearchRow[] }
  | { readonly message: string }
  | { readonly loading: true }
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
  readonly heading: string;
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
      </div>
      {row.folder && (
        <div className="tw-truncate tw-text-ui-smaller tw-text-faint">{row.folder}</div>
      )}
    </>
  );
}

function EntryRowText({ entry }: { entry: CopilotSearchEntry }) {
  return (
    <>
      <span className={ICON_BOX_CLASS}>{entry.icon}</span>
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
    </>
  );
}

const ROW_LINE_CLASS = "tw-items-center tw-gap-2.5 tw-rounded-[6px] tw-py-[7px]";
const PLACEHOLDER_CLASS = "tw-block tw-rounded-[5px] tw-bg-modifier-hover";
const PLACEHOLDER_WIDTHS = ["tw-w-[150px]", "tw-w-[110px]", "tw-w-[130px]"];

interface SearchGroupsProps {
  id: string;
  groups: readonly CopilotSearchGroup[];
  activeIndex: number;
  onHighlight: (index: number) => void;
  onChoose: (index: number, event: React.MouseEvent) => void;
}

function SearchGroups({ id, groups, activeIndex, onHighlight, onChoose }: SearchGroupsProps) {
  const option = { id, activeIndex, onHighlight, onChoose };
  let next = 0;
  const rendered = groups.map(({ heading, content }, groupIndex) => {
    const first = next;
    next += "entries" in content ? content.entries.length : 0;
    next += "notes" in content ? content.notes.length : 0;
    return (
      <div
        key={heading}
        role="group"
        aria-labelledby={`${id}-group-${groupIndex}`}
        aria-busy={"loading" in content}
        className="tw-flex tw-flex-col tw-gap-0.5"
      >
        <div id={`${id}-group-${groupIndex}`} className={HEADING_CLASS}>
          {heading}
        </div>
        {"entries" in content &&
          content.entries.map((entry, index) => (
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
          content.notes.map((row, index) => (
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
        {"loading" in content &&
          PLACEHOLDER_WIDTHS.map((width) => (
            <div key={width} className={cn("tw-flex tw-px-3", ROW_LINE_CLASS)}>
              <span className={cn(PLACEHOLDER_CLASS, "tw-size-5 tw-shrink-0")} />
              <span className="tw-flex tw-flex-col tw-gap-1.5">
                <span className={cn(PLACEHOLDER_CLASS, "tw-h-2.5", width)} />
                <span className={cn(PLACEHOLDER_CLASS, "tw-h-2 tw-w-16")} />
              </span>
            </div>
          ))}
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
      {entry.body && <p className="tw-mb-0 tw-mt-3 tw-whitespace-pre-wrap">{entry.body}</p>}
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
}: CopilotSearchDialogProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const optionCount = groups
    ? groups.reduce(
        (count, { content }) =>
          count +
          ("entries" in content ? content.entries.length : 0) +
          ("notes" in content ? content.notes.length : 0),
        0
      )
    : rows.length;
  const entryCount =
    groups?.reduce(
      (count, { content }) => count + ("entries" in content ? content.entries.length : 0),
      0
    ) ?? 0;
  const activeId = optionCount > 0 ? `${id}-option-${activeIndex}` : undefined;
  const headingShown = !groups && heading !== null && rows.length > 0;

  // On the new home the notes land under rows the user may be reading, so only a newly typed query brings the list back into place.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
  const shownList = groups ? query : rows;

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
              // On the new home the chats and actions above the notes are already the typed query's, so only the notes group shows that it waits.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1142
              loading && !groups && "tw-opacity-60"
            )}
          >
            {(groups ? groups.length === 0 : rows.length === 0) ? (
              <div className="tw-px-3 tw-py-6 tw-text-muted">{emptyText}</div>
            ) : groups ? (
              <SearchGroups
                id={id}
                groups={groups}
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
      <div className="copilot-divider-t tw-flex tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-px-4 tw-py-2 tw-text-ui-smaller tw-text-faint">
        <KeyHint keys="↑↓" action="to navigate" />
        <KeyHint keys="↵" action="to open" />
        {/* Chats and actions open in Copilot Chat rather than a workspace tab, so only a note offers a new tab.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1142 */}
        {activeIndex >= entryCount && <KeyHint keys={`${modKey}↵`} action="to open in new tab" />}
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
