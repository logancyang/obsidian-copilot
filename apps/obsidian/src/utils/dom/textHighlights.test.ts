import { highlightLayer, rangeAt } from "@/utils/dom/textHighlights";

describe("textHighlights", () => {
  describe("rangeAt()", () => {
    it("starts in the matching element when the preceding text ends at that offset, https://github.com/logancyang/obsidian-copilot/issues/4867", () => {
      const row = document.createElement("div");
      const cell = document.createElement("span");
      cell.textContent = "quoted";
      row.append("CSV ", cell, " data");

      const range = rangeAt(row, 4, 15);

      expect(range?.startContainer).toBe(cell.firstChild);
      expect(range?.toString()).toBe("quoted data");
    });

    it("returns null when the message no longer reaches the saved end offset", () => {
      const row = document.createElement("div");
      row.textContent = "CSV";
      expect(rangeAt(row, 0, 4)).toBeNull();
    });
  });

  describe("highlightLayer()", () => {
    it("shares a named layer within a window and keeps the current match above other matches", () => {
      const view = {
        CSS: { highlights: new Map() },
        Highlight: class extends Set {},
      } as unknown as Window & typeof window;
      const current = highlightLayer(view, "current", 1);
      expect(highlightLayer(view, "current", 1)).toBe(current);
      expect(current.priority).toBeGreaterThan(highlightLayer(view, "others", 0).priority);
    });
  });
});
