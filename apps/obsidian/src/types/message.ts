import { PromptContextEnvelope } from "@/context/PromptContextTypes";
import { TFile } from "obsidian";

export interface FormattedDateTime {
  epoch: number;
  display: string;
  fileName: string;
}

interface BaseSelectedTextContext {
  id: string;
  content: string;
}

export interface NoteSelectedTextContext extends BaseSelectedTextContext {
  sourceType: "note";
  noteTitle: string;
  notePath: string;
  startLine: number;
  endLine: number;
  pdfPassage?: { page: number; copiesBefore: number };
  quoted?: true;
  comment?: string;
}

export interface WebSelectedTextContext extends BaseSelectedTextContext {
  sourceType: "web";
  title: string;
  url: string;
  faviconUrl?: string;
}

export interface ChatQuoteAnchor {
  messageId: string;
  start: number;
  end: number;
  text: string;
}

export interface ChatReplyQuoteContext extends BaseSelectedTextContext {
  sourceType: "chat";
  comment?: string;
  anchor?: ChatQuoteAnchor;
}

export type SelectedTextContext =
  | NoteSelectedTextContext
  | WebSelectedTextContext
  | ChatReplyQuoteContext;

export type QuoteContext = ChatReplyQuoteContext | (NoteSelectedTextContext & { quoted: true });

// A quoted note excerpt stays with its chat and comment, unlike the selection that follows the editor. https://github.com/Brevilabs/obsidian-copilot-private/issues/1099
export function isQuoteContext(ctx: SelectedTextContext): ctx is QuoteContext {
  return ctx.sourceType === "chat" || (ctx.sourceType === "note" && ctx.quoted === true);
}

export function isWebSelectedTextContext(ctx: SelectedTextContext): ctx is WebSelectedTextContext {
  return ctx.sourceType === "web";
}

export function isChatReplyQuoteContext(ctx: SelectedTextContext): ctx is ChatReplyQuoteContext {
  return ctx.sourceType === "chat";
}

export function isNoteSelectedTextContext(
  ctx: SelectedTextContext
): ctx is NoteSelectedTextContext {
  return ctx.sourceType === "note";
}

export interface WebTabContext {
  url: string;
  title?: string;
  faviconUrl?: string;
  isLoaded?: boolean;
  isActive?: boolean;
}

export interface MessageContext {
  notes: TFile[];
  urls: string[];
  tags?: string[];
  folders?: string[];
  selectedTextContexts?: SelectedTextContext[];
  webTabs?: WebTabContext[];
  agents?: string[];
}

export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface ResponseMetadata {
  wasTruncated?: boolean;

  tokenUsage?: TokenUsage;
}

export interface StreamingResult {
  content: string;

  wasTruncated: boolean;

  tokenUsage: TokenUsage | null;
}

export interface ChatMessage {
  id?: string;

  message: string;

  originalMessage?: string;

  sender: string;

  timestamp: FormattedDateTime | null;

  isVisible: boolean;

  sources?: { title: string; path: string; score: number; explanation?: unknown }[];

  content?: unknown[];

  context?: MessageContext;

  contextEnvelope?: PromptContextEnvelope;

  isErrorMessage?: boolean;

  needsContextReprocessing?: boolean;

  responseMetadata?: ResponseMetadata;
}

export type NewChatMessage = Omit<ChatMessage, "id"> & { id?: string };

export interface StoredMessage {
  id: string;
  displayText: string;

  processedText: string;

  sender: string;
  timestamp: FormattedDateTime;
  context?: MessageContext;

  contextEnvelope?: PromptContextEnvelope;

  isVisible: boolean;
  isErrorMessage?: boolean;
  sources?: { title: string; path: string; score: number; explanation?: unknown }[];
  content?: unknown[];
  responseMetadata?: ResponseMetadata;
}
