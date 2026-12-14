import { renderCopilotSearchPreview } from "@/miyo/copilotSearchPreview";
import type { NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { renderMarkdown } from "@/utils/renderMarkdown";
import { type App, Component, TFile } from "obsidian";

jest.mock("@/utils/renderMarkdown", () => ({ renderMarkdown: jest.fn() }));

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

const PARAGRAPH_HEIGHT = 100;

function previewPane(scrollTop = 0): HTMLElement {
  const pane = document.createElement("div");
  Object.defineProperty(pane, "scrollTop", { value: scrollTop, writable: true });
  Object.defineProperty(pane, "clientHeight", { value: 150 });
  return pane;
}

function paragraphTop(this: Range): DOMRect {
  const paragraph = this.startContainer.parentElement as HTMLElement;
  const index = Array.from(paragraph.parentElement?.children ?? []).indexOf(paragraph);
  return { top: index * PARAGRAPH_HEIGHT } as DOMRect;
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
  const done = renderCopilotSearchPreview(app, pane, match, rendering.signal);
  return { done, abort: () => rendering.abort() };
}

describe("copilotSearchPreview", () => {
  const { getBoundingClientRect } = Range.prototype;
  beforeAll(() => {
    Range.prototype.getBoundingClientRect = paragraphTop;
  });
  afterAll(() => {
    Range.prototype.getBoundingClientRect = getBoundingClientRect;
  });
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(renderMarkdown).mockImplementation(renderAsParagraphs);
  });

  describe("renderCopilotSearchPreview()", () => {
    it("gives a note's age by the rule its Recently edited row uses, so 60 days reads 2 months ago beside the row's 2mo (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)", async () => {
      const pane = document.createElement("div");
      const old = result("Archive/Old plan.md");
      old.file.stat.mtime = Date.now() - 60 * 86_400_000;

      await preview(appReading(), pane, old).done;

      expect(pane.firstElementChild!.textContent).toBe(
        "Archive/Old plan.md · Modified 2 months ago"
      );
    });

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

    it("renders the note in Obsidian's reading-view container, so the theme's text font and reading-view styles apply", async () => {
      const pane = document.createElement("div");

      await preview(appReading(), pane, result("Projects/Warehouse expansion research.md")).done;

      const body = jest.mocked(renderMarkdown).mock.calls[0][2];
      expect(body.classList).toContain("markdown-preview-view");
      expect(body.classList).toContain("markdown-rendered");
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

    it("scrolls Miyo's matched passage a third of the way down the pane, though the snippet keeps Markdown syntax and starts and ends mid-word (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", async () => {
      const pane = previewPane();

      await preview(
        appReading(),
        pane,
        result(
          "Projects/Warehouse expansion research.md",
          "…otterdam option wins: Van der **Berg** Logistics offered cold-ch…"
        )
      ).done;

      expect(pane.scrollTop).toBe(2 * PARAGRAPH_HEIGHT - 50);
    });

    it("finds a passage whose wikilink and Markdown link targets the rendered note does not show (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", async () => {
      const pane = previewPane();

      await preview(
        appReading(async () => "Action items\nAsk ops for the delay report today."),
        pane,
        result(
          "Meetings/Kowalczyk.md",
          "Ask ops for the [[Gdansk delay report|delay report]] [today](https://example.com)."
        )
      ).done;

      expect(pane.scrollTop).toBe(PARAGRAPH_HEIGHT - 50);
    });

    it("shows the note from its top, even in a pane the previous preview left scrolled, when the passage is not in the rendered note", async () => {
      const pane = previewPane(400);

      await preview(
        appReading(),
        pane,
        result("Projects/Warehouse expansion research.md", "…a passage this note does not contain…")
      ).done;

      expect(pane.scrollTop).toBe(0);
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

    it("never scrolls a note whose preview was aborted while it rendered (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", async () => {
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
      const pane = previewPane();
      const older = preview(
        appReading(),
        pane,
        result("Projects/Warehouse expansion research.md", "Budget review follows.")
      );
      await rendering;

      older.abort();
      finishRender();
      await older.done;

      expect(pane.scrollTop).toBe(0);
      expect(pane.childElementCount).toBe(0);
    });

    it("removes the preview and its render when aborted after rendering", async () => {
      const unload = jest.spyOn(Component.prototype, "unload");
      const pane = document.createElement("div");
      const shown = preview(
        appReading(),
        pane,
        result("Projects/Warehouse expansion research.md", "Budget review follows.")
      );
      await shown.done;

      shown.abort();

      expect(unload).toHaveBeenCalledTimes(1);
      expect(pane.childElementCount).toBe(0);
    });
  });
});
