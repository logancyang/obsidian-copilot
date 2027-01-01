import { USER_SENDER } from "@/constants";
import type { AgentSession } from "./AgentSession";
import type { AgentMessageStore } from "./AgentMessageStore";
import { primaryEditTargetPath } from "./editTargets";
import type { AgentChatMessage, ChatReply, ToolCallSnapshot } from "./types";

export type TurnEndSession = Pick<
  AgentSession,
  | "getStatus"
  | "getPendingToolPermissions"
  | "getPendingAskUserQuestions"
  | "hasPendingPlanPermission"
  | "getCurrentPlan"
  | "getLastTurnError"
> & { store: Pick<AgentMessageStore, "getDisplayMessages"> };

export type ResolveReplyImage = (linkpath: string) => { path: string; extension: string } | null;

// A list shows a reply's opening lines without a model, so Copilot cuts it short like an asked agent's answer.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1059
const REPLY_TEXT_CHARS = 300;
const IMAGE_EXTENSIONS: ReadonlySet<string> = new Set([
  "avif",
  "bmp",
  "gif",
  "jpeg",
  "jpg",
  "png",
  "svg",
  "webp",
]);
const EMBED =
  /!\[\[([^\]\r\n]+)\]\]|!\[[^\]\r\n]*\]\(\s*(?:<([^>\r\n]+)>|((?:[^\s()]|\([^\s()]*\))+))[^)\r\n]*\)/g;
const NO_IMAGES: readonly string[] = Object.freeze([]);
// A card shows a reply's opening as plain prose, so Copilot drops its Markdown syntax and line breaks and keeps the words.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1059
const MARKDOWN_SYNTAX: ReadonlyArray<readonly [RegExp, string]> = [
  [/^ {0,3}(?:```|~~~).*$/gm, ""],
  [/^ {0,3}#{1,6}\s+/gm, ""],
  [/^\s*(?:>\s?)+/gm, ""],
  [/^\s*(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?/gm, ""],
  [/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1"],
  [/\[([^\]]*)\]\([^)]*\)/g, "$1"],
  [/`+([^`]+?)`+/g, "$1"],
  [/(\*\*|__|~~|==)(.+?)\1/g, "$2"],
  [/(^|[^\w*])([*_])(\S(?:.*?\S)?)\2(?![\w*])/gm, "$1$3"],
];

const EMPTY_PREVIEW: ChatReply = Object.freeze({ kind: "reply", text: "", images: NO_IMAGES });

function preview(text: string, body: string, resolveImage: ResolveReplyImage): ChatReply {
  const images = replyImages(body, resolveImage);
  return {
    kind: "reply",
    text: cut(plainText(text.replace(EMBED, ""))),
    images: images.length > 0 ? images : NO_IMAGES,
  };
}

// An empty response while thinking or after Stop must not hide the user's latest question.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
export function summarizeLastMessage(
  messages: readonly AgentChatMessage[],
  resolveImage: ResolveReplyImage
): ChatReply {
  const last = messages.findLast(
    (message) =>
      message.isVisible !== false && (message.sender === USER_SENDER || message.message.trim())
  );
  return last ? preview(last.message, last.message, resolveImage) : EMPTY_PREVIEW;
}

export function summarizeTurnEnd(
  session: TurnEndSession,
  resolveImage: ResolveReplyImage,
  vaultBase: string | null
): ChatReply {
  switch (session.getStatus()) {
    case "awaiting_permission":
      return { kind: "waiting", text: cut(waitingRequest(session, vaultBase)), images: NO_IMAGES };
    case "error":
      return { kind: "failed", text: cut(session.getLastTurnError() ?? ""), images: NO_IMAGES };
    default: {
      const reply = lastReply(session.store.getDisplayMessages());
      return reply ? preview(closingText(reply), reply.message, resolveImage) : EMPTY_PREVIEW;
    }
  }
}

function waitingRequest(session: TurnEndSession, vaultBase: string | null): string {
  const permission = session.getPendingToolPermissions()[0];
  if (permission) return titleWithVaultPath(permission.toolCall, vaultBase);
  const question = session.getPendingAskUserQuestions()[0]?.questions[0];
  if (question) return question.question;
  return session.hasPendingPlanPermission() ? (session.getCurrentPlan()?.title ?? "") : "";
}

// Agents name the file they ask to change by its full path on disk, which the home's cards show to the user; a file in
// the vault reads by its vault path instead. https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
function titleWithVaultPath(
  { title, locations, rawInput }: ToolCallSnapshot,
  vaultBase: string | null
): string {
  const target = { locations, input: rawInput };
  const reported = primaryEditTargetPath(target, null);
  const inVault = primaryEditTargetPath(target, vaultBase);
  return reported && inVault && reported !== inVault
    ? title.replace(/\\/g, "/").replace(reported, inVault)
    : title;
}

function lastReply(messages: readonly AgentChatMessage[]): AgentChatMessage | undefined {
  return messages.findLast((message) => message.sender !== USER_SENDER);
}

export function lastReplyClosingText(messages: readonly AgentChatMessage[]): string {
  const reply = lastReply(messages);
  return reply ? closingText(reply) : "";
}

function closingText(reply: AgentChatMessage): string {
  const texts = (reply.parts ?? []).flatMap((part) =>
    part.kind === "text" && part.text.trim() ? [part.text] : []
  );
  return texts.at(-1) ?? reply.message;
}

function replyImages(markdown: string, resolveImage: ResolveReplyImage): string[] {
  const images = new Set<string>();
  for (const [, wikilink, angled, bare] of markdown.matchAll(EMBED)) {
    const destination = angled ?? bare;
    if (destination && /^https?:\/\//i.test(destination)) {
      images.add(destination);
      continue;
    }
    const linkpath = wikilink ? wikilink.split(/[|#]/)[0].trim() : safeDecode(destination);
    const file = linkpath ? resolveImage(linkpath) : null;
    if (file && IMAGE_EXTENSIONS.has(file.extension.toLowerCase())) images.add(file.path);
  }
  return Array.from(images);
}

function safeDecode(destination: string): string {
  try {
    return decodeURI(destination);
  } catch {
    return destination;
  }
}

function plainText(markdown: string): string {
  return MARKDOWN_SYNTAX.reduce(
    (text, [syntax, replacement]) => text.replace(syntax, replacement),
    markdown
  ).replace(/\s+/g, " ");
}

function cut(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= REPLY_TEXT_CHARS) return trimmed;
  return `${trimmed.slice(0, REPLY_TEXT_CHARS).trimEnd()}…`;
}
