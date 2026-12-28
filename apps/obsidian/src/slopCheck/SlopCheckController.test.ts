import { SlopCheckController } from "@/slopCheck/SlopCheckController";
import { withSlopCheckAccess } from "@/slopCheck/slopCheckAccess";
import { fakeJev } from "@/slopCheck/testing/fakeJev";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { MarkdownView, TFile, type Plugin } from "obsidian";

jest.mock("obsidian", () => ({
  ...jest.requireActual<Record<string, unknown>>("obsidian"),
  MarkdownView: class MarkdownView {},
  debounce: (callback: () => void, wait: number) => {
    let timer: number | undefined;
    const debounced = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(callback, wait);
    };
    return Object.assign(debounced, { cancel: () => window.clearTimeout(timer) });
  },
}));
jest.mock("@/slopCheck/slopCheckAccess", () => ({ withSlopCheckAccess: jest.fn() }));
jest.mock("@/settings/openSettings", () => ({ openCopilotSettings: jest.fn() }));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";
const NOTE =
  "The shop opens at nine. That is the point. Bring your card. Trust is the real product.";

class FakeHighlight extends Set<Range> {
  priority = 0;
}

type Handler = (...args: unknown[]) => void;

function setUp() {
  const handlers = new Map<string, Handler>();
  const leaves: Array<{ view: MarkdownView }> = [];
  const extensions: Extension[] = [];
  const cleanups: Array<() => void> = [];
  const on = (name: string, handler: Handler) => {
    handlers.set(name, handler);
    return { name };
  };
  const plugin = {
    app: { vault: { on }, workspace: { on, getLeavesOfType: () => leaves } },
    register: (cleanup: () => void) => cleanups.push(cleanup),
    registerEvent: jest.fn(),
    registerEditorExtension: (extension: Extension) => extensions.push(extension),
  } as unknown as Plugin;
  const { asked, broca } = fakeJev({
    "That is the point.": "line",
    "Trust is the real product.": "line",
    "Time is the gift.": "line",
  });
  const controller = new SlopCheckController(plugin, { broca });
  controller.start();

  const openPane = (file: TFile, text = NOTE) => {
    const containerEl = document.body.appendChild(document.createElement("div"));
    const contentEl = containerEl.createDiv({ cls: "view-content" });
    const cm = new EditorView({
      parent: contentEl.createDiv({ cls: "markdown-source-view" }),
      state: EditorState.create({ doc: text, extensions }),
    });
    const view: MarkdownView = Object.assign(new MarkdownView({} as never), {
      containerEl,
      contentEl,
      file,
      editor: { cm },
      getMode: () => "source",
      getViewData: () => cm.state.doc.toString(),
    });
    leaves.push({ view });
    const bar = () => containerEl.querySelector<HTMLElement>(".copilot-slop-bar");
    const marked = () =>
      [...cm.contentDOM.querySelectorAll(".copilot-slop-mark")].map((el) => el.textContent);
    const type = (insert: string) => {
      cm.dispatch({ changes: { from: cm.state.doc.length, insert } });
      handlers.get("editor-change")!(null, { file });
    };
    return { bar, cm, containerEl, contentEl, marked, type, view };
  };
  return {
    asked,
    broca,
    controller,
    leaves,
    openPane,
    trigger: (event: string, ...args: unknown[]) => handlers.get(event)!(...args),
    unload: () => cleanups.forEach((cleanup) => cleanup()),
  };
}

const fileAt = (path: string) => new (TFile as unknown as new (path: string) => TFile)(path);

async function openCheck() {
  const plugin = setUp();
  const file = fileAt("Meeting.md");
  const pane = plugin.openPane(file);
  await act(async () => plugin.controller.toggle(pane.view));
  await waitFor(() => expect(pane.marked()).toHaveLength(2));
  return { ...plugin, file, pane };
}

const card = () => screen.queryByRole("dialog");

describe("SlopCheckController", () => {
  beforeAll(() => {
    Object.defineProperty(window, "Highlight", { value: FakeHighlight, configurable: true });
    Object.defineProperty(window, "CSS", { value: { highlights: new Map() }, configurable: true });
    window.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    window.DOMRect ??= class {
      readonly left = 0;
      readonly top = 0;
      readonly width = 0;
      readonly height = 0;
    } as unknown as typeof DOMRect;
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  });

  beforeEach(() => {
    jest
      .mocked(withSlopCheckAccess)
      .mockReset()
      .mockImplementation(async (_app, start) => start(false));
  });

  afterEach(() => document.body.replaceChildren());

  describe("SlopCheckController", () => {
    describe("toggle()", () => {
      it("puts the bar above the note and underlines what it found", async () => {
        const { broca, pane } = await openCheck();
        expect(pane.bar()?.nextElementSibling).toBe(pane.contentEl);
        expect(pane.marked()).toEqual(["That is the point", "Trust is the real product"]);
        expect(broca).toHaveBeenCalledTimes(1);
      });

      it("takes everything off the note again, and reopening costs no request", async () => {
        const { broca, controller, pane } = await openCheck();
        await act(async () => controller.toggle(pane.view));
        expect(pane.bar()).toBeNull();
        expect(pane.marked()).toEqual([]);
        await act(async () => controller.toggle(pane.view));
        expect(pane.marked()).toHaveLength(2);
        expect(broca).toHaveBeenCalledTimes(1);
      });

      it(`sends nothing until access is granted, and explains the score on the first check (${ISSUE})`, async () => {
        const { broca, controller, openPane } = setUp();
        const pane = openPane(fileAt("Meeting.md"));
        let start!: (isFirstCheck: boolean) => void;
        jest.mocked(withSlopCheckAccess).mockImplementation(async (_app, onStart) => {
          start = onStart;
        });
        await act(async () => controller.toggle(pane.view));
        expect(pane.bar()).toBeNull();
        expect(broca).not.toHaveBeenCalled();
        await act(async () => start(true));
        expect(pane.bar()?.textContent).toContain("It can’t tell who wrote the note");
      });

      it("shows the same check in every pane of the note, including one opened later", async () => {
        const { broca, file, openPane, pane, trigger } = await openCheck();
        const second = openPane(file);
        await act(async () => trigger("layout-change"));
        expect(second.marked()).toEqual(pane.marked());
        expect(broca).toHaveBeenCalledTimes(1);
      });
    });

    describe("start()", () => {
      it("drops the mark at once when its words change and checks again after a pause", async () => {
        const { asked, broca, pane } = await openCheck();
        jest.useFakeTimers();
        await act(async () => pane.type("\n\nTime is the gift."));
        await act(async () => jest.advanceTimersByTimeAsync(999));
        expect(broca).toHaveBeenCalledTimes(1);
        await act(async () => jest.advanceTimersByTimeAsync(1));
        jest.useRealTimers();
        expect(asked()[1]).toEqual(["Time is the gift."]);
        expect(pane.marked()).toHaveLength(3);
      });

      it("removes the bar when the pane moves to another note and brings it back with the note", async () => {
        const { file, pane, trigger } = await openCheck();
        pane.view.file = fileAt("Other.md");
        await act(async () => trigger("file-open"));
        expect(pane.bar()).toBeNull();
        pane.view.file = file;
        await act(async () => trigger("file-open"));
        expect(pane.bar()).not.toBeNull();
      });

      it("offers the check in the note's own menu only", async () => {
        const { file, pane, trigger } = await openCheck();
        const item = {
          setTitle: jest.fn().mockReturnThis(),
          setIcon: jest.fn().mockReturnThis(),
          setChecked: jest.fn().mockReturnThis(),
          onClick: jest.fn().mockReturnThis(),
        };
        const menu = {
          addItem: jest.fn((configure: (target: typeof item) => void) => configure(item)),
        };
        trigger("file-menu", menu, file, "file-explorer-context-menu", { view: pane.view });
        expect(menu.addItem).not.toHaveBeenCalled();
        trigger("file-menu", menu, file, "more-options", { view: pane.view });
        expect(item.setTitle).toHaveBeenCalledWith("Check for AI slop");
        expect(item.setChecked).toHaveBeenCalledWith(true);
        await act(async () => (item.onClick.mock.calls[0] as [() => void])[0]());
        expect(pane.bar()).toBeNull();
      });

      it("cleans up every pane when the plugin unloads", async () => {
        const { pane, unload } = await openCheck();
        await act(async () => unload());
        expect(pane.bar()).toBeNull();
        expect(pane.marked()).toEqual([]);
      });
    });
  });

  describe("SlopCheckPane", () => {
    const step = (pane: { bar: () => HTMLElement | null }, name: string) =>
      act(async () => {
        fireEvent.click(within(pane.bar()!).getByRole("button", { name }));
      });

    describe("render()", () => {
      it("steps through the marks in order and wraps around at the end", async () => {
        const { pane } = await openCheck();
        const open = () => pane.cm.contentDOM.querySelector("[data-open]")?.textContent;
        await step(pane, "Next mark");
        expect(open()).toBe("That is the point");
        expect(card()?.textContent).toContain("The line built to be quoted");
        await step(pane, "Next mark");
        expect(open()).toBe("Trust is the real product");
        await step(pane, "Next mark");
        expect(open()).toBe("That is the point");
        await step(pane, "Previous mark");
        expect(open()).toBe("Trust is the real product");
      });

      it("dismisses the open mark from its card and lowers the score", async () => {
        const { pane } = await openCheck();
        const score = () => Number(/Slop score(\d+)/.exec(pane.bar()!.textContent!)![1]);
        const before = score();
        await step(pane, "Next mark");
        await act(async () => {
          fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
        });
        expect(card()).toBeNull();
        expect(pane.marked()).toEqual(["Trust is the real product"]);
        expect(score()).toBeLessThan(before);
      });

      it("says when the license was refused and leads to the license settings", async () => {
        const { broca, controller, openPane } = setUp();
        const pane = openPane(fileAt("Meeting.md"));
        broca.mockRejectedValueOnce(
          Object.assign(new Error("Invalid license key"), { name: "FORBIDDEN" })
        );
        await act(async () => controller.toggle(pane.view));
        expect(pane.bar()?.textContent).toContain("Brevilabs didn’t accept your license");
        await step(pane, "Try again");
        expect(pane.marked()).toHaveLength(2);
      });
    });

    describe("closeCard()", () => {
      it("closes the card as soon as the writer types", async () => {
        const { pane } = await openCheck();
        await step(pane, "Next mark");
        expect(card()).not.toBeNull();
        await act(async () => pane.type(" More."));
        expect(card()).toBeNull();
      });
    });
  });
});
