/* eslint-disable obsidianmd/no-tfile-tfolder-cast -- test fixtures; not real TFiles */
import {
  extractChatTitle,
  fileToHistoryItem,
  parseChatTimestamp,
  formatChatNoteMessage,
  stampLastAccessedAt,
} from "@/utils/chatHistoryUtils";
import { RecentUsageManager } from "@/utils/recentUsageManager";
import type { App, TFile } from "obsidian";

function makeApp(frontmatter: Record<string, unknown>) {
  return {
    metadataCache: {
      getFileCache: jest.fn(() => ({ frontmatter })),
    },
  } as unknown as App;
}

function makeFile(): TFile {
  return {
    path: "test-folder/agent__chat.md",
    basename: "agent__chat",
    stat: { ctime: 1735732800000, mtime: 1735732800000 },
  } as unknown as TFile;
}

describe("chatHistoryUtils", () => {
  describe("fileToHistoryItem()", () => {
    it("builds a history item from the note path and its frontmatter topic, epoch, last access and backend", () => {
      const app = makeApp({
        epoch: 1735732800000,
        topic: "Planning",
        lastAccessedAt: 1735732900000,
        backendId: " codex ",
      });

      const item = fileToHistoryItem(app, makeFile(), new RecentUsageManager<string>());

      expect(item).toEqual({
        id: "test-folder/agent__chat.md",
        title: "Planning",
        createdAt: new Date(1735732800000),
        lastAccessedAt: new Date(1735732900000),
        backendId: "codex",
        projectId: undefined,
      });
    });

    it("names the chat's teammate from its frontmatter, and none for a Copilot chat (https://github.com/Brevilabs/obsidian-copilot-private/issues/588)", () => {
      const agentChat = makeApp({ epoch: 1735732800000, teammate: " coco " });
      const copilotChat = makeApp({ epoch: 1735732800000 });

      expect(fileToHistoryItem(agentChat, makeFile(), new RecentUsageManager()).agent).toBe("coco");
      expect(fileToHistoryItem(copilotChat, makeFile(), new RecentUsageManager()).agent).toBe(
        undefined
      );
    });

    it("names no teammate for a hand-edited teammate value that is not text, so archiving a teammate's chats never matches it (https://github.com/Brevilabs/obsidian-copilot-private/issues/940)", () => {
      const agents = [["coco"], 5, null].map(
        (teammate) =>
          fileToHistoryItem(
            makeApp({ epoch: 1735732800000, teammate }),
            makeFile(),
            new RecentUsageManager()
          ).agent
      );

      expect(agents).toEqual([undefined, undefined, undefined]);
    });

    it("extracts a string projectId from frontmatter", () => {
      const app = makeApp({ epoch: 1735732800000, projectId: "proj-123" });
      const item = fileToHistoryItem(app, makeFile(), new RecentUsageManager<string>());
      expect(item.projectId).toBe("proj-123");
    });

    it("coerces a numeric projectId (unquoted YAML) to a string", () => {
      const app = makeApp({ epoch: 1735732800000, projectId: 123 });
      const item = fileToHistoryItem(app, makeFile(), new RecentUsageManager<string>());
      expect(item.projectId).toBe("123");
    });

    it("leaves projectId undefined when absent (no GLOBAL_SCOPE default in this layer)", () => {
      const app = makeApp({ epoch: 1735732800000 });
      const item = fileToHistoryItem(app, makeFile(), new RecentUsageManager<string>());
      expect(item.projectId).toBeUndefined();
    });

    it("treats a blank projectId as undefined", () => {
      const app = makeApp({ epoch: 1735732800000, projectId: "   " });
      const item = fileToHistoryItem(app, makeFile(), new RecentUsageManager<string>());
      expect(item.projectId).toBeUndefined();
    });
  });

  describe("extractChatTitle()", () => {
    function noteNamed(basename: string): TFile {
      return { path: `test-folder/${basename}.md`, basename } as unknown as TFile;
    }

    it("uses the note's topic as the title", () => {
      const app = makeApp({ topic: " Planning ", projectId: "proj-123" });
      expect(extractChatTitle(app, noteNamed("agent__20260101_120000__Write_a_poem"))).toBe(
        "Planning"
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/815 uses the agentLabel of an Agent Mode note saved with no topic", () => {
      const app = makeApp({ agentLabel: "Garden planting schedule" });
      expect(extractChatTitle(app, noteNamed("agent__20260101_120000__Plan_the_garden"))).toBe(
        "Garden planting schedule"
      );
    });

    it("derives a global chat's title from its filename without the agent prefix, date and time", () => {
      const app = makeApp({});
      expect(extractChatTitle(app, noteNamed("agent__20260101_120000__Write_a_poem"))).toBe(
        "Write a poem"
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/809 derives an untitled Agent Mode project chat's title without the agent prefix", () => {
      const app = makeApp({ projectId: "proj-123" });
      expect(extractChatTitle(app, noteNamed("agent__20260101_120000__Write_a_poem"))).toBe(
        "Write a poem"
      );
    });

    it("derives a legacy project chat's title without its project id prefix", () => {
      const app = makeApp({ projectId: "My project" });
      expect(extractChatTitle(app, noteNamed("My project__20260101_120000__Write_a_poem"))).toBe(
        "Write a poem"
      );
    });
  });

  describe("formatChatNoteMessage()", () => {
    it("writes a message that starts with text on the sender's line", () => {
      expect(formatChatNoteMessage("ai", "Here is the plan.")).toBe("**ai**: Here is the plan.");
    });

    it.each([
      ["a code fence", "```mermaid\nflowchart LR\n  A --> B\n```"],
      ["a heading", "## Callouts\nUse them."],
      ["a list", "- one\n- two"],
      ["a numbered list", "1. one\n2. two"],
      ["a quote", "> [!note] Tip"],
      ["a table", "| a | b |\n| --- | --- |"],
    ])(
      `starts a message that opens with %s on its own paragraph so the block renders (${"https://github.com/Brevilabs/obsidian-copilot-private/issues/889"})`,
      (_, body) => {
        expect(formatChatNoteMessage("ai", body)).toBe(`**ai**: \n\n${body}`);
      }
    );
  });

  describe("stampLastAccessedAt()", () => {
    const QUIET_ARCHIVE_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";

    it(`moves an agent chat note's last-active time to the open and keeps the old one as the chat's reply time when the note has none (${QUIET_ARCHIVE_ISSUE})`, () => {
      const frontmatter: Record<string, unknown> = {
        mode: "agent",
        epoch: 1_000,
        lastAccessedAt: 5_000,
      };

      const stamped = stampLastAccessedAt(frontmatter, 9_000, 1_000);

      expect(stamped).toBe(9_000);
      expect(frontmatter).toEqual({
        mode: "agent",
        epoch: 1_000,
        lastAccessedAt: 9_000,
        lastReplyAt: 5_000,
      });
    });

    it(`keeps the chat's creation time as its reply time when the note has no last-active time either (${QUIET_ARCHIVE_ISSUE})`, () => {
      const frontmatter: Record<string, unknown> = { mode: "agent", epoch: 1_000 };

      stampLastAccessedAt(frontmatter, 9_000, 1_000);

      expect(frontmatter).toEqual({
        mode: "agent",
        epoch: 1_000,
        lastAccessedAt: 9_000,
        lastReplyAt: 1_000,
      });
    });

    it("keeps the reply time a note already has", () => {
      const frontmatter: Record<string, unknown> = {
        mode: "agent",
        lastAccessedAt: 5_000,
        lastReplyAt: 7_000,
      };

      stampLastAccessedAt(frontmatter, 9_000, 1_000);

      expect(frontmatter).toEqual({ mode: "agent", lastAccessedAt: 9_000, lastReplyAt: 7_000 });
    });

    it(`moves only the last-active time of a chat note the new home never lists, such as a non-agent chat (${QUIET_ARCHIVE_ISSUE})`, () => {
      const frontmatter: Record<string, unknown> = { epoch: 1_000, lastAccessedAt: 5_000 };

      stampLastAccessedAt(frontmatter, 9_000, 1_000);

      expect(frontmatter).toEqual({ epoch: 1_000, lastAccessedAt: 9_000 });
    });

    it("leaves the note unchanged and returns its time when that time is not older than the open", () => {
      const frontmatter: Record<string, unknown> = { mode: "agent", lastAccessedAt: 9_500 };

      expect(stampLastAccessedAt(frontmatter, 9_000, 1_000)).toBe(9_500);
      expect(frontmatter).toEqual({ mode: "agent", lastAccessedAt: 9_500 });
    });
  });

  describe("parseChatTimestamp()", () => {
    it("accepts a pin time written as a YAML number", () => {
      expect(parseChatTimestamp(1735733000000)).toBe(1735733000000);
    });

    it("accepts a pin time read back as text from a note outside the metadata cache", () => {
      expect(parseChatTimestamp("1735733000000")).toBe(1735733000000);
    });

    it("treats a missing, non-numeric, zero, or negative value as not pinned", () => {
      expect(parseChatTimestamp(undefined)).toBeUndefined();
      expect(parseChatTimestamp("yesterday")).toBeUndefined();
      expect(parseChatTimestamp(0)).toBeUndefined();
      expect(parseChatTimestamp(-5)).toBeUndefined();
      expect(parseChatTimestamp(true)).toBeUndefined();
    });
  });
});
