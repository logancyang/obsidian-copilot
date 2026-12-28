import React from "react";
import {
  ExternalLink,
  FileText,
  Folder,
  Globe,
  Hash,
  CircleDashed,
  MessageSquareText,
  TextQuote,
  TextSelect,
} from "lucide-react";
import { TFile } from "obsidian";
import { TruncatedText } from "@/components/TruncatedText";
import { getDomainFromUrl } from "@/utils";
import { cn } from "@/lib/utils";
import { ContextBadgeWrapper } from "./ContextBadgeWrapper";
import {
  type NoteSelectedTextContext,
  type QuoteContext,
  SelectedTextContext,
  WebTabContext,
  isQuoteContext,
  isWebSelectedTextContext,
} from "@/types/message";

interface BaseContextBadgeProps {
  onRemove?: () => void;
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;
}

interface ContextNoteBadgeProps extends BaseContextBadgeProps {
  note: TFile;
}

interface ContextUrlBadgeProps extends BaseContextBadgeProps {
  url: string;
}

interface ContextWebTabBadgeProps extends BaseContextBadgeProps {
  webTab: WebTabContext;
}

interface ContextTagBadgeProps extends BaseContextBadgeProps {
  tag: string;
}

interface ContextFolderBadgeProps extends BaseContextBadgeProps {
  folder: string;
}

interface ContextSelectedTextBadgeProps extends BaseContextBadgeProps {
  selectedText: SelectedTextContext;
}

interface ContextActiveNoteBadgeProps extends BaseContextBadgeProps {
  currentActiveFile: TFile | null;
}

interface FaviconOrGlobeProps {
  faviconUrl?: string;
  isLoaded?: boolean;
  className?: string;
}

function FaviconImage({ faviconUrl, className }: { faviconUrl: string; className: string }) {
  const [failed, setFailed] = React.useState(false);
  if (failed) {
    return <Globe className={className} />;
  }
  return (
    <img
      src={faviconUrl}
      alt=""
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      className={cn(className, "tw-rounded-sm")}
      onError={() => setFailed(true)}
    />
  );
}

function FaviconOrGlobe({
  faviconUrl,
  isLoaded = true,
  className = "tw-size-3",
}: FaviconOrGlobeProps) {
  if (!isLoaded) {
    return <CircleDashed className={cn(className, "tw-text-muted")} />;
  }

  if (faviconUrl) {
    return <FaviconImage key={faviconUrl} faviconUrl={faviconUrl} className={className} />;
  }

  return <Globe className={className} />;
}

export function ContextActiveNoteBadge({
  currentActiveFile,
  onRemove,
  onClick,
}: ContextActiveNoteBadgeProps) {
  if (!currentActiveFile) {
    return null;
  }

  const tooltipContent = <div className="tw-text-left">{currentActiveFile.path}</div>;
  const isPdf = currentActiveFile.extension === "pdf";
  const isCanvas = currentActiveFile.extension === "canvas";

  return (
    <ContextBadgeWrapper
      icon={<FileText className="tw-size-3" />}
      onRemove={onRemove}
      isClickable={!!onClick}
      onClick={onClick}
    >
      <TruncatedText className="tw-max-w-40" tooltipContent={tooltipContent} tooltip="always">
        {currentActiveFile.basename}
      </TruncatedText>
      <span className="tw-text-xs tw-text-faint">Current</span>
      {isPdf && <span className="tw-text-xs tw-text-faint">pdf</span>}
      {isCanvas && <span className="tw-text-xs tw-text-faint">canvas</span>}
    </ContextBadgeWrapper>
  );
}

interface ContextActiveWebTabBadgeProps extends BaseContextBadgeProps {
  activeWebTab: WebTabContext | null;
}

export function ContextActiveWebTabBadge({
  activeWebTab,
  onRemove,
  onClick,
}: ContextActiveWebTabBadgeProps) {
  if (!activeWebTab) {
    return null;
  }

  const domain = getDomainFromUrl(activeWebTab.url);
  const displayText = activeWebTab.title || domain || activeWebTab.url || "Untitled";
  const tooltipContent = <div className="tw-text-left">{activeWebTab.url}</div>;

  return (
    <ContextBadgeWrapper
      icon={<FaviconOrGlobe faviconUrl={activeWebTab.faviconUrl} />}
      onRemove={onRemove}
      isClickable={!!onClick}
      onClick={onClick}
    >
      <TruncatedText className="tw-max-w-40" tooltipContent={tooltipContent} tooltip="always">
        {displayText}
      </TruncatedText>
      <span className="tw-text-xs tw-text-faint">Current</span>
    </ContextBadgeWrapper>
  );
}

export function ContextNoteBadge({ note, onRemove, onClick }: ContextNoteBadgeProps) {
  const tooltipContent = <div className="tw-text-left">{note.path}</div>;

  return (
    <ContextBadgeWrapper
      icon={<FileText className="tw-size-3" />}
      onRemove={onRemove}
      isClickable={!!onClick}
      onClick={onClick}
    >
      <TruncatedText className="tw-max-w-40" tooltipContent={tooltipContent} tooltip="always">
        {note.basename}
      </TruncatedText>
      {note.extension !== "md" && (
        <span className="tw-text-xs tw-text-faint">{note.extension}</span>
      )}
    </ContextBadgeWrapper>
  );
}

export function ContextUrlBadge({ url, onRemove }: ContextUrlBadgeProps) {
  return (
    <ContextBadgeWrapper icon={<ExternalLink className="tw-size-3" />} onRemove={onRemove}>
      <TruncatedText className="tw-max-w-40" tooltipContent={url}>
        {getDomainFromUrl(url)}
      </TruncatedText>
    </ContextBadgeWrapper>
  );
}

export function ContextWebTabBadge({ webTab, onRemove, onClick }: ContextWebTabBadgeProps) {
  const isLoaded = webTab.isLoaded !== false;
  const domain = getDomainFromUrl(webTab.url);
  const displayText = webTab.title || domain || webTab.url || "Untitled";
  const tooltipText = isLoaded ? webTab.url : "Tab not loaded - switch to this tab to load content";

  return (
    <ContextBadgeWrapper
      icon={<FaviconOrGlobe faviconUrl={webTab.faviconUrl} isLoaded={isLoaded} />}
      onRemove={onRemove}
      isClickable={!!onClick}
      onClick={onClick}
      className={cn(!isLoaded && "tw-opacity-60")}
    >
      <TruncatedText
        className={cn("tw-max-w-40", !isLoaded && "tw-italic")}
        tooltipContent={tooltipText}
      >
        {displayText}
      </TruncatedText>
      {!isLoaded && <span className="tw-text-xs tw-text-muted">(not loaded)</span>}
    </ContextBadgeWrapper>
  );
}

export function ContextTagBadge({ tag, onRemove }: ContextTagBadgeProps) {
  const displayTag = tag.startsWith("#") ? tag.slice(1) : tag;

  return (
    <ContextBadgeWrapper icon={<Hash className="tw-size-3" />} onRemove={onRemove}>
      <TruncatedText className="tw-max-w-40" tooltipContent={tag}>
        {displayTag}
      </TruncatedText>
    </ContextBadgeWrapper>
  );
}

export function ContextFolderBadge({ folder, onRemove }: ContextFolderBadgeProps) {
  return (
    <ContextBadgeWrapper icon={<Folder className="tw-size-3" />} onRemove={onRemove}>
      <TruncatedText className="tw-max-w-40" tooltipContent={folder} tooltip="always">
        {folder}
      </TruncatedText>
    </ContextBadgeWrapper>
  );
}

export function QuotedPassage({ text, className }: { text: string; className?: string }) {
  return (
    <div
      className={cn(
        "tw-whitespace-pre-wrap tw-border-0 tw-border-l tw-border-solid tw-border-border tw-pl-2 tw-text-muted",
        className
      )}
    >
      {text}
    </div>
  );
}

function noteLocation({ startLine, endLine }: NoteSelectedTextContext): string {
  if (startLine === 0) return "Selection";
  return startLine === endLine ? `L${startLine}` : `L${startLine}-${endLine}`;
}

// The comment form opens over its badge, where the badge's tooltip would cover it and catch the click meant for Save. https://github.com/Brevilabs/obsidian-copilot-private/issues/1099
export const OpenQuoteIdContext = React.createContext<string | null>(null);

function QuoteBadge({ quote, onRemove, onClick }: BaseContextBadgeProps & { quote: QuoteContext }) {
  const formOpen = React.useContext(OpenQuoteIdContext) === quote.id;
  const Icon = quote.comment ? MessageSquareText : TextQuote;
  const tooltipContent = (
    <div className="tw-max-h-60 tw-overflow-y-auto tw-text-left">
      <QuotedPassage text={quote.content} />
      {quote.comment ? <div className="tw-mt-1 tw-whitespace-pre-wrap">{quote.comment}</div> : null}
      {quote.sourceType === "note" ? (
        <div className="tw-mt-1 tw-text-faint">{`${quote.notePath} (${noteLocation(quote)})`}</div>
      ) : null}
    </div>
  );
  return (
    <ContextBadgeWrapper
      icon={<Icon aria-hidden="true" className="tw-size-3" />}
      onRemove={onRemove}
      isClickable={!!onClick}
      onClick={onClick}
    >
      <TruncatedText
        className="tw-max-w-40"
        tooltipContent={tooltipContent}
        tooltip={formOpen ? "never" : "always"}
      >
        {(quote.comment ?? quote.content).replace(/\s+/g, " ").trim()}
      </TruncatedText>
    </ContextBadgeWrapper>
  );
}

export function ContextSelectedTextBadge({
  selectedText,
  onRemove,
  onClick,
}: ContextSelectedTextBadgeProps) {
  if (isQuoteContext(selectedText)) {
    return <QuoteBadge quote={selectedText} onRemove={onRemove} onClick={onClick} />;
  }
  // Excerpts need their own identity when shown beside the full source note.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/465
  const normalizedContent = selectedText.content.replace(/\s+/g, " ").trim();

  const isWebSelection = isWebSelectedTextContext(selectedText);
  const location = isWebSelection ? "Selection" : noteLocation(selectedText);
  const source = isWebSelection ? selectedText.url : `${selectedText.notePath} (${location})`;
  const tooltipContent = (
    <div className="tw-max-h-60 tw-overflow-y-auto tw-text-left">
      <div className="tw-whitespace-pre-wrap">{selectedText.content}</div>
      <div className="tw-text-faint">{source}</div>
    </div>
  );

  return (
    <ContextBadgeWrapper
      icon={<TextSelect aria-hidden="true" className="tw-size-3" />}
      onRemove={onRemove}
    >
      <TruncatedText className="tw-max-w-40" tooltipContent={tooltipContent} tooltip="always">
        {normalizedContent}
      </TruncatedText>
      <span className="tw-text-xs tw-text-faint">{location}</span>
    </ContextBadgeWrapper>
  );
}
