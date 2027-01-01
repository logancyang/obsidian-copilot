import {
  AgentSessionIndex,
  type AgentSessionIndexStorage,
  type AskedConversation,
} from "./AgentSessionIndex";
import type { TurnFileChange } from "./types";

jest.mock("@/logger", () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
}));

const INDEX_PATH = "config/plugins/copilot/agent-chat-index.json";
const ISSUE_977 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/977";
const ISSUE_980 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/980";
const ISSUE_1059 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1059";
const ISSUE_1063 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1063";
const ISSUE_1064 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1064";
const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";
const ISSUE_1135 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";
const ISSUE_1187 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1187";
const WAITING_REPLY = Object.freeze({
  kind: "waiting" as const,
  text: "Bash: echo hi",
  images: Object.freeze([]),
});
const FINISHED_REPLY = Object.freeze({
  kind: "reply" as const,
  text: "The launch budget is $8k, with the video under two minutes.",
  images: Object.freeze(["Attachments/budget.png"]),
});

function change(path: string, status: TurnFileChange["status"]): TurnFileChange {
  return {
    path,
    status,
    before: status === "created" ? null : "old",
    after: status === "deleted" ? null : "new",
    additions: 1,
    deletions: status === "created" ? 0 : 1,
  };
}

function makeStorage(initial?: Record<string, string>): AgentSessionIndexStorage & {
  files: Map<string, string>;
} {
  const files = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    files,
    exists: async (p) => files.has(p),
    read: async (p) => {
      const content = files.get(p);
      if (content === undefined) throw new Error(`ENOENT: ${p}`);
      return content;
    },
    write: async (p, c) => {
      files.set(p, c);
    },
  };
}

function entry(overrides: Partial<Parameters<AgentSessionIndex["recordSession"]>[0]> = {}) {
  return {
    backendId: "opencode",
    sessionId: "s1",
    title: "Refactor the daily template",
    createdAtMs: 1_000,
    lastAccessedAtMs: 2_000,
    ...overrides,
  };
}

function asked(overrides: Partial<AskedConversation> = {}): AskedConversation {
  return {
    backendId: "claude",
    sessionId: "maya-hidden-1",
    model: { baseModelId: "haiku", effort: null },
    agent: "maya",
    askedBy: "coco",
    askedIn: { backendId: "claude", sessionId: "coco-chat-1" },
    firstAtMs: 1_000,
    lastAtMs: 2_000,
    asks: 1,
    firstAsk: "Is $8k right for the launch?",
    latestAnswer: "Yes, if the video stays under two minutes.",
    ending: "finished",
    ...overrides,
  };
}

describe("AgentSessionIndex", () => {
  describe("recordSession()", () => {
    it(`keeps whether the chat waits on the user when the chat's details are saved again (${ISSUE_1187})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.setAttention("opencode", "s1", "waiting");

      await index.recordSession(entry({ title: "Renamed" }));

      expect((await index.getEntry("opencode", "s1"))?.attention).toBe("waiting");
    });

    it("keeps a follow-up across metadata touches and reload without replacing the older reply (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", async () => {
      const storage = makeStorage();
      const index = new AgentSessionIndex(storage, INDEX_PATH);
      const lastMessage = { kind: "reply" as const, text: "What about June?", images: [] };
      await index.recordSession(entry({ reply: FINISHED_REPLY }));
      await index.recordSession(entry({ lastMessage }));
      await index.recordSession(entry({ title: "Renamed" }));
      await index.flush();
      expect(
        await new AgentSessionIndex(storage, INDEX_PATH).getEntry("opencode", "s1")
      ).toMatchObject({
        lastMessage,
        reply: FINISHED_REPLY,
        title: "Renamed",
      });
    });

    it("records sessions and lists them", async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordSession(entry({ backendId: "codex", sessionId: "s2", title: null }));
      const entries = await index.getEntries();
      expect(entries).toHaveLength(2);
      expect(await index.getEntry("opencode", "s1")).toMatchObject({
        title: "Refactor the daily template",
      });
    });

    it("keeps earliest createdAt, latest lastAccessed, and known title", async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry({ createdAtMs: 1_000, lastAccessedAtMs: 5_000 }));
      await index.recordSession(
        entry({ title: null, createdAtMs: 3_000, lastAccessedAtMs: 4_000 })
      );
      expect(await index.getEntry("opencode", "s1")).toMatchObject({
        title: "Refactor the daily template",
        createdAtMs: 1_000,
        lastAccessedAtMs: 5_000,
      });
    });

    it("keeps the model a chat last ran when a later record names none (https://github.com/logancyang/obsidian-copilot/issues/4274)", async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry({ model: { baseModelId: "sonnet", effort: "high" } }));
      await index.recordSession(entry({ model: { baseModelId: "opus", effort: "high" } }));
      await index.recordSession(entry({ lastAccessedAtMs: 9_000 }));
      expect((await index.getEntry("opencode", "s1"))?.model).toEqual({
        baseModelId: "opus",
        effort: "high",
      });
    });

    it(`keeps a chat's last reply and unread state when the chat is recorded again, and takes a newer summary of that reply when given one (${ISSUE_1059})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000);

      await index.recordSession(entry({ title: "Launch budget", lastAccessedAtMs: 9_000 }));

      expect(await index.getEntry("opencode", "s1")).toMatchObject({
        title: "Launch budget",
        lastReplyAtMs: 7_000,
        unread: true,
        reply: FINISHED_REPLY,
      });

      const completed = { ...FINISHED_REPLY, text: `${FINISHED_REPLY.text} It covers the video.` };
      await index.recordSession(entry({ lastAccessedAtMs: 9_500, reply: completed }));

      expect(await index.getEntry("opencode", "s1")).toMatchObject({
        lastReplyAtMs: 7_000,
        unread: true,
        reply: completed,
      });
    });

    it(`keeps a chat's latest message time, so a later record with an older time or none never moves it back, also after a reload (${ISSUE_1134})`, async () => {
      const storage = makeStorage();
      const index = new AgentSessionIndex(storage, INDEX_PATH);
      await index.recordSession(entry({ lastMessageAtMs: 5_000 }));
      await index.recordSession(entry({ lastMessageAtMs: 4_000, lastAccessedAtMs: 9_000 }));
      await index.recordSession(entry({ lastAccessedAtMs: 9_500 }));
      await index.flush();

      const reloaded = new AgentSessionIndex(storage, INDEX_PATH);
      expect((await reloaded.getEntry("opencode", "s1"))?.lastMessageAtMs).toBe(5_000);

      await reloaded.recordSession(entry({ lastMessageAtMs: 8_000 }));
      expect((await reloaded.getEntry("opencode", "s1"))?.lastMessageAtMs).toBe(8_000);
    });

    it(`keeps the files a chat changed while unread when the chat is recorded again (${ISSUE_1064})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000, [
        [change("Budget.md", "modified")],
      ]);

      await index.recordSession(entry({ lastAccessedAtMs: 9_000 }));

      expect((await index.getEntry("opencode", "s1"))?.changedFiles).toEqual([
        { path: "Budget.md", status: "modified" },
      ]);
    });
  });

  describe("recordReply()", () => {
    it(`drops the verdict on the previous reply, so the new reply is judged afresh (${ISSUE_1187})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.setAttention("opencode", "s1", "waiting");

      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000);

      expect((await index.getEntry("opencode", "s1"))?.attention).toBeUndefined();
    });

    it(`saves when the reply landed, whether it is unread, and its summary, all kept after a reload (${ISSUE_1059})`, async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      await first.recordSession(entry());

      await first.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000);
      await first.flush();

      const reloaded = new AgentSessionIndex(storage, INDEX_PATH);
      expect(await reloaded.getEntry("opencode", "s1")).toMatchObject({
        lastReplyAtMs: 7_000,
        unread: true,
        reply: FINISHED_REPLY,
      });
    });

    it(`replaces the previous reply and keeps a read chat read (${ISSUE_1059})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000);
      const failed = { kind: "failed" as const, text: "Rate limit reached", images: [] };

      await index.recordReply("opencode", "s1", failed, false, 8_000);

      const saved = await index.getEntry("opencode", "s1");
      expect(saved).toMatchObject({ lastReplyAtMs: 8_000, reply: failed });
      expect(saved?.unread).toBeUndefined();
    });

    it(`records nothing for a chat the index does not list (${ISSUE_1059})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);

      await index.recordReply("opencode", "missing", FINISHED_REPLY, true, 7_000);

      expect(await index.getEntries()).toEqual([]);
    });

    it(`lists the files every unread turn created or edited, newest turn first, with a file the chat created still new, all kept after a reload (${ISSUE_1064})`, async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      await first.recordSession(entry());

      await first.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000, [
        [change("Launch/Plan.md", "created"), change("Budget.md", "modified")],
      ]);
      await first.recordReply("opencode", "s1", FINISHED_REPLY, true, 8_000, [
        [change("Launch/Plan.md", "modified"), change("Inbox.md", "modified")],
      ]);
      await first.flush();

      const reloaded = new AgentSessionIndex(storage, INDEX_PATH);
      expect((await reloaded.getEntry("opencode", "s1"))?.changedFiles).toEqual([
        { path: "Inbox.md", status: "modified" },
        { path: "Launch/Plan.md", status: "created" },
        { path: "Budget.md", status: "modified" },
      ]);
    });

    it(`leaves out a file an unread turn deleted, even one an earlier unread turn listed (${ISSUE_1064})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000, [
        [change("Draft.md", "created"), change("Budget.md", "modified")],
      ]);

      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 8_000, [
        [change("Draft.md", "deleted"), change("Old notes.md", "deleted")],
      ]);

      expect((await index.getEntry("opencode", "s1"))?.changedFiles).toEqual([
        { path: "Budget.md", status: "modified" },
      ]);
    });

    it(`starts a new file list for a turn that ends after the chat was read, and keeps none for a turn the user saw end (${ISSUE_1064})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, false, 7_000, [
        [change("Seen.md", "modified")],
      ]);
      expect((await index.getEntry("opencode", "s1"))?.changedFiles).toBeUndefined();

      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 8_000, [
        [change("Unseen.md", "created")],
      ]);

      expect((await index.getEntry("opencode", "s1"))?.changedFiles).toEqual([
        { path: "Unseen.md", status: "created" },
      ]);
    });

    it(`lists the files of several replies recorded at once, newest reply first, with a later reply's delete or edit applied (${ISSUE_1064})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());

      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000, [
        [change("Draft.md", "created"), change("Research/Plan.md", "created")],
        [change("Draft.md", "deleted"), change("Research/Plan.md", "modified")],
        [change("Budget.md", "modified")],
      ]);

      expect((await index.getEntry("opencode", "s1"))?.changedFiles).toEqual([
        { path: "Budget.md", status: "modified" },
        { path: "Research/Plan.md", status: "created" },
      ]);
    });

    it(`keeps only the 50 most recently changed files of a chat (${ISSUE_1064})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      const older = Array.from({ length: 40 }, (_, i) => change(`older/${i}.md`, "modified"));
      const newer = Array.from({ length: 30 }, (_, i) => change(`newer/${i}.md`, "modified"));
      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000, [older]);

      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 8_000, [newer]);

      const files = (await index.getEntry("opencode", "s1"))?.changedFiles ?? [];
      expect(files).toHaveLength(50);
      expect(files.filter((file) => file.path.startsWith("newer/"))).toHaveLength(30);
    });
  });

  describe("addChangedFiles()", () => {
    it(`adds files to an unread chat's list after its reply was recorded, newest reply first (${ISSUE_1064})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000, [
        [change("Budget.md", "modified")],
      ]);

      expect(
        await index.addChangedFiles("opencode", "s1", [[change("Launch/Plan.md", "created")]])
      ).toBe(true);

      expect(await index.getEntry("opencode", "s1")).toMatchObject({
        lastReplyAtMs: 7_000,
        reply: FINISHED_REPLY,
        changedFiles: [
          { path: "Launch/Plan.md", status: "created" },
          { path: "Budget.md", status: "modified" },
        ],
      });
    });

    it(`adds nothing to a chat that was read or is not listed (${ISSUE_1064})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, false, 7_000);
      const files = [[change("Budget.md", "modified")]];

      expect(await index.addChangedFiles("opencode", "s1", files)).toBe(false);
      expect(await index.addChangedFiles("opencode", "missing", files)).toBe(false);
      expect((await index.getEntry("opencode", "s1"))?.changedFiles).toBeUndefined();
    });
  });

  describe("markRead()", () => {
    it(`clears an unread chat, keeps its reply, and reports that it was unread (${ISSUE_1059})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000);

      const cleared = await index.markRead("opencode", "s1");

      expect(cleared).toBe(true);
      expect(await index.getEntry("opencode", "s1")).toMatchObject({
        lastReplyAtMs: 7_000,
        reply: FINISHED_REPLY,
      });
      expect((await index.getEntry("opencode", "s1"))?.unread).toBeUndefined();
    });

    it(`clears the files the chat changed while it was unread (${ISSUE_1064})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000, [
        [change("Budget.md", "modified")],
      ]);

      await index.markRead("opencode", "s1");

      expect((await index.getEntry("opencode", "s1"))?.changedFiles).toBeUndefined();
    });

    it(`reports false for a chat that is already read or not listed (${ISSUE_1059})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, false, 7_000);

      expect(await index.markRead("opencode", "s1")).toBe(false);
      expect(await index.markRead("opencode", "missing")).toBe(false);
    });
  });

  describe("markDone()", () => {
    it(`marks an unread chat done and read, drops its changed files, keeps its reply, and keeps it done after a reload (${ISSUE_1187})`, async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      await first.recordSession(entry());
      await first.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000, [
        [change("Budget.md", "modified")],
      ]);
      await first.setAttention("opencode", "s1", "waiting");

      expect(await first.markDone("opencode", "s1")).toBe(true);
      await first.flush();

      const saved = await new AgentSessionIndex(storage, INDEX_PATH).getEntry("opencode", "s1");
      expect(saved).toMatchObject({ attention: "done", reply: FINISHED_REPLY });
      expect(saved?.unread).toBeUndefined();
      expect(saved?.changedFiles).toBeUndefined();
    });

    it(`reports false for a chat that is already done and read, or not listed (${ISSUE_1187})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.markDone("opencode", "s1");

      expect(await index.markDone("opencode", "s1")).toBe(false);
      expect(await index.markDone("opencode", "missing")).toBe(false);
    });
  });

  describe("setAttention()", () => {
    it(`saves whether the chat waits on the user, clears it when given nothing, and reports each change (${ISSUE_1187})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());

      expect(await index.setAttention("opencode", "s1", "waiting")).toBe(true);
      expect((await index.getEntry("opencode", "s1"))?.attention).toBe("waiting");
      expect(await index.setAttention("opencode", "s1", "waiting")).toBe(false);
      expect(await index.setAttention("opencode", "s1", undefined)).toBe(true);
      expect((await index.getEntry("opencode", "s1"))?.attention).toBeUndefined();
    });

    it(`reports false for a chat the index does not list (${ISSUE_1187})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);

      expect(await index.setAttention("opencode", "missing", "waiting")).toBe(false);
      expect(await index.getEntries()).toEqual([]);
    });
  });

  describe("endWait()", () => {
    it(`marks a chat that was waiting on the user as read and drops the request it no longer waits on, keeping when the reply landed (${ISSUE_1063})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", WAITING_REPLY, true, 7_000);

      expect(await index.endWait("opencode", "s1")).toBe(true);

      const saved = await index.getEntry("opencode", "s1");
      expect(saved?.lastReplyAtMs).toBe(7_000);
      expect(saved?.reply).toBeUndefined();
      expect(saved?.unread).toBeUndefined();
    });

    it(`clears the files the chat changed while unread, since answering it read the chat (${ISSUE_1064})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 6_000, [
        [change("Budget.md", "modified")],
      ]);
      await index.recordReply("opencode", "s1", WAITING_REPLY, true, 7_000);

      await index.endWait("opencode", "s1");

      expect((await index.getEntry("opencode", "s1"))?.changedFiles).toBeUndefined();
    });

    it(`changes nothing for a chat whose last turn did not end waiting, or that is not listed (${ISSUE_1063})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.recordReply("opencode", "s1", FINISHED_REPLY, true, 7_000);

      expect(await index.endWait("opencode", "s1")).toBe(false);
      expect(await index.endWait("opencode", "missing")).toBe(false);
      expect(await index.getEntry("opencode", "s1")).toMatchObject({
        unread: true,
        reply: FINISHED_REPLY,
      });
    });
  });

  describe("setTitle()", () => {
    it("renames an entry", async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry());
      await index.setTitle("opencode", "s1", "Renamed");
      expect((await index.getEntry("opencode", "s1"))?.title).toBe("Renamed");
    });
  });

  describe("touch()", () => {
    it("bumps lastAccessed to the current time", async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry({ lastAccessedAtMs: 1 }));
      await index.touch("opencode", "s1");
      expect((await index.getEntry("opencode", "s1"))?.lastAccessedAtMs).toBeGreaterThan(1);
    });
  });

  describe("deleteSession()", () => {
    it(`removes the chat, which stays off the list after the index is reloaded from disk (${ISSUE_977})`, async () => {
      const storage = makeStorage();
      const index = new AgentSessionIndex(storage, INDEX_PATH);
      await index.recordSession(entry());
      await index.recordSession(entry({ sessionId: "kept" }));
      await index.deleteSession("opencode", "s1");
      await index.flushOrThrow();
      expect((await index.getEntries()).map((e) => e.sessionId)).toEqual(["kept"]);

      const reloaded = new AgentSessionIndex(storage, INDEX_PATH);
      expect((await reloaded.getEntries()).map((e) => e.sessionId)).toEqual(["kept"]);
    });

    it(`removes the conversations the deleted chat asked agents into and keeps the ones other chats asked (${ISSUE_980})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry({ backendId: "claude", sessionId: "coco-chat-1" }));
      await index.updateAskedConversation("claude", "maya-hidden-1", () => asked());
      await index.updateAskedConversation("claude", "maya-hidden-2", () =>
        asked({
          sessionId: "maya-hidden-2",
          askedIn: { backendId: "claude", sessionId: "copilot-chat" },
        })
      );

      await index.deleteSession("claude", "coco-chat-1");

      expect((await index.getAskedConversations()).map((c) => c.sessionId)).toEqual([
        "maya-hidden-2",
      ]);
    });
  });

  describe("updateAskedConversation()", () => {
    it(`records a conversation an agent was asked into in the file's own section, apart from the chats (${ISSUE_980})`, async () => {
      const storage = makeStorage();
      const index = new AgentSessionIndex(storage, INDEX_PATH);
      await index.recordSession(entry());

      await index.updateAskedConversation("claude", "maya-hidden-1", () => asked());
      await index.flushOrThrow();

      expect(await index.getAskedConversations()).toEqual([asked()]);
      expect((await index.getEntries()).map((e) => e.sessionId)).toEqual(["s1"]);
      const written = JSON.parse(storage.files.get(INDEX_PATH)!);
      expect(written.entries).toHaveLength(1);
      const { agent, ...savedFields } = asked();
      expect(written.askedConversations).toEqual([{ ...savedFields, teammate: agent }]);
    });

    it(`hands the change the conversation already recorded, and records nothing when the change keeps none (${ISSUE_980})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.updateAskedConversation("claude", "maya-hidden-1", () => asked());

      await index.updateAskedConversation("claude", "maya-hidden-1", (known) =>
        known ? { ...known, asks: known.asks + 1 } : undefined
      );
      await index.updateAskedConversation("claude", "unknown", (known) => known);

      expect(await index.getAskedConversations()).toEqual([asked({ asks: 2 })]);
    });
  });

  describe("deleteAskedConversations()", () => {
    it(`removes only the asked conversations that match, and leaves the chats (${ISSUE_980})`, async () => {
      const index = new AgentSessionIndex(makeStorage(), INDEX_PATH);
      await index.recordSession(entry({ teammate: "maya" }));
      await index.updateAskedConversation("claude", "maya-hidden-1", () => asked());
      await index.updateAskedConversation("claude", "leo-hidden-1", () =>
        asked({ sessionId: "leo-hidden-1", agent: "leo" })
      );

      await index.deleteAskedConversations((conversation) => conversation.agent === "maya");

      expect((await index.getAskedConversations()).map((c) => c.agent)).toEqual(["leo"]);
      expect(await index.getEntries()).toHaveLength(1);
    });
  });

  describe("getAskedConversations()", () => {
    it(`has none for an index file written before asked conversations were recorded (${ISSUE_980})`, async () => {
      const index = new AgentSessionIndex(
        makeStorage({ [INDEX_PATH]: JSON.stringify({ version: 1, entries: [entry()] }) }),
        INDEX_PATH
      );

      expect(await index.getAskedConversations()).toEqual([]);
      expect(await index.getEntries()).toHaveLength(1);
    });

    it(`restores asked conversations after a reload and drops malformed ones (${ISSUE_980})`, async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      await first.updateAskedConversation("claude", "maya-hidden-1", () => asked());
      await first.updateAskedConversation("codex", "copilot-asked", () =>
        asked({
          backendId: "codex",
          sessionId: "copilot-asked",
          askedBy: undefined,
          model: undefined,
          latestAnswer: undefined,
          ending: undefined,
        })
      );
      await first.flushOrThrow();
      const written = JSON.parse(storage.files.get(INDEX_PATH)!);
      written.askedConversations.push(
        { ...asked(), sessionId: "no-asking-chat", askedIn: null },
        { ...asked(), sessionId: "no-ask", firstAsk: 7 },
        "garbage"
      );
      storage.files.set(INDEX_PATH, JSON.stringify(written));

      const second = new AgentSessionIndex(storage, INDEX_PATH);

      expect(await second.getAskedConversations()).toEqual([
        asked(),
        {
          backendId: "codex",
          sessionId: "copilot-asked",
          agent: "maya",
          askedIn: { backendId: "claude", sessionId: "coco-chat-1" },
          firstAtMs: 1_000,
          lastAtMs: 2_000,
          asks: 1,
          firstAsk: "Is $8k right for the launch?",
        },
      ]);
    });
  });

  describe("flush()", () => {
    it("persists entries across instances", async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      await first.recordSession(entry());
      await first.flush();
      expect(storage.files.get(INDEX_PATH)).toContain("s1");

      const second = new AgentSessionIndex(storage, INDEX_PATH);
      expect(await second.getEntry("opencode", "s1")).toMatchObject({ sessionId: "s1" });
    });

    it("restores a user rename and its source after reload", async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      await first.recordSession(entry());
      await first.setTitle("opencode", "s1", "My rename");
      await first.flush();
      const second = new AgentSessionIndex(storage, INDEX_PATH);
      expect(await second.getEntry("opencode", "s1")).toMatchObject({
        title: "My rename",
        titleSource: "user",
      });
    });

    it("keeps only the 500 most recently opened chats, dropping the least recently opened", async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      for (let i = 1; i <= 501; i++) {
        await first.recordSession(
          entry({ sessionId: `chat-${i}`, createdAtMs: i, lastAccessedAtMs: i })
        );
      }
      await first.flush();
      const second = new AgentSessionIndex(storage, INDEX_PATH);
      expect(await second.getEntries()).toHaveLength(500);
      expect(await second.getEntry("opencode", "chat-1")).toBeNull();
      expect(await second.getEntry("opencode", "chat-2")).not.toBeNull();
      expect(await second.getEntry("opencode", "chat-501")).not.toBeNull();
    });

    it(`keeps only the 100 asked conversations asked or answered last, beside all 500 chats (${ISSUE_980})`, async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      for (let i = 1; i <= 500; i++) {
        await first.recordSession(
          entry({ sessionId: `chat-${i}`, createdAtMs: i, lastAccessedAtMs: i })
        );
      }
      for (let i = 1; i <= 101; i++) {
        await first.updateAskedConversation("claude", `hidden-${i}`, () =>
          asked({ sessionId: `hidden-${i}`, lastAtMs: i === 1 ? 5_000 : 1_000 + i })
        );
      }
      await first.flush();

      const second = new AgentSessionIndex(storage, INDEX_PATH);
      const kept = (await second.getAskedConversations()).map((c) => c.sessionId);
      expect(await second.getEntries()).toHaveLength(500);
      expect(kept).toHaveLength(100);
      expect(kept).toContain("hidden-1");
      expect(kept).not.toContain("hidden-2");
      expect(kept).toContain("hidden-3");
    });

    it("restores project scope after reload and leaves unscoped chats unscoped", async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      await first.recordSession(entry({ projectId: "proj-1" }));
      await first.recordSession(entry({ sessionId: "global-chat" }));
      await first.flush();
      const second = new AgentSessionIndex(storage, INDEX_PATH);
      expect((await second.getEntry("opencode", "s1"))?.projectId).toBe("proj-1");
      expect((await second.getEntry("opencode", "global-chat"))?.projectId).toBeUndefined();
    });

    it("restores each chat's recorded model after reload and drops a malformed one (https://github.com/logancyang/obsidian-copilot/issues/4274)", async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      await first.recordSession(entry({ model: { baseModelId: "opus", effort: null } }));
      await first.recordSession(
        entry({ sessionId: "bad-model", model: { effort: "high" } as never })
      );
      await first.flush();
      const second = new AgentSessionIndex(storage, INDEX_PATH);
      expect((await second.getEntry("opencode", "s1"))?.model).toEqual({
        baseModelId: "opus",
        effort: null,
      });
      expect((await second.getEntry("opencode", "bad-model"))?.model).toBeUndefined();
    });

    it("restores the teammate a chat runs as after reload, keeps it when a later record names none, and leaves other chats without one", async () => {
      const storage = makeStorage();
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      await first.recordSession(entry({ teammate: "coco" }));
      await first.recordSession(entry({ lastAccessedAtMs: 9_000 }));
      await first.recordSession(entry({ sessionId: "plain" }));
      await first.flush();
      expect(JSON.parse(storage.files.get(INDEX_PATH)!).entries[0]).toMatchObject({
        teammate: "coco",
      });
      const second = new AgentSessionIndex(storage, INDEX_PATH);
      expect((await second.getEntry("opencode", "s1"))?.teammate).toBe("coco");
      expect((await second.getEntry("opencode", "plain"))?.teammate).toBeUndefined();
    });
  });

  describe("flushOrThrow()", () => {
    it("writes the pending deletion before it resolves", async () => {
      const storage = makeStorage();
      const index = new AgentSessionIndex(storage, INDEX_PATH);
      await index.recordSession(entry());
      await index.deleteSession("opencode", "s1");
      await index.flushOrThrow();
      expect(JSON.parse(storage.files.get(INDEX_PATH)!)).toEqual({
        version: 1,
        replyTimesCopied: true,
        entries: [],
        askedConversations: [],
      });
    });

    it("rejects with the storage error when the write fails", async () => {
      const storage = makeStorage();
      storage.write = async () => {
        throw new Error("disk full");
      };
      const index = new AgentSessionIndex(storage, INDEX_PATH);
      await index.deleteSession("opencode", "s1");
      await expect(index.flushOrThrow()).rejects.toThrow("disk full");
    });
  });

  describe("getEntries()", () => {
    it(`loads a saved verdict and drops one the build does not know (${ISSUE_1187})`, async () => {
      const storage = makeStorage({
        [INDEX_PATH]: JSON.stringify({
          version: 1,
          entries: [
            entry({ sessionId: "waiting", attention: "waiting" }),
            { ...entry({ sessionId: "unknown" }), attention: "snoozed" },
          ],
        }),
      });

      const loaded = await new AgentSessionIndex(storage, INDEX_PATH).getEntries();

      expect(loaded.map((e) => [e.sessionId, e.attention])).toEqual([
        ["waiting", "waiting"],
        ["unknown", undefined],
      ]);
    });

    it(`lists a chat from an index file without reply fields as read with no reply summary (${ISSUE_1059})`, async () => {
      const storage = makeStorage({
        [INDEX_PATH]: JSON.stringify({ version: 1, entries: [entry()] }),
      });

      const [loaded] = await new AgentSessionIndex(storage, INDEX_PATH).getEntries();

      expect(loaded.unread).toBeUndefined();
      expect(loaded.reply).toBeUndefined();
    });

    it(`gives each chat of a 4.1.2 index that has no reply time its last-active time as its reply time, and keeps the reply times it has (${ISSUE_1135})`, async () => {
      const storage = makeStorage({
        [INDEX_PATH]: JSON.stringify({
          version: 1,
          entries: [
            entry({ sessionId: "answered", lastReplyAtMs: 1_500 }),
            entry({ sessionId: "opened", lastAccessedAtMs: 2_000 }),
            { backendId: "claude", sessionId: "created-only", createdAtMs: 900 },
            entry({ sessionId: "this-stack", lastAccessedAtMs: 3_000, lastMessageAtMs: 2_500 }),
          ],
          askedConversations: [],
        }),
      });

      const loaded = await new AgentSessionIndex(storage, INDEX_PATH).getEntries();

      expect(loaded.map((e) => [e.sessionId, e.lastReplyAtMs])).toEqual([
        ["answered", 1_500],
        ["opened", 2_000],
        ["created-only", 900],
        ["this-stack", 3_000],
      ]);
    });

    it(`copies last-active times into reply times only once, so a chat opened or started after the copy gets no reply time from it across reloads (${ISSUE_1135})`, async () => {
      const storage = makeStorage({
        [INDEX_PATH]: JSON.stringify({ version: 1, entries: [entry({ lastAccessedAtMs: 2_000 })] }),
      });
      const first = new AgentSessionIndex(storage, INDEX_PATH);
      await first.touch("opencode", "s1");
      await first.recordSession(entry({ sessionId: "new-chat", lastAccessedAtMs: 9_000 }));
      await first.flushOrThrow();

      const reloaded = new AgentSessionIndex(storage, INDEX_PATH);

      expect((await reloaded.getEntry("opencode", "s1"))?.lastReplyAtMs).toBe(2_000);
      expect((await reloaded.getEntry("opencode", "new-chat"))?.lastReplyAtMs).toBeUndefined();
    });

    it.each([
      ["missing", undefined],
      ["empty", { [INDEX_PATH]: JSON.stringify({ version: 1, entries: [] }) }],
    ])(
      `starts a %s index with the copy already done, so its first chat gets no reply time from its last-active time (${ISSUE_1135})`,
      async (_shape, initial) => {
        const storage = makeStorage(initial);
        const first = new AgentSessionIndex(storage, INDEX_PATH);
        await first.recordSession(entry());
        await first.flushOrThrow();

        const reloaded = new AgentSessionIndex(storage, INDEX_PATH);

        expect((await reloaded.getEntry("opencode", "s1"))?.lastReplyAtMs).toBeUndefined();
      }
    );

    it(`gives every chat of an index at its 500-chat limit a reply time and keeps all 500 (${ISSUE_1135})`, async () => {
      const chats = Array.from({ length: 500 }, (_, i) =>
        entry({ sessionId: `s${i}`, lastAccessedAtMs: 10_000 + i })
      );
      const storage = makeStorage({
        [INDEX_PATH]: JSON.stringify({ version: 1, entries: chats }),
      });
      const index = new AgentSessionIndex(storage, INDEX_PATH);

      const loaded = await index.getEntries();
      await index.flushOrThrow();

      expect(loaded.every((e) => e.lastReplyAtMs === e.lastAccessedAtMs)).toBe(true);
      expect(JSON.parse(storage.files.get(INDEX_PATH)!).entries).toHaveLength(500);
    });

    it(`saves the copy under the version 4.1.2 reads, and copies again into an index that 4.1.2 rewrote, only into chats that still have no reply time (${ISSUE_1135})`, async () => {
      const storage = makeStorage({
        [INDEX_PATH]: JSON.stringify({ version: 1, entries: [entry({ lastAccessedAtMs: 2_000 })] }),
      });
      const upgraded = new AgentSessionIndex(storage, INDEX_PATH);
      await upgraded.getEntries();
      await upgraded.flushOrThrow();
      const written = JSON.parse(storage.files.get(INDEX_PATH)!);
      expect(written.version).toBe(1);
      expect(written.entries[0].lastReplyAtMs).toBe(2_000);
      storage.files.set(
        INDEX_PATH,
        JSON.stringify({
          version: 1,
          entries: [
            { ...written.entries[0], lastAccessedAtMs: 9_000 },
            entry({ sessionId: "opened-on-4.1.2", lastAccessedAtMs: 5_000 }),
          ],
          askedConversations: [],
        })
      );

      const reloaded = new AgentSessionIndex(storage, INDEX_PATH);

      expect((await reloaded.getEntry("opencode", "s1"))?.lastReplyAtMs).toBe(2_000);
      expect((await reloaded.getEntry("opencode", "opened-on-4.1.2"))?.lastReplyAtMs).toBe(5_000);
    });

    it(`drops a malformed reply summary and keeps the chat (${ISSUE_1059})`, async () => {
      const storage = makeStorage({
        [INDEX_PATH]: JSON.stringify({
          version: 1,
          replyTimesCopied: true,
          entries: [
            { ...entry({ sessionId: "bad-kind" }), reply: { kind: "shouted", text: "hi" } },
            { ...entry({ sessionId: "bad-text" }), reply: { kind: "reply", text: 4 } },
            {
              ...entry({ sessionId: "bad-images" }),
              lastReplyAtMs: "soon",
              unread: "yes",
              reply: { kind: "reply", text: "Done.", images: ["a.png", 3] },
            },
          ],
        }),
      });
      const index = new AgentSessionIndex(storage, INDEX_PATH);

      expect((await index.getEntry("opencode", "bad-kind"))?.reply).toBeUndefined();
      expect((await index.getEntry("opencode", "bad-text"))?.reply).toBeUndefined();
      expect(await index.getEntry("opencode", "bad-images")).toMatchObject({
        reply: { kind: "reply", text: "Done.", images: ["a.png"] },
      });
      expect((await index.getEntry("opencode", "bad-images"))?.unread).toBeUndefined();
      expect((await index.getEntry("opencode", "bad-images"))?.lastReplyAtMs).toBeUndefined();
    });

    it(`keeps only the well-formed files of a saved file list (${ISSUE_1064})`, async () => {
      const storage = makeStorage({
        [INDEX_PATH]: JSON.stringify({
          version: 1,
          entries: [
            {
              ...entry({ sessionId: "mixed" }),
              unread: true,
              changedFiles: [
                { path: "Budget.md", status: "modified" },
                { path: "Gone.md", status: "deleted" },
                { path: 7, status: "created" },
                "Inbox.md",
              ],
            },
            { ...entry({ sessionId: "not-a-list" }), unread: true, changedFiles: "Budget.md" },
          ],
        }),
      });
      const index = new AgentSessionIndex(storage, INDEX_PATH);

      expect((await index.getEntry("opencode", "mixed"))?.changedFiles).toEqual([
        { path: "Budget.md", status: "modified" },
      ]);
      expect((await index.getEntry("opencode", "not-a-list"))?.changedFiles).toBeUndefined();
    });

    it("starts empty when the index file is corrupt", async () => {
      const corrupt = new AgentSessionIndex(
        makeStorage({ [INDEX_PATH]: "not json {" }),
        INDEX_PATH
      );
      expect(await corrupt.getEntries()).toEqual([]);
    });

    it("drops malformed entries on load instead of failing the whole index", async () => {
      const storage = makeStorage({
        [INDEX_PATH]: JSON.stringify({
          version: 1,
          entries: [
            entry(),
            { backendId: "", sessionId: "x", createdAtMs: 1, lastAccessedAtMs: 1 },
            { backendId: "codex", sessionId: "y" },
            "garbage",
          ],
        }),
      });
      const index = new AgentSessionIndex(storage, INDEX_PATH);
      expect(await index.getEntries()).toHaveLength(1);
    });

    it(`lists the chats of an index file that still holds deleted-chat markers, and drops the markers on the next write (${ISSUE_977})`, async () => {
      const storage = makeStorage({
        [INDEX_PATH]: JSON.stringify(
          {
            version: 1,
            entries: [
              {
                backendId: "opencode",
                sessionId: "ses_1f2e3d4c5b6aFFeeDdCcBbAa99",
                title: "Plan the garden beds",
                titleSource: "agent",
                createdAtMs: 1_763_500_000_000,
                lastAccessedAtMs: 1_763_500_600_000,
                model: { baseModelId: "opencode/deepseek-v4.1-flash-free", effort: null },
              },
              {
                backendId: "claude",
                sessionId: "0b8f6c1e-4d2a-4f7e-9c3b-2a1d5e6f7a8b",
                title: "Summarize the reading list",
                createdAtMs: 1_763_400_000_000,
                lastAccessedAtMs: 1_763_400_300_000,
                projectId: "reading",
                agent: "maya",
              },
            ],
            tombstones: {
              "opencode:ses_0a9b8c7d6e5fAAbbCcDdEeFf11": 1_763_500_100_000,
              "opencode:ses_1f2e3d4c5b6aFFeeDdCcBbAa99": 1_763_400_100_000,
            },
          },
          null,
          2
        ),
      });
      const index = new AgentSessionIndex(storage, INDEX_PATH);
      expect((await index.getEntries()).map((e) => [e.sessionId, e.title])).toEqual([
        ["ses_1f2e3d4c5b6aFFeeDdCcBbAa99", "Plan the garden beds"],
        ["0b8f6c1e-4d2a-4f7e-9c3b-2a1d5e6f7a8b", "Summarize the reading list"],
      ]);

      await index.touch("claude", "0b8f6c1e-4d2a-4f7e-9c3b-2a1d5e6f7a8b");
      await index.flushOrThrow();
      const written = JSON.parse(storage.files.get(INDEX_PATH)!);
      expect(written).not.toHaveProperty("tombstones");
      expect(written.entries).toHaveLength(2);
    });

    it(`lists the chats of an index file that holds a full section of asked conversations exactly as without it, and never one of the conversations (${ISSUE_980})`, async () => {
      const chats = [entry(), entry({ backendId: "claude", sessionId: "s2", teammate: "coco" })];
      const conversations = Array.from({ length: 100 }, (_, i) => ({
        backendId: "claude",
        sessionId: `maya-hidden-${i}`,
        agent: "maya",
        askedIn: { backendId: "claude", sessionId: "s2" },
        firstAtMs: 1_000 + i,
        lastAtMs: 2_000 + i,
        asks: 1,
        firstAsk: "Is $8k right for the launch?",
      }));
      const withSection = new AgentSessionIndex(
        makeStorage({
          [INDEX_PATH]: JSON.stringify({
            version: 1,
            entries: chats,
            askedConversations: conversations,
          }),
        }),
        INDEX_PATH
      );
      const without = new AgentSessionIndex(
        makeStorage({ [INDEX_PATH]: JSON.stringify({ version: 1, entries: chats }) }),
        INDEX_PATH
      );

      expect(await withSection.getEntries()).toEqual(await without.getEntries());
      expect((await withSection.getEntries()).map((e) => e.sessionId)).toEqual(["s1", "s2"]);
    });
  });
});
