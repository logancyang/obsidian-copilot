import { AI_SENDER, USER_SENDER } from "@/constants";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { buildNativeChatId } from "@/utils/nativeChatId";
import type { AgentSessionIndexEntry } from "./AgentSessionIndex";
import {
  deriveChatTitleFromMessages,
  mergeChatHistoryItems,
  UNTITLED_NATIVE_CHAT,
} from "./chatHistoryMerge";
import type { AgentChatMessage } from "./types";

function msg(sender: string, message: string): AgentChatMessage {
  return {
    id: `${sender}-${message.slice(0, 4)}`,
    sender,
    message,
    isVisible: true,
  } as AgentChatMessage;
}

function mdItem(overrides: Partial<ChatHistoryItem> = {}): ChatHistoryItem {
  return {
    id: "chats/agent__20260601_120000__topic.md",
    title: "Saved chat",
    createdAt: new Date(1_000),
    lastAccessedAt: new Date(2_000),
    backendId: "opencode",
    ...overrides,
  };
}

function nativeEntry(overrides: Partial<AgentSessionIndexEntry> = {}): AgentSessionIndexEntry {
  return {
    backendId: "opencode",
    sessionId: "s1",
    title: "Native chat",
    createdAtMs: 1_500,
    lastAccessedAtMs: 2_500,
    ...overrides,
  };
}

describe("chatHistoryMerge", () => {
  describe("mergeChatHistoryItems()", () => {
    it("a session saved as markdown AND present natively appears exactly once, as the markdown item", () => {
      const item = mdItem();
      const merged = mergeChatHistoryItems(
        [{ item, backendId: "opencode", sessionId: "s1" }],
        [nativeEntry({ sessionId: "s1" })]
      );
      expect(merged).toHaveLength(1);
      expect(merged[0]?.id).toBe(item.id);
      expect(merged[0]?.title).toBe("Saved chat");
    });

    it("the merged item takes whichever side was accessed more recently", () => {
      const item = mdItem({ lastAccessedAt: new Date(2_000) });
      const [fresherNative] = mergeChatHistoryItems(
        [{ item, backendId: "opencode", sessionId: "s1" }],
        [nativeEntry({ lastAccessedAtMs: 9_000 })]
      );
      expect(fresherNative?.lastAccessedAt.getTime()).toBe(9_000);

      const [fresherMarkdown] = mergeChatHistoryItems(
        [
          {
            item: mdItem({ lastAccessedAt: new Date(9_500) }),
            backendId: "opencode",
            sessionId: "s1",
          },
        ],
        [nativeEntry({ lastAccessedAtMs: 9_000 })]
      );
      expect(fresherMarkdown?.lastAccessedAt.getTime()).toBe(9_500);
    });

    it("native-only sessions become items with the encoded native id and backend icon hint", () => {
      const merged = mergeChatHistoryItems(
        [],
        [nativeEntry({ backendId: "codex", projectId: "project-1" })]
      );
      expect(merged).toHaveLength(1);
      expect(merged[0]?.id).toBe(buildNativeChatId("codex", "s1"));
      expect(merged[0]?.backendId).toBe("codex");
      expect(merged[0]?.projectId).toBe("project-1");
      expect(merged[0]?.createdAt.getTime()).toBe(1_500);
    });

    it("lists a saved chat that also exists natively by the later of the reply time in its note and the one on this device (https://github.com/Brevilabs/obsidian-copilot-private/issues/1135)", () => {
      const [noteNewer, deviceNewer, noteOnly] = mergeChatHistoryItems(
        [
          {
            item: mdItem({ id: "a.md", lastReplyAt: 8_000 }),
            backendId: "opencode",
            sessionId: "s1",
          },
          {
            item: mdItem({ id: "b.md", lastReplyAt: 3_000 }),
            backendId: "opencode",
            sessionId: "s2",
          },
          {
            item: mdItem({ id: "c.md", lastReplyAt: 4_000 }),
            backendId: "opencode",
            sessionId: "s3",
          },
        ],
        [
          nativeEntry({ sessionId: "s1", lastReplyAtMs: 5_000 }),
          nativeEntry({ sessionId: "s2", lastReplyAtMs: 6_000 }),
          nativeEntry({ sessionId: "s3" }),
        ]
      );

      expect([noteNewer, deviceNewer, noteOnly].map((item) => item?.lastReplyAt)).toEqual([
        8_000, 6_000, 4_000,
      ]);
    });

    it("lists the time a chat stays listed from, from its note, from this device for a chat with no note, and the later of both (https://github.com/Brevilabs/obsidian-copilot-private/issues/1135)", () => {
      const merged = mergeChatHistoryItems(
        [
          { item: mdItem({ id: "a.md", keptFrom: 8_000 }), backendId: "opencode", sessionId: "s1" },
          { item: mdItem({ id: "b.md", keptFrom: 3_000 }), backendId: "opencode", sessionId: "s2" },
        ],
        [
          nativeEntry({ sessionId: "s1", keptFromMs: 5_000 }),
          nativeEntry({ sessionId: "s2", keptFromMs: 6_000 }),
          nativeEntry({ sessionId: "s3", keptFromMs: 4_000 }),
        ]
      );

      expect(merged.map((item) => item.keptFrom)).toEqual([8_000, 6_000, 4_000]);
    });

    it("keeps the pin time of a saved chat that also exists natively", () => {
      const [merged] = mergeChatHistoryItems(
        [{ item: mdItem({ pinnedAt: 7_000 }), backendId: "opencode", sessionId: "s1" }],
        [nativeEntry({ sessionId: "s1", lastAccessedAtMs: 9_000 })]
      );
      expect(merged?.pinnedAt).toBe(7_000);
    });

    it("names each chat's custom agent, from its note or else from the chat index (https://github.com/Brevilabs/obsidian-copilot-private/issues/588)", () => {
      const merged = mergeChatHistoryItems(
        [
          { item: mdItem({ id: "a.md", agent: "coco" }), backendId: "opencode", sessionId: "s1" },
          { item: mdItem({ id: "b.md" }), backendId: "opencode", sessionId: "s2" },
        ],
        [
          nativeEntry({ sessionId: "s1", teammate: "maya" }),
          nativeEntry({ sessionId: "s2", teammate: "maya" }),
          nativeEntry({ sessionId: "s3", teammate: "leo" }),
        ]
      );

      expect(merged.map((item) => item.agent)).toEqual(["coco", "maya", "leo"]);
    });

    it("lists each chat's unread state, last reply time and reply summary from the chat index, for saved and native chats alike (https://github.com/Brevilabs/obsidian-copilot-private/issues/1059)", () => {
      const reply = { kind: "reply" as const, text: "The budget is $8k.", images: [] };
      const replied = { lastReplyAtMs: 7_000, unread: true as const, reply };
      const merged = mergeChatHistoryItems(
        [
          { item: mdItem({ id: "saved.md" }), backendId: "opencode", sessionId: "s1" },
          { item: mdItem({ id: "never-replied.md" }), backendId: "opencode", sessionId: "s3" },
        ],
        [
          nativeEntry({ sessionId: "s1", ...replied }),
          nativeEntry({ sessionId: "s2", ...replied }),
          nativeEntry({ sessionId: "s3" }),
        ]
      );

      expect(
        merged.map(({ id, unread, lastReplyAt, reply }) => ({ id, unread, lastReplyAt, reply }))
      ).toEqual([
        { id: "saved.md", unread: true, lastReplyAt: 7_000, reply },
        { id: "never-replied.md", unread: undefined, lastReplyAt: undefined, reply: undefined },
        { id: buildNativeChatId("opencode", "s2"), unread: true, lastReplyAt: 7_000, reply },
      ]);
    });

    it("lists each chat's last message time from the chat index, for saved and native chats alike (https://github.com/Brevilabs/obsidian-copilot-private/issues/1134)", () => {
      const merged = mergeChatHistoryItems(
        [{ item: mdItem({ id: "saved.md" }), backendId: "opencode", sessionId: "s1" }],
        [
          nativeEntry({ sessionId: "s1", lastMessageAtMs: 6_000 }),
          nativeEntry({ sessionId: "s2", lastMessageAtMs: 8_000 }),
        ]
      );

      expect(merged.map(({ id, lastMessageAt }) => ({ id, lastMessageAt }))).toEqual([
        { id: "saved.md", lastMessageAt: 6_000 },
        { id: buildNativeChatId("opencode", "s2"), lastMessageAt: 8_000 },
      ]);
    });

    it("lists the files each unread chat changed from the chat index, for saved and native chats alike (https://github.com/Brevilabs/obsidian-copilot-private/issues/1064)", () => {
      const changedFiles = [{ path: "Budget.md", status: "modified" as const }];
      const merged = mergeChatHistoryItems(
        [{ item: mdItem({ id: "saved.md" }), backendId: "opencode", sessionId: "s1" }],
        [
          nativeEntry({ sessionId: "s1", unread: true, changedFiles }),
          nativeEntry({ sessionId: "s2", unread: true, changedFiles }),
        ]
      );

      expect(merged.map((item) => item.changedFiles)).toEqual([changedFiles, changedFiles]);
    });

    it("fills missing markdown project ownership from its native twin", () => {
      const [merged] = mergeChatHistoryItems(
        [{ item: mdItem(), backendId: "opencode", sessionId: "s1" }],
        [nativeEntry({ projectId: "project-1" })]
      );

      expect(merged?.projectId).toBe("project-1");
    });

    it("untitled native sessions fall back to a placeholder title", () => {
      const merged = mergeChatHistoryItems([], [nativeEntry({ title: null })]);
      expect(merged[0]?.title).toBe(UNTITLED_NATIVE_CHAT);
    });

    it("different sessions on different backends never merge, even with the same session id", () => {
      const merged = mergeChatHistoryItems(
        [{ item: mdItem(), backendId: "opencode", sessionId: "s1" }],
        [nativeEntry({ backendId: "codex", sessionId: "s1" })]
      );
      expect(merged).toHaveLength(2);
    });

    it("markdown chats without a sessionId in frontmatter pass through unmerged", () => {
      const merged = mergeChatHistoryItems(
        [{ item: mdItem() }],
        [nativeEntry({ sessionId: "s1" })]
      );
      expect(merged).toHaveLength(2);
    });
  });

  describe("deriveChatTitleFromMessages()", () => {
    it("labels image-only sessions and prefers usable user text https://github.com/logancyang/obsidian-copilot/issues/2850", () => {
      const imageMessage = {
        ...msg(USER_SENDER, ""),
        content: [{ type: "image_url", image_url: { url: "data:image/png;base64,AQID" } }],
      };
      expect(deriveChatTitleFromMessages([imageMessage])).toBe("Image attachment");
      expect(deriveChatTitleFromMessages([imageMessage, msg(USER_SENDER, "Explain this")])).toBe(
        "Explain this"
      );
      expect(deriveChatTitleFromMessages([{ ...imageMessage, sender: AI_SENDER }])).toBeNull();
      expect(
        deriveChatTitleFromMessages([{ ...imageMessage, content: [null, {}, { type: "text" }] }])
      ).toBeNull();
    });
    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/634 skips /compact messages so the chat is titled from the first real message", () => {
      expect(deriveChatTitleFromMessages([msg(USER_SENDER, "/compact")])).toBeNull();
      expect(
        deriveChatTitleFromMessages([
          msg(USER_SENDER, "/compact keep the API"),
          msg(USER_SENDER, "Plan the migration"),
        ])
      ).toBe("Plan the migration");
    });

    it("uses the first user message", () => {
      const title = deriveChatTitleFromMessages([
        msg(USER_SENDER, "Summarize today's meeting notes"),
        msg(AI_SENDER, "Sure, here is a summary…"),
      ]);
      expect(title).toBe("Summarize today's meeting notes");
    });

    it("skips a leading assistant/system message and collapses whitespace", () => {
      const title = deriveChatTitleFromMessages([
        msg(AI_SENDER, "How can I help?"),
        msg(USER_SENDER, "  refactor\n   the  parser  "),
      ]);
      expect(title).toBe("refactor the parser");
    });

    it("unwraps wikilinks and elides long messages", () => {
      const long = `Look at [[Project Plan]] and tell me everything that is wrong with the current approach in detail`;
      const title = deriveChatTitleFromMessages([msg(USER_SENDER, long)]);
      expect(title).toContain("Look at Project Plan");
      expect(title!.endsWith("…")).toBe(true);
      expect(title!.length).toBeLessThanOrEqual(61);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/908 titles a chat opened from its note by the message text, never by the image embeds the note saves under it", () => {
      const embed = `![[copilot-image-${"c".repeat(64)}.png]]`;
      const asked = "Read notes/herons.md and describe this image in 5 words.";

      expect(deriveChatTitleFromMessages([msg(USER_SENDER, `${asked}\n\n${embed}`)])).toBe(asked);
      expect(deriveChatTitleFromMessages([msg(USER_SENDER, embed)])).toBe("Image attachment");
    });

    it("returns null when there is no usable user text", () => {
      expect(deriveChatTitleFromMessages([])).toBeNull();
      expect(deriveChatTitleFromMessages([msg(AI_SENDER, "only assistant")])).toBeNull();
      expect(deriveChatTitleFromMessages([msg(USER_SENDER, "   ")])).toBeNull();
    });
  });
});
