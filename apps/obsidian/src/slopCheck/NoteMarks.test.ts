import { NoteMarks, slopMarksField, type MarkedPlace } from "@/slopCheck/NoteMarks";
import type { SlopMark } from "@/slopCheck/ui/slopCheckState";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { MarkdownView } from "obsidian";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";
const NOTE =
  "Rest isn't a prize. It's maintenance.\n\nThe shop opens at nine. That is the **point**.";

class FakeHighlight extends Set<Range> {
  priority = 0;
}

const layers = () => (window.CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights;
const drawn = (layer: string) =>
  [...(layers().get(`copilot-slop-${layer}`) ?? [])].map((range) => range.toString());

function markOf(
  markdown: string,
  pattern: SlopMark["pattern"],
  strength: SlopMark["strength"],
  ...texts: string[]
): SlopMark {
  let after = 0;
  const pieces = texts.map((text) => {
    const from = markdown.indexOf(text, after);
    after = from + text.length;
    return { from, to: after, text: text.replace(/\*/g, "") };
  });
  const [{ from }] = pieces;
  return { id: `${pattern}:${from}`, pattern, strength, from, to: after, pieces };
}

function openNote(markdown: string, rendered = "") {
  let mode: "source" | "preview" = rendered ? "preview" : "source";
  const contentEl = document.body.appendChild(document.createElement("div"));
  const cm = new EditorView({
    parent: contentEl.createDiv({ cls: "markdown-source-view" }),
    state: EditorState.create({ doc: markdown, extensions: [slopMarksField] }),
  });
  const sizer = contentEl
    .createDiv({ cls: "markdown-reading-view" })
    .createDiv({ cls: "markdown-preview-sizer" });
  sizer.append(...new DOMParser().parseFromString(rendered, "text/html").body.childNodes);
  const applyScroll = jest.fn();
  const view = {
    contentEl,
    editor: { cm },
    currentMode: { applyScroll },
    getMode: () => mode,
    getViewData: () => markdown,
  } as unknown as MarkdownView;
  const onSelect = jest.fn<void, [MarkedPlace]>();
  const marks = new NoteMarks(view, onSelect);
  const underlined = () =>
    [...cm.contentDOM.querySelectorAll<HTMLElement>(".copilot-slop-mark")].map((el) => [
      el.textContent,
      el.dataset.strength,
    ]);
  return {
    applyScroll,
    cm,
    contentEl,
    marks,
    onSelect,
    sizer,
    underlined,
    setMode: (next: typeof mode) => (mode = next),
  };
}

describe("NoteMarks", () => {
  beforeAll(() => {
    Object.defineProperty(window, "Highlight", { value: FakeHighlight, configurable: true });
    Object.defineProperty(window, "CSS", { value: { highlights: new Map() }, configurable: true });
    Object.assign(Node.prototype, {
      instanceOf(this: Node, type: new () => Node) {
        return Function.prototype[Symbol.hasInstance].call(type, this) as boolean;
      },
    });
  });

  afterEach(() => {
    layers().clear();
    document.body.replaceChildren();
    jest.restoreAllMocks();
  });

  describe("slopMarksField", () => {
    it("keeps marks on their words while other text is edited and drops a mark whose words change", () => {
      const { cm, marks, underlined } = openNote(NOTE);
      marks.show(
        [
          markOf(NOTE, "contrast", "strong", "Rest isn't a prize. It's maintenance"),
          markOf(NOTE, "line", "medium", "That is the **point"),
        ],
        NOTE
      );
      cm.dispatch({ changes: { from: 0, insert: "Hello. " } });
      expect(underlined().map(([text]) => text)).toEqual([
        "Rest isn't a prize. It's maintenance",
        "That is the **point",
      ]);
      cm.dispatch({ changes: { from: 12, to: 13, insert: "x" } });
      expect(underlined()).toEqual([["That is the **point", "medium"]]);
    });
  });

  describe("NoteMarks", () => {
    describe("show()", () => {
      it("underlines each piece in the editor with its strength and highlights the open mark", () => {
        const { cm, marks, underlined } = openNote(NOTE);
        const line = markOf(NOTE, "line", "medium", "That is the **point");
        marks.show([markOf(NOTE, "threes", "light", "Rest", "maintenance"), line], NOTE, line.id);
        expect(underlined()).toEqual([
          ["Rest", "light"],
          ["maintenance", "light"],
          ["That is the **point", "medium"],
        ]);
        expect(cm.contentDOM.querySelector("[data-open]")?.textContent).toBe("That is the **point");
      });

      it(`adds nothing to the editor when the marks belong to an earlier text (${ISSUE})`, () => {
        const { marks, underlined } = openNote(NOTE);
        marks.show([markOf(NOTE, "threes", "light", "Rest")], "Another text.");
        expect(underlined()).toEqual([]);
      });

      it(`takes a dismissed mark out of the editor even when the text has changed since the check (${ISSUE})`, () => {
        const { cm, marks, underlined } = openNote(NOTE);
        const threes = markOf(NOTE, "threes", "light", "Rest");
        const line = markOf(NOTE, "line", "medium", "That is the **point");
        marks.show([threes, line], NOTE);
        cm.dispatch({ changes: { from: 0, insert: "Hello. " } });
        marks.show([line], "Another text.");
        expect(underlined()).toEqual([["That is the **point", "medium"]]);
      });

      it("finds the marked words in reading view across bold text and leaves the page itself unchanged", () => {
        const html = "<p>The shop opens at nine. That is the <strong>point</strong>.</p>";
        const { marks, sizer } = openNote(NOTE, html);
        marks.show([markOf(NOTE, "line", "medium", "That is the **point")], NOTE);
        expect(drawn("medium")).toEqual(["That is the point"]);
        expect(sizer.innerHTML).toBe(html);
      });

      it.each([
        ["It costs \\$5 now", "It costs $5 now"],
        ["Dana &amp; Lee run it", "Dana & Lee run it"],
        ["Read Plan#Goals first", "Read Plan > Goals first"],
      ])(`finds "%s" in reading view, which shows it as "%s" (${ISSUE})`, (written, shown) => {
        const { marks, sizer } = openNote(`${written}.`, "<p></p>");
        sizer.querySelector("p")!.textContent = `${shown}.`;
        marks.show([markOf(`${written}.`, "line", "medium", written)], `${written}.`);
        expect(drawn("medium")).toEqual([shown]);
      });

      it(`draws the same sentence in both places when it is marked twice (${ISSUE})`, () => {
        const text = "That is it. We met. That is it.";
        const { marks } = openNote(text, `<p>${text}</p>`);
        const first = markOf(text, "line", "medium", "That is it");
        const second = { ...first, id: "second", from: 20, to: 30 };
        second.pieces = [{ ...first.pieces[0], from: 20, to: 30 }];
        marks.show([first, second], text);
        expect([...layers().get("copilot-slop-medium")!].map((range) => range.startOffset)).toEqual(
          [0, 20]
        );
      });

      it(`draws a mark that stands between the pieces of a beat (${ISSUE})`, () => {
        const text = "No noise, no drift. That is it. One team, one goal.";
        const { marks } = openNote(text, `<p>${text}</p>`);
        const beat = markOf(text, "beat", "strong", "No noise", "no drift", "One team", "one goal");
        marks.show([beat, markOf(text, "line", "medium", "That is it")], text);
        expect(drawn("strong")).toEqual(["No noise", "no drift", "One team", "one goal"]);
        expect(drawn("medium")).toEqual(["That is it"]);
      });

      it("never marks code, headings or links to web addresses that repeat the words", () => {
        const text = "One goal.";
        const { marks } = openNote(
          text,
          "<h2>One goal</h2><p><code>One goal</code> <a>https://x.y/One</a> One goal.</p>"
        );
        marks.show([markOf(text, "beat", "strong", "One goal")], text);
        const [range] = layers().get("copilot-slop-strong")!;
        expect(range.startContainer.parentElement?.tagName).toBe("P");
      });

      it(`marks parts of the reading view that appear later (${ISSUE})`, async () => {
        const { marks, sizer } = openNote(NOTE, "<p>Rest isn't a prize.</p>");
        marks.show([markOf(NOTE, "line", "medium", "That is the **point")], NOTE);
        expect(drawn("medium")).toEqual([]);
        const settled = new Promise<void>((resolve) => {
          const observer = new MutationObserver(() => {
            observer.disconnect();
            resolve();
          });
          observer.observe(sizer, { childList: true });
        });
        sizer.createEl("p", { text: "That is the point." });
        await settled;
        expect(drawn("medium")).toEqual(["That is the point"]);
      });
    });

    describe("reveal()", () => {
      it("scrolls reading view to a few lines above the mark", () => {
        const text = `${"Line.\n".repeat(20)}That is it.`;
        const { applyScroll, marks } = openNote(text, "<p>That is it.</p>");
        const mark = markOf(text, "line", "medium", "That is it");
        marks.reveal({ mark, piece: mark.pieces[0] });
        expect(applyScroll).toHaveBeenCalledWith(15);
      });

      it("scrolls the editor to the mark", () => {
        const { cm, marks } = openNote(NOTE);
        const mark = markOf(NOTE, "line", "medium", "That is the **point");
        marks.show([mark], NOTE);
        const dispatch = jest.spyOn(cm, "dispatch");
        marks.reveal({ mark, piece: mark.pieces[0] });
        expect(dispatch).toHaveBeenCalledTimes(1);
      });
    });

    describe("boxOf()", () => {
      it("starts at the left of the last line and covers every line of the mark", () => {
        const { marks } = openNote(NOTE);
        const mark = markOf(NOTE, "line", "medium", "That is the **point");
        marks.show([mark], NOTE);
        window.DOMRect ??= class {
          constructor(
            readonly left: number,
            readonly top: number,
            readonly width: number,
            readonly height: number
          ) {}
        } as unknown as typeof DOMRect;
        Range.prototype.getClientRects = () =>
          [
            { left: 200, top: 10, width: 300, bottom: 30 },
            { left: 20, top: 30, width: 80, bottom: 50 },
          ] as unknown as DOMRectList;
        expect(marks.boxOf({ mark, piece: mark.pieces[0] })).toMatchObject({
          left: 20,
          top: 10,
          width: 80,
          height: 40,
        });
      });

      it("has no box for a mark that is not on screen", () => {
        const { marks } = openNote(NOTE);
        const mark = markOf(NOTE, "line", "medium", "That is the **point");
        expect(marks.boxOf({ mark, piece: mark.pieces[0] })).toBeNull();
      });
    });

    describe("select()", () => {
      it("opens the mark that was clicked in the editor", () => {
        const { cm, marks, onSelect } = openNote(NOTE);
        const mark = markOf(NOTE, "line", "medium", "That is the **point");
        marks.show([mark], NOTE);
        jest.spyOn(cm, "posAtCoords").mockReturnValue(mark.from + 3);
        const click = () =>
          cm.contentDOM
            .querySelector(".copilot-slop-mark")!
            .dispatchEvent(new MouseEvent("click", { bubbles: true }));
        click();
        expect(onSelect).toHaveBeenCalledWith({ mark, piece: mark.pieces[0] });
        document.getSelection()!.selectAllChildren(cm.contentDOM);
        click();
        expect(onSelect).toHaveBeenCalledTimes(1);
        document.getSelection()!.removeAllRanges();
      });

      it("opens the mark that was clicked in reading view", () => {
        const { marks, onSelect, sizer } = openNote("That is it.", "<p>That is it.</p>");
        const mark = markOf("That is it.", "line", "medium", "That is it");
        marks.show([mark], NOTE);
        Range.prototype.getClientRects = () =>
          [{ left: 0, right: 100, top: 0, bottom: 20 }] as unknown as DOMRectList;
        const clickAt = (clientX: number) =>
          sizer.firstElementChild!.dispatchEvent(
            new MouseEvent("click", { bubbles: true, clientX, clientY: 10 })
          );
        clickAt(300);
        expect(onSelect).not.toHaveBeenCalled();
        clickAt(50);
        expect(onSelect).toHaveBeenCalledWith({ mark, piece: mark.pieces[0] });
      });
    });

    describe("destroy()", () => {
      it("takes every mark off the note", () => {
        const { marks, setMode, underlined } = openNote(NOTE, "<p>That is the point.</p>");
        marks.show([markOf(NOTE, "line", "medium", "That is the **point")], NOTE);
        expect(drawn("medium")).toHaveLength(1);
        setMode("source");
        marks.destroy();
        expect(drawn("medium")).toEqual([]);
        expect(underlined()).toEqual([]);
      });
    });
  });
});
