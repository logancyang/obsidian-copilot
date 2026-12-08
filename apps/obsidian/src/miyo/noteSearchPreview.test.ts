import { renderNoteSearchPreview } from "@/miyo/noteSearchPreview";
import type { NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { renderMarkdown } from "@/utils/renderMarkdown";
import { type App, Component, TFile } from "obsidian";

jest.mock("@/utils/renderMarkdown", () => ({ renderMarkdown: jest.fn() }));

class FakeHighlight extends Set<Range> {
  constructor(...ranges: Range[]) {
    super(ranges);
  }
}

const NOTE = [
  "# Warehouse expansion research",
  "Notes collected while comparing sites.",
  "The Rotterdam option wins: Van der **Berg** Logistics offered cold-chain racking.",
  "Budget review follows.",
].join("\n");

function renderAsParagraphs(_app: App, markdown: string, el: HTMLElement): Promise<void> {
  for (const line of markdown.split("\n").filter(Boolean)) {
    el.createEl("p", { text: line.replace(/[#*]/g, "").trim() });
  }
  return Promise.resolve();
}

function vaultFile(path: string): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  const file = new TFileConstructor(path);
  file.stat = { ctime: 0, mtime: Date.now() - 3 * 86_400_000, size: 0 };
  return file;
}

function result(path: string, snippet: string | null = null): NoteMatch {
  return { file: vaultFile(path), miyoScore: null, snippet };
}

function appReading(cachedRead: (file: TFile) => Promise<string> = async () => NOTE): App {
  return { vault: { cachedRead: jest.fn(cachedRead) } } as unknown as App;
}

function highlighted(): string[] {
  return Array.from(CSS.highlights.get("copilot-search-match") ?? [], (range) =>
    (range as Range).toString()
  );
}

function deferredText() {
  let resolve!: (text: string) => void;
  const promise = new Promise<string>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function preview(app: App, pane: HTMLElement, match: NoteMatch) {
  const rendering = new AbortController();
  const done = renderNoteSearchPreview(app, pane, match, rendering.signal);
  return { done, abort: () => rendering.abort() };
}

describe("noteSearchPreview", () => {
  const { getBoundingClientRect } = Range.prototype;
  beforeAll(() => {
    Range.prototype.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    Object.defineProperty(window, "Highlight", { value: FakeHighlight, configurable: true });
    Object.defineProperty(window, "CSS", {
      value: { highlights: new Map<string, Highlight>() },
      configurable: true,
    });
  });
  afterAll(() => {
    Range.prototype.getBoundingClientRect = getBoundingClientRect;
  });
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(renderMarkdown).mockImplementation(renderAsParagraphs);
    CSS.highlights.clear();
  });

  describe("renderNoteSearchPreview()", () => {
    it("renders a Markdown note the way Obsidian renders it, from the note's own path with its Dataview queries, under a loaded component, below the note's path and age", async () => {
      const load = jest.spyOn(Component.prototype, "load");
      const pane = document.createElement("div");

      await preview(appReading(), pane, result("Projects/Warehouse expansion research.md")).done;

      expect(renderMarkdown).toHaveBeenCalledWith(
        expect.anything(),
        NOTE,
        expect.any(HTMLElement),
        "Projects/Warehouse expansion research.md",
        expect.any(Component),
        true
      );
      expect(load).toHaveBeenCalled();
      expect([...pane.children].map((child) => child.textContent)).toEqual([
        "Projects/Warehouse expansion research.md · Modified 3 days ago",
        "Warehouse expansion researchNotes collected while comparing sites.The Rotterdam option wins: Van der Berg Logistics offered cold-chain racking.Budget review follows.",
      ]);
    });

    it("shows a PDF, canvas or image through Obsidian's own embed of the file, without reading it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", async () => {
      const app = appReading();

      await preview(
        app,
        document.createElement("div"),
        result("Docs/Q3 freight invoices.pdf", "…Contract reference BF-2024-117…")
      ).done;

      expect(renderMarkdown).toHaveBeenCalledWith(
        app,
        "![[Docs/Q3 freight invoices.pdf]]",
        expect.any(HTMLElement),
        "Docs/Q3 freight invoices.pdf",
        expect.any(Component),
        true
      );
      expect(app.vault.cachedRead).not.toHaveBeenCalled();
    });

    it("highlights Miyo's matched passage in the rendered note, though the snippet keeps Markdown syntax and starts and ends mid-word (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", async () => {
      await preview(
        appReading(),
        document.createElement("div"),
        result(
          "Projects/Warehouse expansion research.md",
          "…otterdam option wins: Van der **Berg** Logistics offered cold-ch…"
        )
      ).done;

      expect(highlighted()).toEqual([
        "otterdam option wins: Van der Berg Logistics offered cold-ch",
      ]);
    });

    it("finds a passage whose wikilink and Markdown link targets the rendered note does not show (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", async () => {
      await preview(
        appReading(async () => "Ask ops for the delay report today."),
        document.createElement("div"),
        result(
          "Meetings/Kowalczyk.md",
          "Ask ops for the [[Gdansk delay report|delay report]] [today](https://example.com)."
        )
      ).done;

      expect(highlighted()).toEqual(["Ask ops for the delay report today"]);
    });

    it("highlights nothing when the passage is not in the rendered note", async () => {
      await preview(
        appReading(),
        document.createElement("div"),
        result("Projects/Warehouse expansion research.md", "…a passage this note does not contain…")
      ).done;

      expect(highlighted()).toEqual([]);
    });

    it("never renders a note whose preview was aborted before the note was read, and unloads its component at once (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", async () => {
      const unload = jest.spyOn(Component.prototype, "unload");
      const note = deferredText();
      const pane = document.createElement("div");

      const older = preview(
        appReading(() => note.promise),
        pane,
        result("Older.md")
      );
      older.abort();
      expect(unload).toHaveBeenCalledTimes(1);
      note.resolve("Older note body");
      await older.done;

      expect(renderMarkdown).not.toHaveBeenCalled();
      expect(pane.childElementCount).toBe(0);
    });

    it("highlights nothing for a note whose preview was aborted while it rendered (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", async () => {
      let finishRender!: () => void;
      let renderStarted!: () => void;
      const rendering = new Promise<void>((started) => {
        renderStarted = started;
      });
      jest.mocked(renderMarkdown).mockImplementation((app, markdown, el) => {
        renderStarted();
        return new Promise((resolve) => {
          finishRender = () => void renderAsParagraphs(app, markdown, el).then(resolve);
        });
      });
      const pane = document.createElement("div");
      const older = preview(
        appReading(),
        pane,
        result("Projects/Warehouse expansion research.md", "Budget review follows.")
      );
      await rendering;

      older.abort();
      finishRender();
      await older.done;

      expect(highlighted()).toEqual([]);
      expect(pane.childElementCount).toBe(0);
    });

    it("removes the preview, its highlight and its render when aborted after rendering", async () => {
      const unload = jest.spyOn(Component.prototype, "unload");
      const pane = document.createElement("div");
      const shown = preview(
        appReading(),
        pane,
        result("Projects/Warehouse expansion research.md", "Budget review follows.")
      );
      await shown.done;
      expect(highlighted()).toEqual(["Budget review follows"]);

      shown.abort();

      expect(unload).toHaveBeenCalledTimes(1);
      expect(highlighted()).toEqual([]);
      expect(pane.childElementCount).toBe(0);
    });
  });
});
