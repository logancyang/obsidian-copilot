import { USER_SENDER } from "@/constants";
import type { AgentSession } from "./AgentSession";
import type { AgentMessageStore } from "./AgentMessageStore";
import type { AgentChatMessage, ChatReply } from "./types";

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

export function summarizeTurnEnd(
  session: TurnEndSession,
  resolveImage: ResolveReplyImage
): ChatReply {
  switch (session.getStatus()) {
    case "awaiting_permission":
      return { kind: "waiting", text: cut(waitingRequest(session)), images: NO_IMAGES };
    case "error":
      return { kind: "failed", text: cut(session.getLastTurnError() ?? ""), images: NO_IMAGES };
    default: {
      const reply = session.store
        .getDisplayMessages()
        .findLast((message) => message.sender !== USER_SENDER);
      if (!reply) return { kind: "reply", text: "", images: NO_IMAGES };
      const images = replyImages(reply.message, resolveImage);
      return {
        kind: "reply",
        text: cut(
          closingText(reply)
            .replace(EMBED, "")
            .replace(/\n{3,}/g, "\n\n")
        ),
        images: images.length > 0 ? images : NO_IMAGES,
      };
    }
  }
}

function waitingRequest(session: TurnEndSession): string {
  const permission = session.getPendingToolPermissions()[0];
  if (permission) return permission.toolCall.title;
  const question = session.getPendingAskUserQuestions()[0]?.questions[0];
  if (question) return question.question;
  return session.hasPendingPlanPermission() ? (session.getCurrentPlan()?.title ?? "") : "";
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

function cut(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= REPLY_TEXT_CHARS) return trimmed;
  return `${trimmed.slice(0, REPLY_TEXT_CHARS).trimEnd()}…`;
}
