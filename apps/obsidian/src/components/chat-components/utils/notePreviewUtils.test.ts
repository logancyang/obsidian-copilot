import { loadNotePreview } from "@/components/chat-components/utils/notePreviewUtils";
import { TFile, type App } from "obsidian";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1008";

jest.mock("@/logger", () => ({ logWarn: jest.fn() }));

function vaultWith(contents: Record<string, string | Error>): App {
  return {
    vault: {
      getAbstractFileByPath: (path: string) =>
        path in contents ? new (TFile as unknown as new (path: string) => TFile)(path) : null,
      cachedRead: async (file: TFile) => {
        const content = contents[file.path];
        if (content instanceof Error) throw content;
        return content;
      },
    },
  } as unknown as App;
}

describe("notePreviewUtils", () => {
  describe("loadNotePreview()", () => {
    it(`reads the note at the reference's path without its frontmatter (${ISSUE})`, async () => {
      const app = vaultWith({ "Plan.md": "---\ntags: [a]\n---\nShip on Tuesday.\n" });

      await expect(loadNotePreview(app, { path: "Plan.md", basename: "Plan" })).resolves.toBe(
        "Ship on Tuesday."
      );
    });

    it(`cuts the preview at the given length and marks the cut (${ISSUE})`, async () => {
      const app = vaultWith({ "Plan.md": "abcdefghij" });

      await expect(loadNotePreview(app, { path: "Plan.md", basename: "Plan" }, 4)).resolves.toBe(
        "abcd..."
      );
    });

    it.each(["Paper.pdf", "Board.canvas"])(
      `shows no preview for %s, which has no readable text (${ISSUE})`,
      async (path) => {
        const app = vaultWith({ [path]: "binary" });

        await expect(loadNotePreview(app, { path, basename: "x" })).resolves.toBe("");
      }
    );

    it.each<{ scenario: string; contents: Record<string, string | Error> }>([
      { scenario: "no longer in the vault", contents: {} },
      { scenario: "unreadable", contents: { "Plan.md": new Error("EACCES") } },
    ])(`says the preview failed for a note that is $scenario (${ISSUE})`, async ({ contents }) => {
      await expect(
        loadNotePreview(vaultWith(contents), { path: "Plan.md", basename: "Plan" })
      ).resolves.toBe("Failed to load content");
    });
  });
});
