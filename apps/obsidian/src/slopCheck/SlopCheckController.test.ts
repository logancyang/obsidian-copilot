import { NOTE_COMPANION_VIEWTYPE } from "@/constants";
import { ACCEPTED_KEY, PANEL_KEY, SlopCheckController } from "@/slopCheck/SlopCheckController";
import { ensureSlopCheck } from "@/slopCheck/slopCheckAccess";
import { fakeJev } from "@/slopCheck/testing/fakeJev";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { SlopReading } from "@/slopCheck/ui/slopCheckState";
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
jest.mock("@/slopCheck/slopCheckAccess", () => ({ ensureSlopCheck: jest.fn() }));
jest.mock("@/logger", () => ({ logError: jest.fn(), logWarn: jest.fn() }));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";
const NOTE =
  "The shop opens at nine. That is the point. Bring your card. Trust is the real product.";

class FakeHighlight extends Set<Range> {
  priority = 0;
}

type Handler = (...args: unknown[]) => void;

interface Device {
  accepted?: boolean;
  panel?: string;
}

function setUp({ accepted = true, panel = "opened" }: Device = {}) {
  const handlers = new Map<string, Handler>();
  const leaves: Array<{ view: MarkdownView }> = [];
  const panelLeaves: Array<{ view: unknown }> = [];
  const extensions: Extension[] = [];
  const cleanups: Array<() => void> = [];
  const texts = new Map<TFile, string>();
  const stored = new Map<string, unknown>([
    [ACCEPTED_KEY, accepted],
    [PANEL_KEY, panel],
  ]);
  let isPanelShown = false;
  let active: MarkdownView | null = null;
  const addPanel = () => {
    panelLeaves.push({ view: { containerEl: { isShown: () => isPanelShown, win: window } } });
  };
  const on = (name: string, handler: Handler) => {
    handlers.set(name, handler);
    return { name };
  };
  const setViewState = jest.fn(async (_state: unknown) => addPanel());
  const { classList } = document.createElement("div");
  const containerEl = {
    toggleClass: (name: string, isOn: boolean) => classList.toggle(name, isOn),
    removeClass: (name: string) => classList.remove(name),
  };
  const plugin = {
    app: {
      vault: {
        on,
        read: async (file: TFile) => texts.get(file) ?? NOTE,
        getAbstractFileByPath: (path: string) =>
          leaves.find(({ view }) => view.file?.path === path)?.view.file ?? null,
      },
      workspace: {
        on,
        containerEl,
        getLeavesOfType: (type: string) =>
          type === NOTE_COMPANION_VIEWTYPE ? panelLeaves : leaves,
        getActiveViewOfType: () => active,
        getMostRecentLeaf: () => leaves.at(-1) ?? null,
        getRightLeaf: () => ({ setViewState }),
        onLayoutReady: (ready: () => void) => ready(),
      },
      loadLocalStorage: (key: string) => stored.get(key),
      saveLocalStorage: (key: string, value: unknown) => stored.set(key, value),
    },
    register: (cleanup: () => void) => cleanups.push(cleanup),
    registerEvent: jest.fn(),
    registerEditorExtension: (extension: Extension) => extensions.push(extension),
  } as unknown as Plugin;
  const { asked, broca } = fakeJev({
    "That is the point.": "line",
    "Trust is the real product.": "line",
    "Time is the gift.": "line",
  });
  const revealPanel = jest.fn(async () => {
    if (panelLeaves.length === 0) addPanel();
    isPanelShown = true;
  });
  const controller = new SlopCheckController(plugin, { broca }, revealPanel);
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
    texts.set(file, text);
    const marked = () =>
      [...cm.contentDOM.querySelectorAll(".copilot-slop-mark")].map((el) => el.textContent);
    const opened = () => cm.contentDOM.querySelector("[data-open]")?.textContent;
    const type = (insert: string) => {
      cm.dispatch({ changes: { from: cm.state.doc.length, insert } });
      handlers.get("editor-change")!(null, { file });
    };
    return { cm, contentEl, marked, opened, type, view };
  };
  return {
    asked,
    broca,
    classList,
    controller,
    leaves,
    openPane,
    panel: () => controller.getPanel(),
    revealPanel,
    setViewState,
    stored,
    texts,
    activate: async (view: MarkdownView | null) => {
      active = view;
      await act(async () => handlers.get("active-leaf-change")!());
    },
    showPanel: (isShown: boolean) => (isPanelShown = isShown),
    trigger: (event: string, ...args: unknown[]) => handlers.get(event)!(...args),
    unload: () => cleanups.forEach((cleanup) => cleanup()),
  };
}

const fileAt = (path: string) => new (TFile as unknown as new (path: string) => TFile)(path);

async function openCheck() {
  const plugin = setUp();
  const file = fileAt("Meeting.md");
  const pane = plugin.openPane(file);
  await act(async () => plugin.controller.checkNote(pane.view));
  await waitFor(() => expect(pane.marked()).toHaveLength(2));
  return { ...plugin, file, pane };
}

function reading({ controller }: { controller: SlopCheckController }): SlopReading {
  const panel = controller.getPanel();
  if (panel.kind !== "open" || panel.state.kind !== "ready") {
    throw new Error("The panel shows no marks");
  }
  return panel.state.reading;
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
    jest.mocked(ensureSlopCheck).mockReset().mockResolvedValue(true);
  });

  afterEach(() => document.body.replaceChildren());

  describe("SlopCheckController", () => {
    describe("checkNote()", () => {
      it("opens the panel with the note's score and underlines what it found", async () => {
        const { broca, pane, panel, revealPanel } = await openCheck();
        expect(revealPanel).toHaveBeenCalledTimes(1);
        expect(panel()).toMatchObject({ kind: "open", note: "Meeting", state: { kind: "ready" } });
        expect(pane.marked()).toEqual(["That is the point", "Trust is the real product"]);
        expect(broca).toHaveBeenCalledTimes(1);
      });

      it(`sends nothing before the first check on a device is confirmed in the panel (${ISSUE})`, async () => {
        const { broca, controller, openPane, panel, stored } = setUp({ accepted: false });
        const pane = openPane(fileAt("Meeting.md"));
        await act(async () => controller.checkNote(pane.view));
        expect(panel()).toEqual({ kind: "start" });
        expect(broca).not.toHaveBeenCalled();
        await act(async () => controller.checkShownNote());
        expect(pane.marked()).toHaveLength(2);
        expect(stored.get(ACCEPTED_KEY)).toBe(true);
      });

      it(`opens the panel but sends nothing without a Supporter license (${ISSUE})`, async () => {
        const { broca, controller, openPane, revealPanel } = setUp();
        jest.mocked(ensureSlopCheck).mockResolvedValue(false);
        await act(async () => controller.checkNote(openPane(fileAt("Meeting.md")).view));
        expect(revealPanel).toHaveBeenCalledTimes(1);
        expect(broca).not.toHaveBeenCalled();
      });

      it(`waits for a second click before it checks a book-length note (${ISSUE})`, async () => {
        const { asked, broca, controller, openPane, panel } = setUp();
        const text = Array.from({ length: 2001 }, (_, i) => `The room holds ${i} chairs.`);
        const pane = openPane(fileAt("Book.md"), text.join(" "));
        await act(async () => controller.checkNote(pane.view));
        expect(panel()).toEqual({ kind: "start", longNote: 2001 });
        expect(broca).not.toHaveBeenCalled();
        await act(async () => controller.checkShownNote());
        await waitFor(() =>
          expect(panel()).toMatchObject({ kind: "open", state: { kind: "ready" } })
        );
        expect(asked().flat()).toHaveLength(2001);
      });

      it("shows the same check in every pane of the note, including one opened later", async () => {
        const { broca, file, openPane, pane, trigger } = await openCheck();
        const second = openPane(file);
        await act(async () => trigger("layout-change"));
        expect(second.marked()).toEqual(pane.marked());
        expect(broca).toHaveBeenCalledTimes(1);
      });
    });

    describe("stopShownNote()", () => {
      it("takes everything off the note, and checking it again costs no request", async () => {
        const { broca, controller, pane, panel } = await openCheck();
        await act(async () => controller.stopShownNote());
        expect(panel()).toEqual({ kind: "start" });
        expect(pane.marked()).toEqual([]);
        await act(async () => controller.checkNote(pane.view));
        expect(pane.marked()).toHaveLength(2);
        expect(broca).toHaveBeenCalledTimes(1);
      });
    });

    describe("getPanel()", () => {
      it("follows the note in front and keeps showing it while a panel has the focus", async () => {
        const { activate, openPane, panel, pane } = await openCheck();
        const other = openPane(fileAt("Other.md"));
        await activate(other.view);
        expect(panel()).toEqual({ kind: "start" });
        await activate(pane.view);
        await activate(null);
        expect(panel()).toMatchObject({ kind: "open", note: "Meeting" });
      });

      it("asks for a note once the last one is closed", async () => {
        const { activate, leaves, panel } = await openCheck();
        leaves.length = 0;
        await activate(null);
        expect(panel()).toEqual({ kind: "noNote" });
      });
    });

    describe("subscribe()", () => {
      it("tells the panel about changes until it leaves", async () => {
        const { controller, pane } = await openCheck();
        const listener = jest.fn();
        const leave = controller.subscribe(listener);
        await act(async () => controller.stopShownNote());
        expect(listener).toHaveBeenCalled();
        leave();
        listener.mockClear();
        await act(async () => controller.checkNote(pane.view));
        expect(listener).not.toHaveBeenCalled();
      });
    });

    describe("toggleMark()", () => {
      it("highlights the row's sentence in the note, and takes it back on the second click", async () => {
        const { controller, pane, panel } = await openCheck();
        const [, mark] = reading({ controller }).marks;
        await act(async () => controller.toggleMark(mark));
        expect(pane.opened()).toBe("Trust is the real product");
        expect(panel()).toMatchObject({ openedId: mark.id });
        expect(card()).toBeNull();
        await act(async () => controller.toggleMark(mark));
        expect(pane.opened()).toBeUndefined();
      });
    });

    describe("dismiss()", () => {
      it("takes the mark off the note and lowers the score", async () => {
        const { controller, pane } = await openCheck();
        const { marks, score } = reading({ controller });
        await act(async () => controller.dismiss(marks[0]));
        expect(pane.marked()).toEqual(["Trust is the real product"]);
        expect(reading({ controller }).score).toBeLessThan(score);
      });
    });

    describe("restoreDismissed()", () => {
      it("puts dismissed marks back in the note", async () => {
        const { controller, pane } = await openCheck();
        await act(async () => controller.dismiss(reading({ controller }).marks[0]));
        await act(async () => controller.restoreDismissed());
        expect(pane.marked()).toHaveLength(2);
      });
    });

    describe("retry()", () => {
      it("asks again after a check that failed", async () => {
        const { broca, controller, openPane, panel } = setUp();
        const pane = openPane(fileAt("Meeting.md"));
        broca.mockRejectedValueOnce(
          Object.assign(new Error("Invalid license key"), { name: "FORBIDDEN" })
        );
        await act(async () => controller.checkNote(pane.view));
        expect(panel()).toMatchObject({ state: { kind: "failed", failure: "license" } });
        await act(async () => controller.retry());
        expect(pane.marked()).toHaveLength(2);
      });
    });

    describe("readChecked()", () => {
      it(`gives an agent the saved text and its marks, so the agent's own edit counts at once (${ISSUE})`, async () => {
        const { controller, file, texts } = await openCheck();
        const edited = NOTE.replace(
          "Trust is the real product.",
          "Lunch comes with the ticket because the kitchen is open again."
        );
        texts.set(file, edited);
        const note = await act(async () => controller.readChecked("Meeting.md"));
        expect(note).toMatchObject({ path: "Meeting.md", markdown: edited });
        expect(note?.state).toMatchObject({ kind: "ready", reading: { marks: [{ from: 24 }] } });
      });

      it("reads the note in the panel when the agent names none, and says which mark is open", async () => {
        const { controller } = await openCheck();
        const [mark] = reading({ controller }).marks;
        await act(async () => controller.toggleMark(mark));
        const note = await act(async () => controller.readChecked());
        expect(note).toMatchObject({ path: "Meeting.md", openedId: mark.id });
      });

      it(`never lets an agent send a note whose check is off (${ISSUE})`, async () => {
        const { broca, controller, openPane } = setUp();
        openPane(fileAt("Diary.md"));
        await expect(controller.readChecked("Diary.md")).resolves.toBeNull();
        await expect(controller.readChecked("Missing.md")).resolves.toBeNull();
        expect(broca).not.toHaveBeenCalled();
      });

      it(`sends nothing when the user stops the check while the agent waits for the file (${ISSUE})`, async () => {
        const { broca, controller, file, texts } = await openCheck();
        texts.set(file, `${NOTE} Time is the gift.`);
        const reading = controller.readChecked("Meeting.md");
        await act(async () => controller.stopShownNote());
        await expect(reading).resolves.toBeNull();
        expect(broca).toHaveBeenCalledTimes(1);
      });
    });

    describe("checkedPaths()", () => {
      it("lists the notes whose check is on", async () => {
        const { controller } = await openCheck();
        expect(controller.checkedPaths()).toEqual(["Meeting.md"]);
        await act(async () => controller.stopShownNote());
        expect(controller.checkedPaths()).toEqual([]);
      });
    });

    describe("start()", () => {
      it(`adds the panel to the right sidebar once, and never again after it was closed (${ISSUE})`, () => {
        const first = setUp({ panel: "" });
        expect(first.setViewState).toHaveBeenCalledWith({
          type: NOTE_COMPANION_VIEWTYPE,
          active: false,
        });
        expect(setUp({ panel: "added" }).setViewState).not.toHaveBeenCalled();
      });

      it(`keeps a dot on the panel's icon until the panel is opened for the first time (${ISSUE})`, async () => {
        const { activate, classList, showPanel } = setUp({ panel: "" });
        const hasDot = () => classList.contains("copilot-note-companion-unopened");
        await activate(null);
        expect(hasDot()).toBe(true);
        showPanel(true);
        await activate(null);
        expect(hasDot()).toBe(false);
        showPanel(false);
        await activate(null);
        expect(hasDot()).toBe(false);
      });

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

      it("takes the marks off when the pane moves to another note and brings them back with the note", async () => {
        const { file, pane, trigger } = await openCheck();
        pane.view.file = fileAt("Other.md");
        await act(async () => trigger("file-open"));
        expect(pane.marked()).toEqual([]);
        pane.view.file = file;
        await act(async () => trigger("file-open"));
        expect(pane.marked()).toHaveLength(2);
      });

      it("offers the check in the note's own menu only", async () => {
        const { controller, openPane, trigger } = setUp();
        const file = fileAt("Meeting.md");
        const pane = openPane(file);
        const item = {
          setTitle: jest.fn().mockReturnThis(),
          setIcon: jest.fn().mockReturnThis(),
          onClick: jest.fn().mockReturnThis(),
        };
        const menu = {
          addItem: jest.fn((configure: (target: typeof item) => void) => configure(item)),
        };
        trigger("file-menu", menu, file, "file-explorer-context-menu", { view: pane.view });
        expect(menu.addItem).not.toHaveBeenCalled();
        trigger("file-menu", menu, file, "more-options", { view: pane.view });
        expect(item.setTitle).toHaveBeenCalledWith("Check for AI slop");
        await act(async () => (item.onClick.mock.calls[0] as [() => void])[0]());
        expect(reading({ controller }).marks).toHaveLength(2);
      });

      it("cleans up every pane when the plugin unloads", async () => {
        const { pane, unload } = await openCheck();
        await act(async () => unload());
        expect(pane.marked()).toEqual([]);
      });
    });
  });

  describe("SlopCheckPane", () => {
    const clickMark = (pane: { cm: EditorView }) => {
      jest.spyOn(pane.cm, "posAtCoords").mockReturnValue(NOTE.indexOf("That is") + 2);
      return act(async () => {
        fireEvent.click(pane.cm.contentDOM.querySelector(".copilot-slop-mark")!);
      });
    };

    describe("render()", () => {
      it("opens a clicked sentence in the panel while the panel is on screen", async () => {
        const { controller, pane, panel } = await openCheck();
        await clickMark(pane);
        expect(pane.opened()).toBe("That is the point");
        expect(panel()).toMatchObject({ openedId: reading({ controller }).marks[0].id });
        expect(card()).toBeNull();
      });

      it("explains a clicked sentence in a card beside it while the panel is out of sight", async () => {
        const { pane, showPanel } = await openCheck();
        showPanel(false);
        await clickMark(pane);
        expect(card()?.textContent).toContain("The line built to be quoted");
        await act(async () => {
          fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
        });
        expect(card()).toBeNull();
        expect(pane.marked()).toEqual(["Trust is the real product"]);
      });

      it(`explains it in a card when the panel is on screen in another window (${ISSUE})`, async () => {
        const { pane } = await openCheck();
        Object.defineProperty(pane.view.containerEl, "win", { value: {} });
        await clickMark(pane);
        expect(card()).not.toBeNull();
      });
    });

    describe("closeCard()", () => {
      it("closes the card as soon as the writer types", async () => {
        const { pane, showPanel } = await openCheck();
        showPanel(false);
        await clickMark(pane);
        expect(card()).not.toBeNull();
        await act(async () => pane.type(" More."));
        expect(card()).toBeNull();
      });
    });
  });
});
