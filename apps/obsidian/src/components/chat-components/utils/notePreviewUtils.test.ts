import { NotePreviewCache } from "@/components/chat-components/utils/notePreviewUtils";
import { TFile, type App } from "obsidian";

const file = (path: string) => new (TFile as unknown as new (path: string) => TFile)(path);

describe("notePreviewUtils", () => {
  describe("NotePreviewCache", () => {
    describe("getOrLoadContent()", () => {
      const cachedRead = jest.fn();
      const cache = () => new NotePreviewCache({ vault: { cachedRead } } as unknown as App);

      beforeEach(() => cachedRead.mockReset());

      it("returns a note's text without its properties", async () => {
        cachedRead.mockResolvedValue("---\ntags: x\n---\nShip on Tuesday");
        await expect(cache().getOrLoadContent(file("Plan.md"))).resolves.toBe("Ship on Tuesday");
      });

      it("reads a note once, however often it is asked for", async () => {
        cachedRead.mockResolvedValue("Ship on Tuesday");
        const previews = cache();
        await previews.getOrLoadContent(file("Plan.md"));
        await previews.getOrLoadContent(file("Plan.md"));
        expect(cachedRead).toHaveBeenCalledTimes(1);
      });

      it.each(["report.pdf", "board.canvas", "interview.mp4"])(
        "gives no preview for %s and never reads it as text (https://github.com/logancyang/obsidian-copilot/issues/4902)",
        async (path) => {
          await expect(cache().getOrLoadContent(file(path))).resolves.toBe("");
          expect(cachedRead).not.toHaveBeenCalled();
        }
      );
    });
  });
});
