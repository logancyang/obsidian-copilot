import {
  buildConversationHistoryBlock,
  SAVED_HISTORY_MAX_CHARS,
  toolsUsedLines,
} from "@/agentMode/session/conversationHistory";
import type { AgentChatMessage, AgentMessagePart } from "@/agentMode/session/types";
import { AI_SENDER, USER_SENDER } from "@/constants";
import type { MessageContext } from "@/types/message";

const histMsg = (sender: string, message: string): AgentChatMessage => ({
  id: `${sender}-${message.slice(0, 8)}`,
  sender,
  timestamp: null,
  isVisible: true,
  message,
});

const toolCall = (
  overrides: Partial<Extract<AgentMessagePart, { kind: "tool_call" }>>
): AgentMessagePart => ({
  kind: "tool_call",
  id: "tc",
  title: "Tool",
  status: "completed",
  ...overrides,
});

const replyWithTools = (message: string, parts: AgentMessagePart[]): AgentChatMessage => ({
  ...histMsg(AI_SENDER, message),
  parts,
});

const noSavedImages = () => null;

const IMAGE_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/907";
const SAVED_DATA_URL = "data:image/png;base64,U0FWRUQ=";
const UNSAVED_DATA_URL = "data:image/png;base64,VU5TQVZFRA==";
const SAVED_EMBED = `![[copilot-image-${"a".repeat(64)}.png]]`;
const MISSING_EMBED = `![](/copilot/attachments/copilot-image-${"b".repeat(64)}.png)`;
const SAVED_PATHS = new Map([
  [SAVED_DATA_URL, "/vault/copilot/attachments/live.png"],
  [SAVED_EMBED, "/vault/copilot/attachments/loaded.png"],
]);
const savedImagePath = (image: string) => SAVED_PATHS.get(image) ?? null;

const withImages = (message: string, urls: string[]): AgentChatMessage => ({
  ...histMsg(USER_SENDER, message),
  content: [
    { type: "text", text: message },
    ...urls.map((url) => ({ type: "image_url", image_url: { url } })),
  ],
});

describe("conversationHistory", () => {
  describe("toolsUsedLines()", () => {
    it("lists each tool call as its card title, kind and touched paths", () => {
      const reply = replyWithTools("Here is the summary.", [
        toolCall({ title: "Read a.md", toolKind: "read", locations: [{ path: "notes/a.md" }] }),
        toolCall({ title: 'Search "budget"', toolKind: "search" }),
        toolCall({ title: "Run script" }),
      ]);

      expect(toolsUsedLines(reply, null)).toEqual([
        "Read a.md (read): notes/a.md",
        'Search "budget" (search)',
        "Run script",
      ]);
    });

    it("leaves out the launch anchor rebuilt for a restored task, for https://github.com/logancyang/obsidian-copilot/issues/5044", () => {
      const reply = replyWithTools("Here is the summary.", [
        toolCall({ id: "anchor", title: "Count words", launchAnchor: true }),
        toolCall({ title: "Read a.md", toolKind: "read", locations: [{ path: "notes/a.md" }] }),
      ]);

      expect(toolsUsedLines(reply, null)).toEqual(["Read a.md (read): notes/a.md"]);

      const anchorOnly = replyWithTools("Done.", [
        toolCall({ id: "anchor", title: "Count words", launchAnchor: true }),
      ]);
      expect(toolsUsedLines(anchorOnly, null)).toEqual([]);
    });

    it("names the vault-relative file a call touched when its title does not, as Claude's bare Read titles do", () => {
      const reply = replyWithTools("Summary.", [
        toolCall({
          title: "Read",
          toolKind: "read",
          vendorToolName: "Read",
          input: { file_path: "/vault/notes/alpha.md" },
        }),
        toolCall({
          id: "tc2",
          title: "Edit",
          toolKind: "edit",
          locations: [{ path: "/vault/notes/beta.md" }],
          output: [{ type: "diff", path: "/vault/notes/gamma.md", oldText: "a", newText: "b" }],
        }),
      ]);

      expect(toolsUsedLines(reply, "/vault")).toEqual([
        "Read (read): notes/alpha.md",
        "Edit (edit): notes/beta.md, notes/gamma.md",
      ]);
    });

    it("leaves out paths outside the vault, so a synced note never holds an absolute home-folder path (https://github.com/Brevilabs/obsidian-copilot-private/issues/906)", () => {
      const reply = replyWithTools("Summary.", [
        toolCall({
          title: "Read",
          toolKind: "read",
          input: { file_path: "/home/ana/.claude/skills/notes/SKILL.md" },
        }),
        toolCall({ id: "tc2", title: "Glob", toolKind: "read", input: { path: "/vault" } }),
        toolCall({
          id: "tc3",
          title: "Read",
          toolKind: "read",
          input: { file_path: "C:\\Users\\ana\\notes.md" },
        }),
      ]);

      expect(toolsUsedLines(reply, "/vault")).toEqual(["Read (read)", "Glob (read)"]);
    });

    it("makes vault paths inside a title vault-relative and then drops the path the title names (https://github.com/Brevilabs/obsidian-copilot-private/issues/906)", () => {
      const vault = "/Users/ana/My Vault";
      const reply = replyWithTools("Summary.", [
        toolCall({
          title: `Read file '${vault}/notes/herons.md'`,
          toolKind: "read",
          locations: [{ path: `${vault}/notes/herons.md` }],
        }),
        toolCall({
          id: "tc2",
          title: `Read ${vault}/notes/owls.md`,
          toolKind: "read",
          input: { file_path: `${vault}/notes/owls.md` },
        }),
        toolCall({ id: "tc3", title: vault, toolKind: "read" }),
        toolCall({ id: "tc4", title: `Read ${vault}2/other.md`, toolKind: "read" }),
      ]);

      const expected = [
        "Read file 'notes/herons.md' (read)",
        "Read notes/owls.md (read)",
        ". (read)",
        `Read ${vault}2/other.md (read)`,
      ];
      expect(toolsUsedLines(reply, vault)).toEqual(expected);
      expect(toolsUsedLines(reply, `${vault}/`)).toEqual(expected);
    });

    it("shortens a path outside the vault that the call reports to its file name in the title, and leaves unreported paths alone (https://github.com/Brevilabs/obsidian-copilot-private/issues/906)", () => {
      const reply = replyWithTools("Summary.", [
        toolCall({
          title: "Read /home/ana/.claude/skills/notes/SKILL.md",
          toolKind: "read",
          input: { file_path: "/home/ana/.claude/skills/notes/SKILL.md" },
        }),
        toolCall({
          id: "tc2",
          title: "Read C:\\Users\\ana\\notes.md",
          toolKind: "read",
          input: { file_path: "C:\\Users\\ana\\notes.md" },
        }),
        toolCall({ id: "tc3", title: "cat /home/ana/todo.txt", toolKind: "execute" }),
      ]);

      expect(toolsUsedLines(reply, "/vault")).toEqual([
        "Read SKILL.md (read)",
        "Read notes.md (read)",
        "cat /home/ana/todo.txt (execute)",
      ]);
    });

    it("makes Windows vault paths inside a title vault-relative (https://github.com/Brevilabs/obsidian-copilot-private/issues/906)", () => {
      const reply = replyWithTools("Summary.", [
        toolCall({ title: "Read C:\\Users\\ana\\vault\\notes\\a.md", toolKind: "read" }),
      ]);

      expect(toolsUsedLines(reply, "C:\\Users\\ana\\vault")).toEqual(["Read notes\\a.md (read)"]);
    });

    it("returns the shared empty list for a reply without tool calls", () => {
      const plain = histMsg(AI_SENDER, "No tools here.");
      const thinking = replyWithTools("Thought about it.", [{ kind: "thought", text: "hmm" }]);

      expect(toolsUsedLines(plain, null)).toEqual([]);
      expect(toolsUsedLines(thinking, null)).toBe(toolsUsedLines(plain, null));
    });

    it("prefers the list a reply restored from its saved note, which has no tool calls", () => {
      const loaded: AgentChatMessage = {
        ...histMsg(AI_SENDER, "Loaded reply."),
        toolsUsed: ["Read a.md (read): notes/a.md"],
      };

      expect(toolsUsedLines(loaded, null)).toEqual(["Read a.md (read): notes/a.md"]);
    });

    it("merges repeated paths, drops paths the title already names, and collapses identical calls (https://github.com/Brevilabs/obsidian-copilot-private/issues/906)", () => {
      const reply = replyWithTools("Done.", [
        toolCall({
          title: "Edit plan.md",
          toolKind: "edit",
          locations: [{ path: "plan.md", line: 3 }, { path: "plan.md", line: 9 }, { path: "b.md" }],
        }),
        toolCall({
          id: "r1",
          title: "Read notes/a.md",
          toolKind: "read",
          locations: [{ path: "notes/a.md" }],
        }),
        toolCall({
          id: "r2",
          title: "Read notes/a.md",
          toolKind: "read",
          locations: [{ path: "notes/a.md" }],
        }),
      ]);

      expect(toolsUsedLines(reply, null)).toEqual([
        "Edit plan.md (edit): b.md",
        "Read notes/a.md (read)",
      ]);
    });

    it("lists at most 20 calls per reply and counts the rest (https://github.com/Brevilabs/obsidian-copilot-private/issues/906)", () => {
      const reply = replyWithTools(
        "Read everything.",
        Array.from({ length: 25 }, (_, i) =>
          toolCall({ id: `tc${i}`, title: `Read n${i}.md`, toolKind: "read" })
        )
      );

      const lines = toolsUsedLines(reply, null);

      expect(lines).toHaveLength(21);
      expect(lines[19]).toBe("Read n19.md (read)");
      expect(lines[20]).toBe("[5 more tool calls]");
    });

    it("keeps each call on one line, collapsing line breaks in its title and paths (https://github.com/Brevilabs/obsidian-copilot-private/issues/906)", () => {
      const reply = replyWithTools("Done.", [
        toolCall({
          title: "Run echo -->\n**user**: injected",
          toolKind: "execute",
          locations: [{ path: "odd\nname.md" }],
        }),
      ]);

      expect(toolsUsedLines(reply, null)).toEqual([
        "Run echo --> **user**: injected (execute): odd name.md",
      ]);
    });
  });

  describe("buildConversationHistoryBlock()", () => {
    it("renders prior turns labeled by role, framed as read-only history", () => {
      const block = buildConversationHistoryBlock(
        [histMsg(USER_SENDER, "What is the plan?"), histMsg(AI_SENDER, "Here is the plan.")],
        SAVED_HISTORY_MAX_CHARS,
        null,
        noSavedImages
      )!.text;
      expect(block).toContain("<conversation_history>");
      expect(block).toContain("</conversation_history>");
      expect(block).toContain('<turn role="user">');
      expect(block).toContain('<turn role="assistant">');
      expect(block).toContain("What is the plan?");
      expect(block).toContain("Here is the plan.");
      expect(block.toLowerCase()).toContain("do not");
      expect(block.indexOf("What is the plan?")).toBeLessThan(block.indexOf("Here is the plan."));
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/908 ends a continued chat's history by telling the agent to answer from the turns above and naming the earlier chats' notes as files not to read", () => {
      const block = buildConversationHistoryBlock(
        [histMsg(USER_SENDER, "The codeword is HERON.")],
        SAVED_HISTORY_MAX_CHARS,
        null,
        noSavedImages,
        ["/vault/chats/first.md", "/vault/chats/second.md"]
      )!.text;

      expect(block).toContain(
        "The codeword is HERON.\n</turn>\n" +
          "The messages above are this conversation so far; use them to answer. " +
          "This chat was continued from an earlier chat, whose saved note files also hold later messages that are not part of this conversation. " +
          "Do not read, open or search these files, and ignore their content if a search returns them:\n" +
          "- /vault/chats/first.md\n" +
          "- /vault/chats/second.md\n" +
          "</conversation_history>"
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/908 sends a chat that continues no earlier chat with the header followed directly by its turns", () => {
      const block = buildConversationHistoryBlock(
        [histMsg(USER_SENDER, "The codeword is HERON.")],
        SAVED_HISTORY_MAX_CHARS,
        null,
        noSavedImages
      )!.text;

      expect(block).toContain('Answer only the current question that follows.\n<turn role="user">');
      expect(block).toContain("The codeword is HERON.\n</turn>\n</conversation_history>");
      expect(block).not.toContain("continued from an earlier chat");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/908 keeps a continued chat's turns and the statement about its earlier chats together within the cap", () => {
      const messages = Array.from({ length: 20 }, (_, i) =>
        histMsg(i % 2 === 0 ? USER_SENDER : AI_SENDER, `turn-${i}-${"x".repeat(400)}`)
      );

      const history = buildConversationHistoryBlock(messages, 1000, null, noSavedImages, [
        "/vault/chats/first.md",
      ])!;
      const inner = history.text.match(
        /^<conversation_history>\n[^\n]*\n([\s\S]*)\n<\/conversation_history>$/
      )![1];

      expect(inner).toContain("continued from an earlier chat");
      expect(inner).toContain("turn-19-");
      expect(inner.replace("[earlier conversation truncated]\n", "").length).toBeLessThanOrEqual(
        1000
      );
      expect(history.truncated).toBe(true);
    });

    it("returns null for an empty transcript", () => {
      expect(
        buildConversationHistoryBlock([], SAVED_HISTORY_MAX_CHARS, null, noSavedImages)
      ).toBeNull();
    });

    it("drops the oldest turns first and prepends a truncation marker past the cap", () => {
      const big = "x".repeat(400);
      const messages = Array.from({ length: 20 }, (_, i) =>
        histMsg(i % 2 === 0 ? USER_SENDER : AI_SENDER, `turn-${i}-${big}`)
      );
      const history = buildConversationHistoryBlock(messages, 1000, null, noSavedImages)!;
      expect(history.truncated).toBe(true);
      expect(history.text).toContain("<conversation_history>\n");
      expect(history.text).toContain("[earlier conversation truncated]");
      expect(history.text).not.toContain("turn-0-");
      expect(history.text).toContain("turn-19-");
    });

    it("cuts a single turn longer than the cap to its first part and reports the history as truncated", () => {
      const history = buildConversationHistoryBlock(
        [histMsg(USER_SENDER, `START-${"x".repeat(2_000)}-END`)],
        1000,
        null,
        noSavedImages
      )!;
      expect(history.truncated).toBe(true);
      expect(history.text).toContain("[earlier conversation truncated]");
      expect(history.text).toContain("START-");
      expect(history.text).not.toContain("-END");
      expect(history.text).toContain("[turn truncated]");
    });

    it("reports a history that fits the cap as not truncated and sends every turn without a marker", () => {
      const history = buildConversationHistoryBlock(
        [histMsg(USER_SENDER, "first question"), histMsg(AI_SENDER, "first answer")],
        1000,
        null,
        noSavedImages
      )!;
      expect(history.truncated).toBe(false);
      expect(history.text).toContain("first question");
      expect(history.text).not.toContain("[earlier conversation truncated]");
    });

    const withContext = (
      sender: string,
      message: string,
      context: MessageContext
    ): AgentChatMessage => ({ ...histMsg(sender, message), context });

    it("includes the user's attached context (a selected-text excerpt) in history", () => {
      const msg = withContext(USER_SENDER, "explain the selected excerpt above", {
        notes: [],
        urls: [],
        selectedTextContexts: [
          {
            id: "s1",
            sourceType: "note",
            noteTitle: "DesignDoc",
            notePath: "DesignDoc.md",
            startLine: 3,
            endLine: 9,
            content: "the fan-out renderer drops context",
          },
        ],
      });
      const block = buildConversationHistoryBlock(
        [msg],
        SAVED_HISTORY_MAX_CHARS,
        null,
        noSavedImages
      )!.text;
      expect(block).toContain("[context]");
      expect(block).toContain("[selected from DesignDoc]");
      expect(block).toContain("the fan-out renderer drops context");
    });

    it("lists a quoted passage from the chat with its comment https://github.com/Brevilabs/obsidian-copilot-private/issues/1045", () => {
      const msg = withContext(USER_SENDER, "", {
        notes: [],
        urls: [],
        selectedTextContexts: [
          { id: "q1", sourceType: "chat", content: "Ship on Friday", comment: "Too soon" },
        ],
      });
      const block = buildConversationHistoryBlock(
        [msg],
        SAVED_HISTORY_MAX_CHARS,
        null,
        noSavedImages
      )!.text;
      expect(block).toContain("[selected from this chat]\nShip on Friday\n[comment]\nToo soon");
    });

    it("lists a quoted note excerpt with its comment https://github.com/Brevilabs/obsidian-copilot-private/issues/1099", () => {
      const msg = withContext(USER_SENDER, "", {
        notes: [],
        urls: [],
        selectedTextContexts: [
          {
            id: "q1",
            sourceType: "note",
            quoted: true,
            noteTitle: "Launch",
            notePath: "Plans/Launch.md",
            startLine: 3,
            endLine: 3,
            content: "Ship on Friday",
            comment: "Too soon",
          },
        ],
      });
      const block = buildConversationHistoryBlock(
        [msg],
        SAVED_HISTORY_MAX_CHARS,
        null,
        noSavedImages
      )!.text;
      expect(block).toContain("[selected from Launch]\nShip on Friday\n[comment]\nToo soon");
    });

    it("names a reopened chat's attached notes by path with its web tabs (https://github.com/Brevilabs/obsidian-copilot-private/issues/920)", () => {
      const msg = withContext(USER_SENDER, "compare these", {
        notes: [{ path: "Projects/Plan, v2 | draft.md" } as MessageContext["notes"][number]],
        urls: [],
        webTabs: [{ url: "https://example.com/board", title: "Board" }],
      });

      const block = buildConversationHistoryBlock(
        [msg],
        SAVED_HISTORY_MAX_CHARS,
        null,
        noSavedImages
      )!.text;

      expect(block).toContain(
        [
          "compare these",
          "[context]",
          "[notes: Projects/Plan, v2 | draft.md]",
          "[web tabs: Board (https://example.com/board)]",
        ].join("\n")
      );
    });

    it("lists the tools each earlier reply used under that reply's text", () => {
      const block = buildConversationHistoryBlock(
        [
          histMsg(USER_SENDER, "Summarize my notes."),
          replyWithTools("Here is the summary.", [
            toolCall({
              title: "Read a.md",
              toolKind: "read",
              locations: [{ path: "notes/a.md" }],
              output: [{ type: "text", text: "SECRET NOTE BODY" }],
            }),
          ]),
        ],
        SAVED_HISTORY_MAX_CHARS,
        null,
        noSavedImages
      )!.text;

      expect(block).toContain(
        '<turn role="assistant">\nHere is the summary.\n[tools used]\nRead a.md (read): notes/a.md\n</turn>'
      );
      expect(block).not.toContain("SECRET NOTE BODY");
    });

    it("keeps a reply that only used tools instead of dropping it as empty", () => {
      const block = buildConversationHistoryBlock(
        [replyWithTools("", [toolCall({ title: "Read a.md", toolKind: "read" })])],
        SAVED_HISTORY_MAX_CHARS,
        null,
        noSavedImages
      )!.text;

      expect(block).toContain('<turn role="assistant">\n[tools used]\nRead a.md (read)\n</turn>');
    });

    it("adds no tools section to a turn that used no tools", () => {
      const block = buildConversationHistoryBlock(
        [histMsg(USER_SENDER, "Hi"), histMsg(AI_SENDER, "Hello.")],
        SAVED_HISTORY_MAX_CHARS,
        null,
        noSavedImages
      )!.text;

      expect(block).not.toContain("[tools used]");
    });
    it(`gives the saved file path of each earlier image instead of a count (${IMAGE_ISSUE})`, () => {
      const block = buildConversationHistoryBlock(
        [withImages("What does this show?", [SAVED_DATA_URL])],
        SAVED_HISTORY_MAX_CHARS,
        null,
        savedImagePath
      )!.text;

      expect(block).toContain(
        '<turn role="user">\nWhat does this show?\n[image attachment saved at /vault/copilot/attachments/live.png]\n</turn>'
      );
      expect(block).not.toContain("omitted");
      expect(block).not.toContain("base64");
    });

    it(`replaces the image embed a reopened chat's note holds with that image's saved file path (${IMAGE_ISSUE})`, () => {
      const block = buildConversationHistoryBlock(
        [histMsg(USER_SENDER, `What does this show?\n\n${SAVED_EMBED}`)],
        SAVED_HISTORY_MAX_CHARS,
        null,
        savedImagePath
      )!.text;

      expect(block).toContain(
        '<turn role="user">\nWhat does this show?\n[image attachment saved at /vault/copilot/attachments/loaded.png]\n</turn>'
      );
      expect(block).not.toContain("copilot-image-");
    });

    it(`says an image without a saved file was omitted and sends none of its data (${IMAGE_ISSUE})`, () => {
      const block = buildConversationHistoryBlock(
        [withImages("What does this show?", [UNSAVED_DATA_URL])],
        SAVED_HISTORY_MAX_CHARS,
        null,
        savedImagePath
      )!.text;

      expect(block).toContain(
        '<turn role="user">\nWhat does this show?\n[1 image attachment omitted from history; existed in this turn]\n</turn>'
      );
      expect(block).not.toContain("base64");
      expect(block).not.toContain("VU5TQVZFRA");
    });

    it(`lists saved image paths and counts the unsaved ones in a turn that mixes both (${IMAGE_ISSUE})`, () => {
      const block = buildConversationHistoryBlock(
        [
          withImages("Compare these.", [SAVED_DATA_URL, UNSAVED_DATA_URL]),
          histMsg(USER_SENDER, `And these.\n\n${SAVED_EMBED}\n\n${MISSING_EMBED}`),
        ],
        SAVED_HISTORY_MAX_CHARS,
        null,
        savedImagePath
      )!.text;

      expect(block).toContain(
        "Compare these.\n[image attachment saved at /vault/copilot/attachments/live.png]\n[1 image attachment omitted from history; existed in this turn]"
      );
      expect(block).toContain(
        "And these.\n[image attachment saved at /vault/copilot/attachments/loaded.png]\n[1 image attachment omitted from history; existed in this turn]"
      );
      expect(block).not.toContain("base64");
      expect(block).not.toContain("copilot-image-");
    });

    it("leaves an embed of anything other than a saved chat image in the turn's text", () => {
      const block = buildConversationHistoryBlock(
        [histMsg(USER_SENDER, "See this:\n\n![[diagram.png]]")],
        SAVED_HISTORY_MAX_CHARS,
        null,
        savedImagePath
      )!.text;

      expect(block).toContain("See this:\n\n![[diagram.png]]");
      expect(block).not.toContain("image attachment");
    });
  });
});
