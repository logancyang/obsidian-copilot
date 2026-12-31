jest.mock("obsidian", () => ({
  MarkdownView: class MarkdownView {},
  TFile: class TFile {},
}));

import { registerNoteHeaderAction } from "@/editor/registerNoteHeaderAction";
import { MarkdownView, TFile, type App, type Component, type WorkspaceLeaf } from "obsidian";

interface NoteView extends MarkdownView {
  addAction: jest.Mock;
  file: TFile;
}

function noteView(path: string): NoteView {
  const view = Object.create(MarkdownView.prototype) as NoteView;
  const header = document.createElement("div");
  view.file = Object.assign(new TFile(), { path });
  view.addAction = jest.fn((icon: string, title: string, callback: () => void) => {
    const button = document.createElement("button");
    button.setAttribute("aria-label", title);
    button.dataset.icon = icon;
    button.addEventListener("click", callback);
    header.append(button);
    document.body.append(header);
    return button;
  });
  return view;
}

function fixture(views: NoteView[]) {
  const listeners = new Map<string, () => void>();
  let layoutReady: () => void = () => undefined;
  let cleanup: () => void = () => undefined;
  const onClick = jest.fn();
  const workspace = {
    getLeavesOfType: jest.fn(() => views.map((view) => ({ view }) as unknown as WorkspaceLeaf)),
    onLayoutReady: jest.fn((callback: () => void) => {
      layoutReady = callback;
    }),
    on: jest.fn((event: string, callback: () => void) => {
      listeners.set(event, callback);
      return {};
    }),
  };
  const app = { workspace } as unknown as App;
  const component = {
    registerEvent: jest.fn(),
    register: jest.fn((callback: () => void) => {
      cleanup = callback;
    }),
  } as unknown as Component;
  return {
    app,
    component,
    workspace,
    listeners,
    layoutReady: () => layoutReady(),
    cleanup: () => cleanup(),
    onClick,
  };
}

describe("registerNoteHeaderAction", () => {
  describe("registerNoteHeaderAction()", () => {
    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 adds the button to every open note and passes on the clicked view's current note", () => {
      const research = noteView("Research.md");
      const journal = noteView("Journal.md");
      const { app, component, layoutReady, onClick } = fixture([research, journal]);

      registerNoteHeaderAction(app, component, {
        icon: "bot",
        title: "Ask about this note",
        className: "ask",
        onClick,
      });
      layoutReady();
      const button = research.addAction.mock.results[0].value as HTMLButtonElement;
      expect(button.dataset.icon).toBe("bot");
      expect(button.getAttribute("aria-label")).toBe("Ask about this note");
      expect(button.className).toBe("ask");

      research.file = Object.assign(new TFile(), { path: "Reused tab.md" });
      button.click();
      expect(onClick).toHaveBeenCalledWith(research.file, research);
      expect(journal.addAction).toHaveBeenCalledTimes(1);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 adds an action once per note leaf, including leaves opened later, and removes them on unload", () => {
      const first = noteView("First.md");
      const views = [first];
      const { app, component, layoutReady, listeners, cleanup, onClick } = fixture(views);

      registerNoteHeaderAction(app, component, { icon: "bot", title: "Ask", onClick });
      layoutReady();
      listeners.get("layout-change")!();
      expect(first.addAction).toHaveBeenCalledTimes(1);

      const second = noteView("Second.md");
      views.push(second);
      listeners.get("layout-change")!();
      expect(second.addAction).toHaveBeenCalledTimes(1);

      cleanup();
      expect((first.addAction.mock.results[0].value as HTMLElement).isConnected).toBe(false);
      expect((second.addAction.mock.results[0].value as HTMLElement).isConnected).toBe(false);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 does nothing when the clicked view has no note", () => {
      const view = noteView("Research.md");
      const { app, component, layoutReady, onClick } = fixture([view]);

      registerNoteHeaderAction(app, component, { icon: "bot", title: "Ask", onClick });
      layoutReady();
      Object.assign(view, { file: null });
      (view.addAction.mock.results[0].value as HTMLButtonElement).click();

      expect(onClick).not.toHaveBeenCalled();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1185 shows a button only while it is offered, and follows a change when told to look again", () => {
      const view = noteView("Research.md");
      const { app, component, layoutReady, onClick } = fixture([view]);
      let isOffered = false;

      const sync = registerNoteHeaderAction(app, component, {
        icon: "bot",
        title: "Ask",
        isOffered: () => isOffered,
        onClick,
      });
      layoutReady();
      expect(view.addAction).not.toHaveBeenCalled();
      isOffered = true;
      sync();
      const button = view.addAction.mock.results[0].value as HTMLElement;
      expect(button.isConnected).toBe(true);
      isOffered = false;
      sync();
      expect(button.isConnected).toBe(false);
    });
  });
});
