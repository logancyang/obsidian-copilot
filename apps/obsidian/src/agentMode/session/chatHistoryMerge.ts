import { isCompactCommand } from "@/commands/compactCommand";
import { USER_SENDER } from "@/constants";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { CHAT_IMAGE_EMBED } from "@/utils/chatImagePersistence";
import { buildNativeChatId } from "@/utils/nativeChatId";
import type { AgentSessionIndexEntry } from "./AgentSessionIndex";
import type { AgentChatMessage } from "./types";

export interface MarkdownChatEntry {
  item: ChatHistoryItem;
  backendId?: string;
  sessionId?: string;
}

export const UNTITLED_NATIVE_CHAT = "Untitled chat";

const MAX_DERIVED_TITLE_CHARS = 60;

// A chat opened from its note has the image embeds the note saves under each message in its text.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/908
function titleText(message: AgentChatMessage): string {
  return message.message.replace(CHAT_IMAGE_EMBED, "");
}

export function deriveChatTitleFromMessages(messages: AgentChatMessage[]): string | null {
  // A /compact command says nothing about what the chat is about.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/634
  const firstUser = messages.find(
    (m) => m.sender === USER_SENDER && titleText(m).trim() && !isCompactCommand(m.message)
  );
  if (!firstUser) {
    // Screenshot-only sessions still need a recognizable tab and history title.
    // https://github.com/logancyang/obsidian-copilot/issues/2850
    return messages.some(
      (m) =>
        m.sender === USER_SENDER &&
        (titleText(m) !== m.message ||
          m.content?.some(
            (block) =>
              typeof block === "object" &&
              block !== null &&
              "type" in block &&
              block.type === "image_url"
          ))
    )
      ? "Image attachment"
      : null;
  }
  const text = titleText(firstUser)
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  if (text.length <= MAX_DERIVED_TITLE_CHARS) return text;
  return `${text.slice(0, MAX_DERIVED_TITLE_CHARS).trimEnd()}…`;
}

export function mergeChatHistoryItems(
  markdownEntries: MarkdownChatEntry[],
  nativeEntries: AgentSessionIndexEntry[]
): ChatHistoryItem[] {
  const nativeByKey = new Map<string, AgentSessionIndexEntry>();
  for (const entry of nativeEntries) {
    nativeByKey.set(`${entry.backendId}:${entry.sessionId}`, entry);
  }

  const merged: ChatHistoryItem[] = [];
  for (const { item, backendId, sessionId } of markdownEntries) {
    const key = backendId && sessionId ? `${backendId}:${sessionId}` : null;
    const twin = key ? nativeByKey.get(key) : undefined;
    if (twin && key) {
      nativeByKey.delete(key);
      merged.push({
        ...item,
        lastAccessedAt:
          twin.lastAccessedAtMs > item.lastAccessedAt.getTime()
            ? new Date(twin.lastAccessedAtMs)
            : item.lastAccessedAt,
        projectId: item.projectId ?? twin.projectId,
        agent: item.agent ?? twin.teammate,
        ...replyState(twin),
        // The note carries the reply time another device recorded, and this device's index the one it recorded.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
        lastReplyAt: Math.max(item.lastReplyAt ?? 0, twin.lastReplyAtMs ?? 0) || undefined,
        keptFrom: Math.max(item.keptFrom ?? 0, twin.keptFromMs ?? 0) || undefined,
      });
      continue;
    }
    merged.push(item);
  }

  for (const entry of nativeByKey.values()) {
    merged.push({
      id: buildNativeChatId(entry.backendId, entry.sessionId),
      title: entry.title ?? UNTITLED_NATIVE_CHAT,
      createdAt: new Date(entry.createdAtMs),
      lastAccessedAt: new Date(entry.lastAccessedAtMs),
      backendId: entry.backendId,
      sessionId: entry.sessionId,
      projectId: entry.projectId,
      agent: entry.teammate,
      ...replyState(entry),
    });
  }

  return merged;
}

function replyState(
  entry: AgentSessionIndexEntry
): Pick<
  ChatHistoryItem,
  "unread" | "lastReplyAt" | "lastMessageAt" | "keptFrom" | "reply" | "changedFiles"
> {
  return {
    unread: entry.unread,
    lastReplyAt: entry.lastReplyAtMs,
    lastMessageAt: entry.lastMessageAtMs,
    keptFrom: entry.keptFromMs,
    reply: entry.reply,
    changedFiles: entry.changedFiles,
  };
}
