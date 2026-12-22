import { mockTFile, mockTFolder } from "@/__tests__/mockObsidian";
import {
  isMovedAgentChatFile,
  listMarkdownFiles,
  patchFrontmatter,
} from "@/utils/vaultAdapterUtils";
import type { App, TFile } from "obsidian";

function makeNoteApp(note: TFile, frontmatter: Record<string, unknown>) {
  return {
    vault: { getAbstractFileByPath: jest.fn((path: string) => (path === note.path ? note : null)) },
    fileManager: {
      processFrontMatter: jest.fn(
        async (_file: TFile, update: (fm: Record<string, unknown>) => void) => update(frontmatter)
      ),
    },
  } as unknown as App;
}

describe("vaultAdapterUtils", () => {
  describe("listMarkdownFiles()", () => {
    it("lists the vault's markdown notes under an existing folder", () => {
      const folder = mockTFolder({ path: "copilot/copilot-conversations" });
      const chat = mockTFile({ path: "copilot/copilot-conversations/chat.md" });
      const other = mockTFile({ path: "notes/idea.md" });
      const app = {
        vault: {
          getAbstractFileByPath: (path: string) => (path === folder.path ? folder : null),
          getMarkdownFiles: () => [chat, other],
        },
      } as unknown as App;

      expect(listMarkdownFiles(app, folder.path)).toEqual([chat]);
    });

    it("leaves out notes in a sibling folder whose name starts with the folder's name (https://github.com/Brevilabs/obsidian-copilot-private/issues/940)", () => {
      const folder = mockTFolder({ path: "copilot/copilot-conversations" });
      const chat = mockTFile({ path: "copilot/copilot-conversations/agent__a.md" });
      const backup = mockTFile({ path: "copilot/copilot-conversations-backup/agent__a.md" });
      const app = {
        vault: {
          getAbstractFileByPath: (path: string) => (path === folder.path ? folder : null),
          getMarkdownFiles: () => [chat, backup],
        },
      } as unknown as App;

      expect(listMarkdownFiles(app, folder.path)).toEqual([chat]);
    });

    it("returns no notes for a folder the vault does not have", () => {
      const app = { vault: { getAbstractFileByPath: () => null } } as unknown as App;

      expect(listMarkdownFiles(app, "copilot/copilot-conversations")).toEqual([]);
    });
  });

  describe("isMovedAgentChatFile()", () => {
    function makeApp(
      file: TFile,
      cache: unknown,
      contents = ""
    ): App & { vault: { adapter: { read: jest.Mock } } } {
      return {
        metadataCache: { getFileCache: jest.fn(() => cache) },
        vault: { adapter: { read: jest.fn(async () => contents) } },
      } as unknown as App & { vault: { adapter: { read: jest.Mock } } };
    }

    it("reads uncached typed frontmatter (https://github.com/logancyang/obsidian-copilot/issues/5043)", async () => {
      const file = mockTFile({ path: "archive/chat.md" });
      const app = makeApp(
        file,
        null,
        ["---", "mode: agent", "backendId: claude", "---", "Conversation"].join("\n")
      );

      await expect(isMovedAgentChatFile(app, file, "copilot/conversations")).resolves.toBe(true);
      expect(app.vault.adapter.read).toHaveBeenCalledWith(file.path);
    });

    it("rejects an uncached non-string agent id (https://github.com/logancyang/obsidian-copilot/issues/5043)", async () => {
      const file = mockTFile({ path: "archive/chat.md" });
      const app = makeApp(
        file,
        null,
        ["---", "mode: agent", "backendId: 42", "---", "Conversation"].join("\n")
      );

      await expect(isMovedAgentChatFile(app, file, "copilot/conversations")).resolves.toBe(false);
    });

    it("does not read a cached note that has no frontmatter (https://github.com/logancyang/obsidian-copilot/issues/5043)", async () => {
      const file = mockTFile({ path: "archive/ordinary.md" });
      const app = makeApp(file, {});

      await expect(isMovedAgentChatFile(app, file, "copilot/conversations")).resolves.toBe(false);
      expect(app.vault.adapter.read).not.toHaveBeenCalled();
    });

    it("leaves a copied conversations folder out (https://github.com/Brevilabs/obsidian-copilot-private/issues/940)", async () => {
      const file = mockTFile({ path: "copilot/copilot-conversations-backup/chat.md" });
      const app = makeApp(file, { frontmatter: { mode: "agent", backendId: "claude" } });

      await expect(isMovedAgentChatFile(app, file, "copilot/copilot-conversations")).resolves.toBe(
        false
      );
      expect(app.vault.adapter.read).not.toHaveBeenCalled();
    });

    it("accepts a same-prefix note outside a sibling folder (https://github.com/logancyang/obsidian-copilot/issues/5043)", async () => {
      const file = mockTFile({ path: "copilot/copilot-conversations-archive.md" });
      const app = makeApp(file, { frontmatter: { mode: "agent", backendId: "claude" } });

      await expect(isMovedAgentChatFile(app, file, "copilot/copilot-conversations")).resolves.toBe(
        true
      );
      expect(app.vault.adapter.read).not.toHaveBeenCalled();
    });
  });

  describe("patchFrontmatter()", () => {
    it("https://github.com/logancyang/obsidian-copilot/issues/3195 sets and removes keys through Obsidian's frontmatter API", async () => {
      const note = mockTFile({ path: "chats/agent__a.md" });
      const frontmatter: Record<string, unknown> = { topic: "Plan", pinnedAt: 1_000 };

      await patchFrontmatter(makeNoteApp(note, frontmatter), note.path, {
        topic: "Renamed",
        pinnedAt: null,
      });

      expect(frontmatter).toEqual({ topic: "Renamed" });
    });

    it("leaves the vault untouched for a path that is not a note", async () => {
      const note = mockTFile({ path: "chats/agent__a.md" });
      const app = makeNoteApp(note, {});

      await patchFrontmatter(app, "chats/missing.md", { topic: "Renamed" });

      expect(app.fileManager.processFrontMatter).not.toHaveBeenCalled();
    });
  });
});
