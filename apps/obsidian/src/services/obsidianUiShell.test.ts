import { logError } from "@/logger";
import { createObsidianUiShell } from "@/services/obsidianUiShell";
import { openWithSystemDefault } from "@/utils/openWithSystemDefault";
import { __resetVaultBaseCache } from "@/utils/vaultPath";
import { waitFor } from "@testing-library/react";
import {
  FileSystemAdapter,
  Keymap,
  MarkdownView,
  Notice,
  Platform,
  TFile,
  type App,
} from "obsidian";

jest.mock("@/logger");
jest.mock("@/utils/openWithSystemDefault", () => ({ openWithSystemDefault: jest.fn() }));
jest.mock("obsidian", () => ({
  ...jest.requireActual<object>("obsidian"),
  MarkdownView: class MarkdownView {},
}));

const platform = Platform as { isMobile: boolean; isMacOS: boolean };
const VAULT = "/Users/me/vault";

interface TestLeaf {
  getRoot: () => unknown;
  getViewState: () => { state: { file?: string } };
  loadIfDeferred: jest.Mock;
  openFile: jest.Mock;
}

function leafShowing(file?: string): TestLeaf {
  return {
    getRoot: () => "main area",
    getViewState: () => ({ state: file ? { file } : {} }),
    loadIfDeferred: jest.fn().mockResolvedValue(undefined),
    openFile: jest.fn().mockResolvedValue(undefined),
  };
}

function vaultApp(paths: string[] = [], openLeaves: TestLeaf[] = []) {
  const files = paths.map((path) => Object.assign(new TFile(), { path }));
  const newLeaf = leafShowing();
  const app = {
    workspace: {
      leftSplit: "left sidebar",
      rightSplit: "right sidebar",
      iterateAllLeaves: (callback: (leaf: TestLeaf) => void) => openLeaves.forEach(callback),
      getLeaf: jest.fn(() => newLeaf),
      revealLeaf: jest.fn(),
      setActiveLeaf: jest.fn(),
      openLinkText: jest.fn().mockResolvedValue(undefined),
    },
    metadataCache: {
      getFirstLinkpathDest: (linkpath: string) => files.find((file) => file.path === linkpath),
    },
    vault: {
      adapter: new (FileSystemAdapter as unknown as new (base: string) => FileSystemAdapter)(VAULT),
      getAbstractFileByPath: (path: string) => files.find((file) => file.path === path) ?? null,
    },
  };
  return { app, shell: createObsidianUiShell(app as unknown as App), files, newLeaf };
}

function editorApp(view: unknown) {
  const leaf = { view };
  const app = {
    workspace: { getMostRecentLeaf: jest.fn(() => leaf), getLeaf: jest.fn(() => leaf) },
  };
  return createObsidianUiShell(app as unknown as App);
}

function markdownEditor(selection: string) {
  const cursor = { from: { line: 2, ch: 0 }, to: { line: 2, ch: 4 } };
  const editor = {
    getSelection: () => selection,
    getCursor: (which: "from" | "to") => cursor[which],
    replaceRange: jest.fn(),
    setSelection: jest.fn(),
    focus: jest.fn(),
  };
  return {
    view: Object.assign(new (MarkdownView as unknown as new () => object)(), { editor }),
    editor,
    cursor,
  };
}

describe("obsidianUiShell", () => {
  afterEach(() => {
    platform.isMobile = false;
    platform.isMacOS = false;
    __resetVaultBaseCache();
    jest.clearAllMocks();
  });

  describe("createObsidianUiShell()", () => {
    describe("platform", () => {
      it("reports Obsidian's phone and macOS facts", () => {
        platform.isMobile = true;
        platform.isMacOS = true;

        expect(vaultApp().shell.platform).toEqual({ isMobile: true, isMacOS: true });
      });

      it("reads Obsidian's platform when a fact is asked for, not when the shell is made", () => {
        const { shell } = vaultApp();
        const facts = shell.platform;
        expect(facts.isMobile).toBe(false);

        platform.isMobile = true;

        expect(facts.isMobile).toBe(true);
        expect(shell.platform).toBe(facts);
      });
    });

    describe("notify()", () => {
      it("shows an Obsidian notice with the message for the given duration", () => {
        vaultApp().shell.notify("Copied to clipboard", 2000);

        expect(Notice).toHaveBeenCalledTimes(1);
        expect(Notice).toHaveBeenCalledWith("Copied to clipboard", 2000);
      });

      it("leaves the duration to Obsidian's default when none is given", () => {
        vaultApp().shell.notify("Chat archived");

        expect(Notice).toHaveBeenCalledWith("Chat archived", undefined);
      });
    });

    describe("openNote()", () => {
      it("opens the note in a new tab when no tab shows it yet", () => {
        const { shell, app, files, newLeaf } = vaultApp(["notes/C# tips.md"]);

        shell.openNote("notes/C# tips.md");

        expect(app.workspace.getLeaf).toHaveBeenCalledWith("tab");
        expect(newLeaf.openFile).toHaveBeenCalledWith(files[0]);
      });

      it("focuses the tab already showing the note instead of opening a duplicate", async () => {
        const showing = leafShowing("notes/today.md");
        const { shell, app } = vaultApp(["notes/today.md"], [showing]);

        shell.openNote("notes/today.md");

        await waitFor(() =>
          expect(app.workspace.setActiveLeaf).toHaveBeenCalledWith(showing, { focus: true })
        );
        expect(app.workspace.getLeaf).not.toHaveBeenCalled();
      });

      it("opens the note in the pane the click asked for, even when a tab already shows it", () => {
        const { shell, app } = vaultApp(["notes/today.md"], [leafShowing("notes/today.md")]);

        shell.openNote("notes/today.md", { pane: "split" });

        expect(app.workspace.getLeaf).toHaveBeenCalledWith("split");
        expect(app.workspace.setActiveLeaf).not.toHaveBeenCalled();
      });

      it("tells the user the note is gone instead of creating an empty one when the file moved after the turn https://github.com/Brevilabs/obsidian-copilot-private/issues/348", () => {
        const { shell, app } = vaultApp();

        shell.openNote("notes/diff-demo/alpha.md");

        expect(Notice).toHaveBeenCalledWith("notes/diff-demo/alpha.md no longer exists.");
        expect(app.workspace.getLeaf).not.toHaveBeenCalled();
        expect(app.workspace.openLinkText).not.toHaveBeenCalled();
      });

      it("logs the failure when Obsidian cannot open the note", async () => {
        const { shell, newLeaf } = vaultApp(["notes/today.md"]);
        const failure = new Error("view failed to load");
        newLeaf.openFile.mockRejectedValue(failure);

        shell.openNote("notes/today.md");

        await waitFor(() =>
          expect(logError).toHaveBeenCalledWith("[UiShell] failed to open the note", failure)
        );
      });
    });

    describe("openPath()", () => {
      it("opens a vault path the way a link to it opens, in a new tab by default", () => {
        const { shell, app } = vaultApp(["notes/today.md"]);

        shell.openPath("notes/today.md");

        expect(app.workspace.openLinkText).toHaveBeenCalledWith("notes/today.md", "", "tab");
      });

      it("opens an absolute path inside the vault as its vault path, in the pane the click asked for", () => {
        const { shell, app } = vaultApp(["notes/today.md"]);

        shell.openPath(`${VAULT}/notes/today.md`, { pane: "window" });

        expect(app.workspace.openLinkText).toHaveBeenCalledWith("notes/today.md", "", "window");
      });

      it("hands a file outside the vault to the system's default app", () => {
        const { shell, app } = vaultApp();

        shell.openPath("/Users/me/Downloads/report.pdf");

        expect(openWithSystemDefault).toHaveBeenCalledWith("/Users/me/Downloads/report.pdf");
        expect(app.workspace.openLinkText).not.toHaveBeenCalled();
      });

      it("leaves a vault path with no file to Obsidian's link handling, as a link to it would", () => {
        const { shell, app } = vaultApp();

        shell.openPath("notes/missing.md");

        expect(app.workspace.openLinkText).toHaveBeenCalledWith("notes/missing.md", "", "tab");
        expect(Notice).not.toHaveBeenCalled();
      });
    });

    describe("insertAtCursor()", () => {
      it("inserts the text after the cursor of the open note and confirms it", async () => {
        const { view, editor, cursor } = markdownEditor("");

        editorApp(view).insertAtCursor("The reply");

        await waitFor(() =>
          expect(Notice).toHaveBeenCalledWith("Message inserted into the active note.")
        );
        expect(editor.replaceRange).toHaveBeenCalledWith("The reply", cursor.to, cursor.to);
        expect(editor.focus).toHaveBeenCalled();
      });

      it("replaces the selected text of the open note", async () => {
        const { view, editor, cursor } = markdownEditor("old");

        editorApp(view).insertAtCursor("The reply");

        await waitFor(() => expect(editor.replaceRange).toHaveBeenCalled());
        expect(editor.replaceRange).toHaveBeenCalledWith("The reply", cursor.from, cursor.to);
      });

      it("does nothing, with no notice, when no note editor is open", () => {
        editorApp({}).insertAtCursor("The reply");

        expect(Notice).not.toHaveBeenCalled();
      });
    });

    describe("paneForClick()", () => {
      it("answers with Obsidian's Keymap.isModEvent for a mouse click carrying the same button and keys", () => {
        const isModEvent = jest.spyOn(Keymap, "isModEvent").mockReturnValue("split");

        const pane = vaultApp().shell.paneForClick({
          button: 0,
          metaKey: true,
          ctrlKey: false,
          altKey: true,
          shiftKey: false,
        });

        expect(pane).toBe("split");
        const click = isModEvent.mock.calls[0][0] as MouseEvent;
        expect(click).toBeInstanceOf(MouseEvent);
        const { type, button, metaKey, ctrlKey, altKey, shiftKey } = click;
        expect({ type, button, metaKey, ctrlKey, altKey, shiftKey }).toEqual({
          type: "click",
          button: 0,
          metaKey: true,
          ctrlKey: false,
          altKey: true,
          shiftKey: false,
        });
        isModEvent.mockRestore();
      });
    });
  });
});
