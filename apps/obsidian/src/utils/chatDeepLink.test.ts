/* eslint-disable obsidianmd/no-tfile-tfolder-cast -- test fixtures; not real TFiles */
import {
  buildChatDeepLink,
  buildChatMarkdownLink,
  findChatFileByDeepLinkId,
  getSavedChatDeepLinkId,
} from "@/utils/chatDeepLink";
import { listMarkdownFiles, readFrontmatterViaAdapter } from "@/utils/vaultAdapterUtils";
import type { App, TFile } from "obsidian";

jest.mock("@/settings/copilotFolder", () => ({
  getEffectiveConversationsFolder: () => "Copilot/conversations",
}));
jest.mock("@/utils/vaultAdapterUtils", () => ({
  ...jest.requireActual<typeof import("@/utils/vaultAdapterUtils")>("@/utils/vaultAdapterUtils"),
  listMarkdownFiles: jest.fn(),
  readFrontmatterViaAdapter: jest.fn(),
}));

const mockList = jest.mocked(listMarkdownFiles);
const mockReadFrontmatter = jest.mocked(readFrontmatterViaAdapter);
const chat = (path: string) => ({ path }) as TFile;
const app = {
  metadataCache: { getCache: jest.fn(), getFileCache: jest.fn() },
  vault: { getMarkdownFiles: jest.fn((): TFile[] => []) },
} as unknown as App;
const mockGetCache = jest.mocked(app.metadataCache.getCache);
const mockGetFileCache = jest.mocked(app.metadataCache.getFileCache);
const mockGetMarkdownFiles = jest.mocked(app.vault.getMarkdownFiles);

describe("chatDeepLink", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCache.mockReturnValue(null);
    mockGetFileCache.mockReturnValue(null);
    mockGetMarkdownFiles.mockReturnValue([]);
    mockList.mockReturnValue([]);
    mockReadFrontmatter.mockResolvedValue(null);
  });

  describe("buildChatDeepLink()", () => {
    it("encodes the vault and chat id without exposing a file path", () => {
      expect(buildChatDeepLink("My Vault", "epoch:1735732800000")).toBe(
        "obsidian://copilot-chat?vault=My%20Vault&id=epoch%3A1735732800000"
      );
    });

    it("keeps a literal plus sign in the vault name distinct from a space", () => {
      expect(buildChatDeepLink("C++ notes", "epoch:1")).toBe(
        "obsidian://copilot-chat?vault=C%2B%2B%20notes&id=epoch%3A1"
      );
    });
  });

  describe("buildChatMarkdownLink()", () => {
    it("uses the chat title as the link text", () => {
      expect(buildChatMarkdownLink("Trip planning", "obsidian://copilot-chat?id=1")).toBe(
        "[Trip planning](obsidian://copilot-chat?id=1)"
      );
    });

    it("escapes brackets and backslashes so the title cannot end the link text early", () => {
      expect(buildChatMarkdownLink("Fix [bug] a\\b", "obsidian://x")).toBe(
        "[Fix \\[bug\\] a\\\\b](obsidian://x)"
      );
    });
  });

  describe("getSavedChatDeepLinkId()", () => {
    it("uses the cached frontmatter epoch so a renamed note keeps its link", async () => {
      mockGetCache.mockReturnValue({ frontmatter: { epoch: 1735732800000 } } as never);
      expect(await getSavedChatDeepLinkId(app, "Copilot/conversations/renamed.md")).toBe(
        "epoch:1735732800000"
      );
    });

    it("reads the epoch from disk when a just-saved note has no metadata cache entry yet (https://github.com/Brevilabs/obsidian-copilot-private/issues/712)", async () => {
      mockReadFrontmatter.mockResolvedValue({ epoch: "1735732800000" });
      expect(await getSavedChatDeepLinkId(app, "Copilot/conversations/chat.md")).toBe(
        "epoch:1735732800000"
      );
    });

    it("returns null when the note has no epoch", async () => {
      expect(await getSavedChatDeepLinkId(app, "Copilot/conversations/chat.md")).toBeNull();
    });

    it("returns null for a fractional epoch the link grammar cannot express (https://github.com/logancyang/obsidian-copilot/issues/3271)", async () => {
      mockGetCache.mockReturnValue({ frontmatter: { epoch: 1.5 } } as never);
      expect(await getSavedChatDeepLinkId(app, "Copilot/conversations/chat.md")).toBeNull();
    });
  });

  describe("findChatFileByDeepLinkId()", () => {
    it("resolves the conversation whose epoch matches after a file rename", async () => {
      const other = chat("Copilot/conversations/other.md");
      const renamed = chat("Copilot/conversations/renamed.md");
      mockList.mockReturnValue([other, renamed]);
      mockReadFrontmatter.mockImplementation(async (_app, path) => ({
        epoch: path === renamed.path ? "1735732800000" : "1600000000000",
      }));
      expect(await findChatFileByDeepLinkId(app, "epoch:1735732800000")).toBe(renamed);
      expect(mockList).toHaveBeenCalledWith(app, "Copilot/conversations");
    });

    it("returns null when no conversation owns the epoch", async () => {
      mockList.mockReturnValue([chat("Copilot/conversations/chat.md")]);
      mockReadFrontmatter.mockResolvedValue({ epoch: "1600000000000" });
      expect(await findChatFileByDeepLinkId(app, "epoch:1735732800000")).toBeNull();
    });

    it("finds a chat note moved outside the conversations folder by its saved epoch (https://github.com/logancyang/obsidian-copilot/issues/5043)", async () => {
      const moved = chat("Archive/Saved chat.md");
      const frontmatter = {
        mode: "agent",
        backendId: "claude",
        epoch: 1735732800000,
      };
      mockGetMarkdownFiles.mockReturnValue([moved]);
      mockGetCache.mockImplementation((path) =>
        path === moved.path ? ({ frontmatter } as never) : null
      );
      mockGetFileCache.mockReturnValue({ frontmatter } as never);

      expect(await findChatFileByDeepLinkId(app, "epoch:1735732800000")).toBe(moved);
      expect(mockReadFrontmatter).not.toHaveBeenCalled();
    });

    it("returns null when an in-folder chat and a moved chat share the epoch (https://github.com/logancyang/obsidian-copilot/issues/3271)", async () => {
      const inFolder = chat("Copilot/conversations/chat.md");
      const moved = chat("Archive/Saved chat.md");
      const frontmatter = {
        mode: "agent",
        backendId: "claude",
        epoch: 1735732800000,
      };
      mockList.mockReturnValue([inFolder]);
      mockGetMarkdownFiles.mockReturnValue([moved]);
      mockGetCache.mockReturnValue({ frontmatter } as never);
      mockGetFileCache.mockReturnValue({ frontmatter } as never);

      expect(await findChatFileByDeepLinkId(app, "epoch:1735732800000")).toBeNull();
    });

    it("ignores a matching note in a sibling folder that shares the folder's name prefix (https://github.com/logancyang/obsidian-copilot/issues/3271)", async () => {
      mockList.mockReturnValue([chat("Copilot/conversations-backup/chat.md")]);
      mockReadFrontmatter.mockResolvedValue({ epoch: "1735732800000" });
      expect(await findChatFileByDeepLinkId(app, "epoch:1735732800000")).toBeNull();
    });

    it("returns null when two conversations share the epoch, such as a sync conflict copy (https://github.com/logancyang/obsidian-copilot/issues/3271)", async () => {
      mockList.mockReturnValue([
        chat("Copilot/conversations/chat.md"),
        chat("Copilot/conversations/chat (conflicted copy).md"),
      ]);
      mockReadFrontmatter.mockResolvedValue({ epoch: "1735732800000" });
      expect(await findChatFileByDeepLinkId(app, "epoch:1735732800000")).toBeNull();
    });

    it("never resolves an id that is not an epoch, such as a file path", async () => {
      mockList.mockReturnValue([chat("Copilot/conversations/chat.md")]);
      expect(await findChatFileByDeepLinkId(app, "Copilot/conversations/chat.md")).toBeNull();
      expect(mockList).not.toHaveBeenCalled();
    });
  });
});
