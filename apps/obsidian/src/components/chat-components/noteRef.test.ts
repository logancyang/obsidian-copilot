import { toNoteRef } from "@/components/chat-components/noteRef";
import { TFile } from "obsidian";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1008";

const vaultFile = (path: string): TFile =>
  new (TFile as unknown as new (path: string) => TFile)(path);

describe("noteRef", () => {
  describe("toNoteRef()", () => {
    it("copies only a vault file's path and basename into a plain object", () => {
      const ref = toNoteRef(vaultFile("Projects/Plan.md"));

      expect(ref).toStrictEqual({ path: "Projects/Plan.md", basename: "Plan" });
      expect(Object.getPrototypeOf(ref)).toBe(Object.prototype);
    });

    it(`returns the same copy for a file whose path and basename are unchanged, so an unchanged vault index keeps its entries (${ISSUE})`, () => {
      const file = vaultFile("Projects/Plan.md");

      expect(toNoteRef(file)).toBe(toNoteRef(file));
    });

    it(`returns a new copy with the new path once the vault renames the file in place (${ISSUE})`, () => {
      const file = vaultFile("Projects/Plan.md");
      const before = toNoteRef(file);

      file.path = "Archive/Plan v2.md";
      file.basename = "Plan v2";
      const after = toNoteRef(file);

      expect(after).toStrictEqual({ path: "Archive/Plan v2.md", basename: "Plan v2" });
      expect(before).toStrictEqual({ path: "Projects/Plan.md", basename: "Plan" });
      expect(toNoteRef(file)).toBe(after);
    });
  });
});
