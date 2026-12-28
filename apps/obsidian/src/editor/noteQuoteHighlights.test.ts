jest.mock("obsidian", () => {
  const { StateField } =
    jest.requireActual<typeof import("@codemirror/state")>("@codemirror/state");
  return {
    ...jest.requireActual<Record<string, unknown>>("obsidian"),
    editorInfoField: StateField.define<unknown>({ create: () => null, update: (value) => value }),
    MarkdownRenderer: { renderMarkdown: jest.fn() },
    MarkdownView: class MarkdownView {},
  };
});

import { watchNoteQuoteHighlights, type NoteQuoteSource } from "@/editor/noteQuoteHighlights";
import { installDOMRect } from "@/selection/testing/domRect";
import type { NoteSelectedTextContext, QuoteContext } from "@/types/message";
import { EditorSelection, EditorState, StateEffect, type Extension } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import { MarkdownRenderer, MarkdownView, type Plugin } from "obsidian";

const ISSUE_1101 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1101";
const ISSUE_1149 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1149";
const ISSUE_1150 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1150";

const LAUNCH = [
  "# Launch",
  "",
  "We ship the beta on Friday afternoon.",
  "",
  "Theo owns the announcement post.",
].join("\n");

function noteQuote(id: string, content: string, startLine: number, notePath = "Plans/Launch.md") {
  return {
    id,
    sourceType: "note" as const,
    quoted: true as const,
    content,
    noteTitle: "Launch",
    notePath,
    startLine,
    endLine: startLine,
  };
}

const friday = noteQuote("friday", "ship the beta on Friday", 3);
const theo = noteQuote("theo", "Theo owns the announcement post.", 5);

function openNote(path: string, text: string) {
  const cm = new EditorView({
    parent: document.body.appendChild(document.createElement("div")),
    state: EditorState.create({ doc: text }),
  });
  const view = Object.assign(new MarkdownView({} as never), {
    file: { path },
    editor: { cm },
  });
  return { cm, leaf: { view } };
}

function setUp(
  initialQuotes: readonly QuoteContext[],
  leaves: Array<{ view: unknown }>,
  pdfLeaves: Array<{ view: unknown }> = []
) {
  let quotes = initialQuotes;
  const listeners = new Set<() => void>();
  const workspaceHandlers = new Map<string, () => void>();
  const extensions: Extension[] = [];
  const cleanups: Array<() => void> = [];
  const source: NoteQuoteSource = {
    quotes: () => quotes,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    open: jest.fn(),
  };
  const plugin = {
    app: {
      workspace: {
        getLeavesOfType: (type: string) =>
          type === "markdown" ? leaves : type === "pdf" ? pdfLeaves : [],
        on: (name: string, handler: () => void) => {
          workspaceHandlers.set(name, handler);
          return { name };
        },
      },
    },
    register: (cleanup: () => void) => cleanups.push(cleanup),
    registerEvent: jest.fn(),
    registerEditorExtension: (extension: Extension) => extensions.push(extension),
  } as unknown as Plugin;

  const openAtPassage = watchNoteQuoteHighlights(plugin, source);

  return {
    source,
    openAtPassage,
    extensions,
    setQuotes: (next: readonly QuoteContext[]) => {
      quotes = next;
      listeners.forEach((listener) => listener());
    },
    trigger: (event: string) => workspaceHandlers.get(event)!(),
    unload: () => cleanups.forEach((cleanup) => cleanup()),
  };
}

function showInPane(cm: EditorView, passageTop: number): void {
  Object.assign(cm.dom, { isShown: () => cm.dom.isConnected });
  jest
    .spyOn(cm.scrollDOM, "getBoundingClientRect")
    .mockReturnValue({ left: 0, right: 600, top: 100, bottom: 500 } as DOMRect);
  jest.spyOn(cm, "coordsAtPos").mockImplementation((pos) => ({
    left: pos,
    right: pos,
    top: passageTop,
    bottom: passageTop + 16,
  }));
}

function highlighted(cm: EditorView): string[] {
  return Array.from(cm.contentDOM.querySelectorAll(".copilot-note-quote")).map(
    (el) => el.textContent ?? ""
  );
}

function install(cm: EditorView, extensions: Extension[]): void {
  cm.dispatch({ effects: extensions.map((extension) => StateEffect.appendConfig.of(extension)) });
}

function clickOn(cm: EditorView, text: string, extensions: Extension[]): void {
  install(cm, extensions);
  const at = cm.state.doc.toString().indexOf(text);
  jest.spyOn(cm, "posAtCoords").mockReturnValue(at + 1);
  const target = Array.from(cm.contentDOM.querySelectorAll<HTMLElement>("*")).find(
    (el) => el.childElementCount === 0 && el.textContent?.includes(text)
  )!;
  target.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 10, clientY: 10 }));
}

const ROSTER = [
  "# Roster",
  "",
  "| Name | Role |",
  "| --- | --- |",
  "| Ada | Drafts the launch plan |",
  "| Theo | Reviews the launch plan |",
  "",
  "Plans live in the shared folder.",
].join("\n");
const ROSTER_CELLS = [
  ["Name", "Role"],
  ["Ada", "Drafts the launch plan"],
  ["Theo", "Reviews the launch plan"],
];
const reviewedPlan = noteQuote("reviewed", "launch plan", 6, "Team/Roster.md");

const BRIEF = [
  "# Brief",
  "",
  "| Name | Role |",
  "| --- | --- |",
  "| Ada | Drafts the launch plan |",
  "| Theo | Reviews the **launch** plan and [[Checklist|its checklist]] |",
  "",
  "Plans live in the shared folder.",
].join("\n");
type Cell = string | ReadonlyArray<string | readonly [tag: string, text: string]>;

const BRIEF_CELLS: Cell[][] = [
  ["Name", "Role"],
  ["Ada", "Drafts the launch plan"],
  ["Theo", ["Reviews the ", ["strong", "launch"], " plan and ", ["a", "its checklist"]]],
];
const boldPlan = noteQuote("bold", "**launch** plan", 6, "Team/Brief.md");

class RenderedTable extends WidgetType {
  constructor(private readonly cells: readonly (readonly Cell[])[]) {
    super();
  }

  toDOM(): HTMLElement {
    const table = document.createElement("table");
    for (const row of this.cells) {
      const tr = table.insertRow();
      for (const cell of row) {
        const wrapper = tr.insertCell().appendChild(document.createElement("div"));
        wrapper.className = "table-cell-wrapper";
        for (const part of typeof cell === "string" ? [cell] : cell) {
          if (typeof part === "string") wrapper.append(part);
          else wrapper.appendChild(document.createElement(part[0])).textContent = part[1];
        }
      }
    }
    return table;
  }
}

function openRoster(path = "Team/Roster.md", text = ROSTER, cells: Cell[][] = ROSTER_CELLS) {
  const note = openNote(path, text);
  const from = text.indexOf("|");
  const to = text.indexOf("\n\nPlans");
  const widget = new RenderedTable(cells);
  const table = Decoration.replace({ widget, block: true }).range(from, to);
  note.cm.dispatch({
    effects: StateEffect.appendConfig.of(EditorView.decorations.of(Decoration.set([table]))),
  });
  return note;
}

function cellOf(cm: EditorView, text: string): HTMLElement {
  return Array.from(cm.contentDOM.querySelectorAll<HTMLElement>(".table-cell-wrapper")).find(
    (cell) => cell.textContent === text
  )!;
}

const PLAN_PDF = "Papers/Plan.pdf";
const PLAN_PAGE_1 = ["The launch plan covers budget", "and hiring."];
const PLAN_PAGE_2 = [
  "Budget: the plan covers budget",
  "and hiring. It also covers budget",
  "and hiring.",
];

function pdfQuote(id: string, content: string, pdfPassage?: NoteSelectedTextContext["pdfPassage"]) {
  return { ...noteQuote(id, content, 0, PLAN_PDF), ...(pdfPassage && { pdfPassage }) };
}

const secondBudget = pdfQuote("budget", "covers budget\nand hiring", { page: 2, copiesBefore: 1 });
const pagelessBudget = pdfQuote("pageless", "covers budget\nand hiring");

function buildTextLayer(page: Element, lines: readonly string[]): void {
  const layer = page.appendChild(document.createElement("div"));
  layer.className = "textLayer";
  for (const line of lines) layer.appendChild(document.createElement("span")).textContent = line;
}

function openPdf(pages: ReadonlyArray<readonly string[] | null>, path = PLAN_PDF) {
  const containerEl = document.body.appendChild(document.createElement("div"));
  const contentEl = containerEl.appendChild(document.createElement("div"));
  const scroller = contentEl.appendChild(document.createElement("div"));
  scroller.className = "pdf-viewer-container";
  const viewer = scroller.appendChild(document.createElement("div"));
  viewer.className = "pdfViewer";
  const pageEls = pages.map((lines, index) => {
    const page = viewer.appendChild(document.createElement("div"));
    page.className = "page";
    page.dataset.pageNumber = String(index + 1);
    if (lines) buildTextLayer(page, lines);
    return page;
  });
  Object.assign(containerEl, { isShown: () => true });
  const view = { file: { path }, containerEl, contentEl };
  return { view, leaf: { view }, scroller, pageEls };
}

class TestHighlight extends Set<Range> {
  static onAdd: (() => void) | null = null;

  add(range: Range): this {
    super.add(range);
    TestHighlight.onAdd?.();
    return this;
  }
}

function nextHighlight(): Promise<void> {
  return new Promise((resolve) => {
    TestHighlight.onAdd = () => {
      TestHighlight.onAdd = null;
      resolve();
    };
  });
}

function clickAt(target: Element, clientX: number, clientY: number): void {
  target.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX, clientY }));
}

function installHighlightRegistry(): void {
  Object.assign(window, { Highlight: TestHighlight, CSS: { highlights: new Map() } });
  Element.prototype.checkVisibility = function (this: Element) {
    return !this.closest("[hidden]");
  };
}

function marked(): Array<[string, Element | null]> {
  const ranges = (window.CSS.highlights.get("copilot-note-quote") ?? []) as Iterable<Range>;
  return Array.from(ranges, (range) => [range.toString(), range.startContainer.parentElement]);
}

function renderLikeObsidian(markdown: string, el: HTMLElement): Promise<void> {
  el.textContent = markdown
    .replace(/\*\*/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1");
  return Promise.resolve();
}

function nextMutation(target: Node): Promise<void> {
  return new Promise((resolve) =>
    new MutationObserver(() => resolve()).observe(target, { childList: true, subtree: true })
  );
}

describe("noteQuoteHighlights", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  describe("watchNoteQuoteHighlights()", () => {
    beforeAll(() => {
      installDOMRect();
      installHighlightRegistry();
    });
    beforeEach(() => {
      window.CSS.highlights.clear();
      jest.mocked(MarkdownRenderer.renderMarkdown).mockImplementation(renderLikeObsidian);
    });

    it("highlights each of the chat's quotes from an open note at its passage once the chat's quotes change", () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const elsewhere = noteQuote("budget", "Hire two contractors", 5, "Plans/Budget.md");
      const { setQuotes } = setUp([], [note.leaf]);

      setQuotes([friday, theo, elsewhere]);

      expect(highlighted(note.cm)).toEqual([friday.content, theo.content]);
    });

    it("keeps both highlights on their passages when text is typed above them", () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes } = setUp([], [note.leaf]);
      setQuotes([friday, theo]);

      note.cm.dispatch({ changes: { from: 0, insert: "New first line\n\n" } });
      note.cm.dispatch({ changes: { from: 0, insert: "Draft: " } });

      expect(highlighted(note.cm)).toEqual([friday.content, theo.content]);
    });

    it("removes a quote's highlight when it leaves the chat, and every highlight when the message is sent", () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes } = setUp([], [note.leaf]);
      setQuotes([friday, theo]);

      setQuotes([theo]);
      expect(highlighted(note.cm)).toEqual([theo.content]);

      setQuotes([]);
      expect(highlighted(note.cm)).toEqual([]);
    });

    it(`${ISSUE_1101} drops the highlight of a passage whose text is deleted or typed over and leaves the quote in the chat`, () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes, source, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);
      setQuotes([friday, theo]);

      const at = LAUNCH.indexOf(friday.content);
      note.cm.dispatch({ changes: { from: at, to: at + friday.content.length } });
      expect(highlighted(note.cm)).toEqual([theo.content]);

      const theoAt = note.cm.state.doc.toString().indexOf(theo.content);
      note.cm.dispatch({
        changes: { from: theoAt, to: theoAt + theo.content.length, insert: "Maya writes it." },
      });
      expect(highlighted(note.cm)).toEqual([]);
      expect(source.quotes()).toEqual([friday, theo]);
    });

    it(`${ISSUE_1101} keeps the highlight in a second pane when an edit there arrives as a replacement of the passage's whole line`, () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);
      setQuotes([friday, theo]);

      const line = note.cm.state.doc.line(3);
      note.cm.dispatch({ changes: { from: line.from, to: line.to, insert: `\n${line.text}` } });

      expect(highlighted(note.cm)).toEqual([friday.content, theo.content]);
    });

    it(`${ISSUE_1101} highlights a deleted passage again as soon as undo restores its text`, () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);
      setQuotes([friday, theo]);
      const at = LAUNCH.indexOf(friday.content);
      const deletion = note.cm.state.update({
        changes: { from: at, to: at + friday.content.length },
      });
      note.cm.dispatch(deletion);

      note.cm.dispatch({
        changes: deletion.changes.invert(deletion.startState.doc),
        userEvent: "undo",
      });

      expect(highlighted(note.cm)).toEqual([friday.content, theo.content]);
    });

    it("highlights the quotes of a note opened after they were added", () => {
      const leaf: { view: unknown } = { view: null };
      const { trigger } = setUp([friday], [leaf]);
      const note = openNote("Plans/Launch.md", LAUNCH);
      leaf.view = note.leaf.view;

      trigger("file-open");

      expect(highlighted(note.cm)).toEqual([friday.content]);
    });

    it(`${ISSUE_1101} highlights the occurrence nearest the quote's line when its text appears more than once`, () => {
      const text = ["Ship it.", "", "Ship it.", "", "Ship it."].join("\n");
      const note = openNote("Plans/Launch.md", text);
      const { setQuotes } = setUp([], [note.leaf]);

      setQuotes([noteQuote("middle", "Ship it.", 3)]);

      const line = note.cm.contentDOM.querySelector(".copilot-note-quote")!.closest(".cm-line");
      expect(Array.from(note.cm.contentDOM.querySelectorAll(".cm-line")).indexOf(line!)).toBe(2);
    });

    it(`${ISSUE_1101} highlights the copy on the quote's line over a copy ending the line before, however long the quote's line is`, () => {
      const text = ["Ship it.", "A long paragraph about the launch plan ends with Ship it."].join(
        "\n"
      );
      const note = openNote("Plans/Launch.md", text);
      const { setQuotes } = setUp([], [note.leaf]);

      setQuotes([noteQuote("second", "Ship it.", 2)]);

      const line = note.cm.contentDOM.querySelector(".copilot-note-quote")!.closest(".cm-line");
      expect(Array.from(note.cm.contentDOM.querySelectorAll(".cm-line")).indexOf(line!)).toBe(1);
    });

    it(`${ISSUE_1101} opens the clicked quote's comment form over its note, anchored at the end of its highlighted passage wherever that passage moves`, () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes, source, extensions } = setUp([], [note.leaf]);
      setQuotes([friday, theo]);
      jest
        .spyOn(note.cm, "coordsAtPos")
        .mockImplementation((pos) => ({ left: pos, right: pos, top: 40, bottom: 56 }));

      clickOn(note.cm, theo.content, extensions);

      expect(source.open).toHaveBeenCalledWith(theo, note.cm.dom, expect.any(Function));
      const anchor = jest.mocked(source.open).mock.lastCall![2];
      const end = LAUNCH.indexOf(theo.content) + theo.content.length;
      expect(anchor()).toMatchObject({ left: end, top: 40, width: 0, height: 16 });
      note.cm.dispatch({ changes: { from: 0, insert: "Draft\n" } });
      expect(anchor()).toMatchObject({ left: end + "Draft\n".length });
    });

    it(`${ISSUE_1101} opens nothing for a click on a link inside a highlighted passage, which opens the link instead`, () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes, source, extensions } = setUp([], [note.leaf]);
      setQuotes([theo]);
      const at = LAUNCH.indexOf("announcement");
      const link = Decoration.mark({ class: "cm-underline" }).range(at, at + "announcement".length);
      note.cm.dispatch({
        effects: StateEffect.appendConfig.of(EditorView.decorations.of(Decoration.set([link]))),
      });

      clickOn(note.cm, "announcement", extensions);

      expect(source.open).not.toHaveBeenCalled();
    });

    it("opens nothing for a click outside every highlighted passage or one that ends a selection", () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes, source, extensions } = setUp([], [note.leaf]);
      setQuotes([friday]);

      clickOn(note.cm, "# Launch", extensions);
      note.cm.dispatch({ selection: { anchor: 0, head: LAUNCH.length } });
      clickOn(note.cm, friday.content, extensions);

      expect(source.open).not.toHaveBeenCalled();
    });

    it(`${ISSUE_1101} opens a note quote's comment form over its passage in an editing pane where that passage is in view, without scrolling, and reports it opened there`, () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes, source, openAtPassage } = setUp([], [note.leaf]);
      setQuotes([friday, theo]);
      showInPane(note.cm, 240);
      const dispatch = jest.spyOn(note.cm, "dispatch");

      expect(openAtPassage("theo")).toBe(true);

      expect(dispatch).not.toHaveBeenCalled();
      expect(source.open).toHaveBeenCalledWith(theo, note.cm.dom, expect.any(Function));
      const anchor = jest.mocked(source.open).mock.lastCall![2];
      const end = LAUNCH.indexOf(theo.content) + theo.content.length;
      expect(anchor()).toMatchObject({ left: end, top: 240, width: 0, height: 16 });
    });

    it(`${ISSUE_1101} centers a passage scrolled out of its pane and opens the form only once that scroll ends, since scrolling the note closes the form`, () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes, source, openAtPassage } = setUp([], [note.leaf]);
      setQuotes([friday, theo]);
      showInPane(note.cm, 900);
      const dispatch = jest.spyOn(note.cm, "dispatch");

      expect(openAtPassage("friday")).toBe(true);

      const from = LAUNCH.indexOf(friday.content);
      expect(dispatch).toHaveBeenCalledWith({
        effects: EditorView.scrollIntoView(
          EditorSelection.range(from, from + friday.content.length),
          { y: "center" }
        ),
      });
      expect(source.open).not.toHaveBeenCalled();
      note.cm.scrollDOM.dispatchEvent(new Event("scrollend"));
      expect(source.open).toHaveBeenCalledWith(friday, note.cm.dom, expect.any(Function));
    });

    it(`${ISSUE_1101} reports it could not open a quote over its note, opening nothing, for a chat-reply quote, a note shown only in reading view or a background tab, or a passage whose text was deleted`, () => {
      const shown = openNote("Plans/Launch.md", LAUNCH);
      const hidden = openNote("Plans/Launch.md", LAUNCH);
      const reply = { id: "reply", sourceType: "chat" as const, content: "Ship on Friday" };
      const { setQuotes, source, openAtPassage } = setUp([], [shown.leaf, hidden.leaf]);
      setQuotes([friday, theo, reply]);
      showInPane(shown.cm, 240);
      showInPane(hidden.cm, 240);
      hidden.cm.dom.remove();
      const at = LAUNCH.indexOf(friday.content);
      shown.cm.dispatch({ changes: { from: at, to: at + friday.content.length } });

      expect(openAtPassage("reply")).toBe(false);
      expect(openAtPassage("friday")).toBe(false);
      shown.cm.dom.remove();
      expect(openAtPassage("theo")).toBe(false);

      expect(source.open).not.toHaveBeenCalled();
    });

    it(`${ISSUE_1149} highlights a quote from a Live Preview table on the table's rendered text, at the copy matching its place in the table, until it leaves the chat`, async () => {
      const note = openRoster();
      const { setQuotes, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);

      const highlighted = nextHighlight();
      setQuotes([reviewedPlan]);
      await highlighted;
      expect(marked()).toEqual([["launch plan", cellOf(note.cm, "Reviews the launch plan")]]);

      setQuotes([]);
      expect(marked()).toEqual([]);
    });

    it(`${ISSUE_1149} highlights a table quote in its own row when a link address earlier in the table holds the same words`, async () => {
      const linked = ROSTER.replace("| Name |", "| [Name](https://example.com/launch) |");
      const note = openRoster("Team/Roster.md", linked);
      const { setQuotes, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);

      const highlighted = nextHighlight();
      setQuotes([noteQuote("drafts", "launch", 5, "Team/Roster.md")]);
      await highlighted;

      expect(marked()).toEqual([["launch", cellOf(note.cm, "Drafts the launch plan")]]);
    });

    it(`${ISSUE_1149} highlights the selected row when an earlier number contains repeated pairs of zeros`, async () => {
      const table = ROSTER.replace("Drafts the launch plan", "10000").replace(
        "Reviews the launch plan",
        "200"
      );
      const note = openRoster("Team/Roster.md", table, [
        ["Name", "Role"],
        ["Ada", "10000"],
        ["Theo", "200"],
      ]);
      const { setQuotes, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);

      const highlighted = nextHighlight();
      setQuotes([noteQuote("zeros", "00", 6, "Team/Roster.md")]);
      await highlighted;

      expect(marked()).toEqual([["00", cellOf(note.cm, "200")]]);
    });

    it(`${ISSUE_1149} moves a table quote's highlight to the text Obsidian shows once it re-renders the quote's cell, skipping the text it hides`, async () => {
      const note = openRoster();
      const { setQuotes, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);
      const highlighted = nextHighlight();
      setQuotes([reviewedPlan]);
      await highlighted;
      const cell = cellOf(note.cm, "Reviews the launch plan");
      const editing = document.createElement("div");
      editing.textContent = "Reviews the launch plan";

      const rerendered = nextMutation(note.cm.contentDOM);
      cell.hidden = true;
      cell.after(editing);
      await rerendered;

      expect(marked()).toEqual([["launch plan", editing]]);
    });

    it(`${ISSUE_1149} opens a table quote's comment form at the end of its rendered text, and scrolls that text to the pane's center first when it is out of view`, async () => {
      const note = openRoster();
      const { setQuotes, source, openAtPassage, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);
      const highlighted = nextHighlight();
      setQuotes([reviewedPlan]);
      await highlighted;
      showInPane(note.cm, 0);
      const passageTop = { current: 240 };
      Range.prototype.getClientRects = () =>
        [
          { left: 80, right: 160, top: passageTop.current, bottom: passageTop.current + 16 },
        ] as never;
      const scrollIntoView = jest.fn();
      Element.prototype.scrollIntoView = scrollIntoView;

      expect(openAtPassage("reviewed")).toBe(true);
      const anchor = jest.mocked(source.open).mock.lastCall![2];
      expect(anchor()).toMatchObject({ left: 160, top: 240, width: 0, height: 16 });

      jest.mocked(source.open).mockClear();
      passageTop.current = 900;
      expect(openAtPassage("reviewed")).toBe(true);
      expect(scrollIntoView.mock.contexts).toEqual([cellOf(note.cm, "Reviews the launch plan")]);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
      expect(source.open).not.toHaveBeenCalled();
      note.cm.scrollDOM.dispatchEvent(new Event("scrollend"));
      expect(source.open).toHaveBeenCalledWith(reviewedPlan, note.cm.dom, expect.any(Function));
    });

    it(`${ISSUE_1149} highlights a formatted table passage on the text Obsidian's renderer shows for it, at the copy matching its place in the table`, async () => {
      const note = openRoster("Team/Brief.md", BRIEF, BRIEF_CELLS);
      const { setQuotes, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);

      const highlighted = nextHighlight();
      setQuotes([boldPlan]);
      await highlighted;

      const [[text, shownIn]] = marked();
      expect(text).toBe("launch plan");
      expect(shownIn?.closest(".table-cell-wrapper")?.textContent).toBe(
        "Reviews the launch plan and its checklist"
      );
      expect(MarkdownRenderer.renderMarkdown).toHaveBeenCalledWith(
        expect.stringContaining("| Theo | Reviews the \uE000**launch** plan\uE001 and"),
        expect.any(HTMLElement),
        "",
        expect.anything()
      );
    });

    it(`${ISSUE_1149} keeps a formatted table passage highlighted as written while its cell is edited and shows the Markdown`, async () => {
      const note = openRoster("Team/Brief.md", BRIEF, BRIEF_CELLS);
      const { setQuotes, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);
      const highlighted = nextHighlight();
      setQuotes([boldPlan]);
      await highlighted;
      const cell = cellOf(note.cm, "Reviews the launch plan and its checklist");
      const editing = document.createElement("div");
      editing.textContent = "Reviews the **launch** plan and [[Checklist|its checklist]]";

      const rerendered = nextMutation(note.cm.contentDOM);
      cell.hidden = true;
      cell.after(editing);
      await rerendered;

      expect(marked()).toEqual([["**launch** plan", editing]]);
    });

    it(`${ISSUE_1149} opens a table quote's comment form on a direct click and ignores links, nearby clicks and drag selections`, async () => {
      const note = openRoster();
      const { setQuotes, source, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);
      const highlighted = nextHighlight();
      setQuotes([reviewedPlan]);
      await highlighted;
      Range.prototype.getClientRects = () =>
        [{ left: 80, right: 160, top: 240, bottom: 256 }] as never;
      const cell = cellOf(note.cm, "Reviews the launch plan");
      const link = cell.appendChild(document.createElement("a"));

      clickAt(cell, 300, 248);
      clickAt(link, 100, 248);
      document.getSelection()!.selectAllChildren(cell);
      clickAt(cell, 100, 248);
      expect(source.open).not.toHaveBeenCalled();

      document.getSelection()!.removeAllRanges();
      clickAt(cell, 100, 248);
      expect(source.open).toHaveBeenCalledWith(reviewedPlan, note.cm.dom, expect.any(Function));
      const anchor = jest.mocked(source.open).mock.lastCall![2];
      expect(anchor()).toMatchObject({ left: 160, top: 240, width: 0, height: 16 });
    });

    it(`${ISSUE_1149} highlights a table quote at its own row when an earlier row holds the same words without the space between them`, async () => {
      const text = ROSTER.replace("Drafts the launch plan", "Drafts the launchplan");
      const cells = ROSTER_CELLS.map((row) =>
        row.map((cell) => cell.replace("Drafts the launch plan", "Drafts the launchplan"))
      );
      const note = openRoster("Team/Roster.md", text, cells);
      const { setQuotes, extensions } = setUp([], [note.leaf]);
      install(note.cm, extensions);

      const highlighted = nextHighlight();
      setQuotes([reviewedPlan]);
      await highlighted;
      expect(marked()).toEqual([["launch plan", cellOf(note.cm, "Reviews the launch plan")]]);
    });

    it(`${ISSUE_1150} highlights a PDF quote on a page whose text before it holds an emoji, which takes two UTF-16 units`, () => {
      const pdf = openPdf([["😀 The launch plan covers budget", "and hiring."]]);
      const { setQuotes } = setUp([], [], [pdf.leaf]);

      setQuotes([pdfQuote("emoji", "covers budget\nand hiring", { page: 1, copiesBefore: 0 })]);
      expect(marked().map(([text]) => text)).toEqual(["covers budgetand hiring"]);
    });

    it(`${ISSUE_1150} highlights a PDF quote that runs from its page onto the next, and nothing for a copy that starts on a page after its own`, () => {
      const pdf = openPdf([["Contents"], ["The plan covers budget"], ["and hiring."]]);
      const { setQuotes } = setUp([], [], [pdf.leaf]);
      const spanning = pdfQuote("spanning", "covers budget\nand hiring", {
        page: 2,
        copiesBefore: 0,
      });
      const unbuilt = pdfQuote("unbuilt", "covers budget\nand hiring", {
        page: 1,
        copiesBefore: 0,
      });

      setQuotes([spanning, unbuilt]);
      expect(marked().map(([text, shownIn]) => [text, shownIn?.textContent])).toEqual([
        ["covers budgetand hiring", "The plan covers budget"],
      ]);
    });

    it(`${ISSUE_1150} leaves a missing second copy unmarked instead of highlighting the first copy while a PDF page loads`, () => {
      const pdf = openPdf([null, PLAN_PAGE_1]);
      const { setQuotes } = setUp([], [], [pdf.leaf]);

      setQuotes([secondBudget]);
      expect(marked()).toEqual([]);
    });

    it(`${ISSUE_1150} stops searching past the possible end of a PDF passage and removes the mark when the quote leaves the chat`, () => {
      const pdf = openPdf([PLAN_PAGE_1, PLAN_PAGE_2, PLAN_PAGE_2]);
      const other = openPdf([PLAN_PAGE_1], "Papers/Other.pdf");
      const unrelatedViewer = jest.spyOn(other.view.contentEl, "querySelector");
      const distantText = jest.spyOn(pdf.pageEls[2].querySelector("span")!, "checkVisibility");
      const { setQuotes } = setUp([], [], [pdf.leaf, other.leaf]);

      setQuotes([pdfQuote("plan", "launch plan", { page: 1, copiesBefore: 0 })]);
      expect(marked().map(([text]) => text)).toEqual(["launch plan"]);
      expect(distantText).not.toHaveBeenCalled();
      expect(unrelatedViewer).not.toHaveBeenCalled();

      setQuotes([]);
      expect(marked()).toEqual([]);
    });

    it(`${ISSUE_1150} highlights a PDF quote on its page at the copy it was selected from, ignoring the line breaks its text carries, once the viewer builds that page's text, until the plugin unloads`, async () => {
      const pdf = openPdf([PLAN_PAGE_1, null]);
      const otherPdf = noteQuote("other", "covers budget", 0, "Papers/Other.pdf");
      const { setQuotes, unload } = setUp([], [], [pdf.leaf]);

      setQuotes([secondBudget, pagelessBudget, otherPdf]);
      expect(marked().map(([text, shownIn]) => [text, shownIn?.textContent])).toEqual([
        ["covers budgetand hiring", "The launch plan covers budget"],
      ]);

      const highlighted = nextHighlight();
      buildTextLayer(pdf.pageEls[1], PLAN_PAGE_2);
      await highlighted;
      expect(marked().map(([text, shownIn]) => [text, shownIn?.textContent])).toEqual([
        ["covers budgetand hiring", "and hiring. It also covers budget"],
        ["covers budgetand hiring", "The launch plan covers budget"],
      ]);

      unload();
      expect(marked()).toEqual([]);
    });

    it(`${ISSUE_1150} opens a PDF quote's comment form at a click on its highlighted text, not for a click beside it, on a link, or one that ends a selection`, () => {
      const pdf = openPdf([PLAN_PAGE_1, PLAN_PAGE_2]);
      const { setQuotes, source } = setUp([], [], [pdf.leaf]);
      setQuotes([secondBudget]);
      Range.prototype.getClientRects = () =>
        [{ left: 80, right: 160, top: 240, bottom: 256 }] as never;
      const line = pdf.pageEls[1].querySelectorAll("span")[1];
      const link = pdf.pageEls[1].appendChild(document.createElement("a"));

      clickAt(line, 300, 248);
      clickAt(link, 100, 248);
      document.getSelection()!.selectAllChildren(line);
      clickAt(line, 100, 248);
      expect(source.open).not.toHaveBeenCalled();

      document.getSelection()!.removeAllRanges();
      clickAt(line, 100, 248);
      expect(source.open).toHaveBeenCalledWith(
        secondBudget,
        pdf.view.containerEl,
        expect.any(Function)
      );
      const anchor = jest.mocked(source.open).mock.lastCall![2];
      expect(anchor()).toMatchObject({ left: 160, top: 240, width: 0, height: 16 });
    });

    it(`${ISSUE_1150} scrolls to the end of a long PDF quote so its comment can open on the last page`, () => {
      const pdf = openPdf([["The plan covers budget"], ["and hiring."]]);
      const { setQuotes, source, openAtPassage } = setUp([], [], [pdf.leaf]);
      const quote = pdfQuote("plan", "covers budget and hiring", { page: 1, copiesBefore: 0 });
      setQuotes([quote]);
      jest
        .spyOn(pdf.scroller, "getBoundingClientRect")
        .mockReturnValue({ top: 0, bottom: 400 } as DOMRect);
      let top = 900;
      Range.prototype.getClientRects = () =>
        [{ left: 80, right: 160, top, bottom: top + 16 }] as never;
      const scroll = jest.fn();
      Element.prototype.scrollIntoView = scroll;

      expect(openAtPassage("plan")).toBe(true);
      expect(scroll.mock.contexts).toEqual([pdf.pageEls[1].querySelector("span")]);
      top = 200;
      pdf.scroller.dispatchEvent(new Event("scrollend"));
      expect(source.open).toHaveBeenCalledWith(quote, pdf.view.containerEl, expect.any(Function));
    });

    it(`${ISSUE_1150} scrolls to a PDF quote's page when its text is not built yet and opens the comment form at the passage once the viewer builds it, and reports it could not open a quote saved without its page there`, async () => {
      const pdf = openPdf([PLAN_PAGE_1, null]);
      const { setQuotes, source, openAtPassage } = setUp([], [], [pdf.leaf]);
      const missing = pdfQuote("missing", "a passage on a page never built");
      setQuotes([secondBudget, missing]);
      jest
        .spyOn(pdf.scroller, "getBoundingClientRect")
        .mockReturnValue({ left: 0, right: 600, top: 100, bottom: 500 } as DOMRect);
      Range.prototype.getClientRects = () =>
        [{ left: 80, right: 160, top: 240, bottom: 256 }] as never;
      const scrollIntoView = jest.fn();
      Element.prototype.scrollIntoView = scrollIntoView;

      expect(openAtPassage("missing")).toBe(false);
      expect(openAtPassage("budget")).toBe(true);
      expect(scrollIntoView.mock.contexts).toEqual([pdf.pageEls[1]]);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
      pdf.scroller.dispatchEvent(new Event("scrollend"));
      expect(source.open).not.toHaveBeenCalled();

      const highlighted = nextHighlight();
      buildTextLayer(pdf.pageEls[1], PLAN_PAGE_2);
      await highlighted;
      expect(source.open).toHaveBeenCalledWith(
        secondBudget,
        pdf.view.containerEl,
        expect.any(Function)
      );
      const anchor = jest.mocked(source.open).mock.lastCall![2];
      expect(anchor()).toMatchObject({ left: 160, top: 240, width: 0, height: 16 });

      jest.mocked(source.open).mockClear();
      expect(openAtPassage("budget")).toBe(true);
      expect(source.open).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it("removes every highlight when the plugin unloads", () => {
      const note = openNote("Plans/Launch.md", LAUNCH);
      const { setQuotes, unload } = setUp([], [note.leaf]);
      setQuotes([friday, theo]);

      unload();

      expect(highlighted(note.cm)).toEqual([]);
    });
  });
});
