import { MiyoRequestError } from "@/miyo/MiyoClient";
import {
  MIYO_NOTE_SEARCH_NO_MATCHES,
  MIYO_NOTE_SEARCH_NOT_REGISTERED,
  MIYO_NOTE_SEARCH_PROMPT,
  MIYO_NOTE_SEARCH_UNAVAILABLE,
  MiyoNoteSearchModal,
} from "@/miyo/MiyoNoteSearchModal";
import type { NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { type App, TFile } from "obsidian";

jest.mock("@/logger", () => ({ logError: jest.fn() }));

const DECEMBER_2_2026 = new Date(2026, 11, 2, 12).getTime();
const DECEMBER_2_2026_IN_SYSTEM_LOCALE = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
}).format(DECEMBER_2_2026);

function vaultFile(path: string): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  const file = new TFileConstructor(path);
  file.stat = { ctime: DECEMBER_2_2026, mtime: DECEMBER_2_2026, size: 1 };
  return file;
}

function match(path: string, miyoScore: number | null = 0.5, snippet: string | null = null) {
  return { file: vaultFile(path), miyoScore, snippet };
}

function renderedTexts(modal: MiyoNoteSearchModal, row: NoteMatch): string[] {
  const el = document.createElement("div");
  modal.renderSuggestion(row, el);
  return [...el.querySelectorAll("*")]
    .filter((node) => node.childElementCount === 0)
    .map((node) => node.textContent ?? "");
}

interface Deferred {
  promise: Promise<readonly NoteMatch[]>;
  resolve: (matches: readonly NoteMatch[]) => void;
  reject: (error: Error) => void;
}

function deferred(): Deferred {
  let resolve!: (matches: readonly NoteMatch[]) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<readonly NoteMatch[]>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function appWithLeaf() {
  const openFile = jest.fn().mockResolvedValue(undefined);
  const getLeaf = jest.fn(() => ({ openFile }));
  return { app: { workspace: { getLeaf } } as unknown as App, getLeaf, openFile };
}

describe("MiyoNoteSearchModal", () => {
  describe("MiyoNoteSearchModal", () => {
    describe("constructor()", () => {
      it("chooses the highlighted note on Cmd or Ctrl+Enter, so it opens in a new tab", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn());
        const modEnter = jest
          .mocked(modal.scope.register)
          .mock.calls.find(([modifiers, key]) => key === "Enter" && modifiers?.includes("Mod"));
        const evt = new KeyboardEvent("keydown", { key: "Enter", metaKey: true });

        expect(modEnter?.[2](evt, { modifiers: "Meta", key: "Enter", vkey: "Enter" })).toBe(false);
        expect(modal.selectActiveSuggestion).toHaveBeenCalledWith(evt);
      });
    });

    describe("getSuggestions()", () => {
      it("returns Miyo's notes for the typed query", async () => {
        const note = match("Reading/Stoicism.md");
        const search = jest.fn().mockResolvedValue([note]);
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search);

        await expect(modal.getSuggestions("  how to stay calm ")).resolves.toEqual([note]);
        expect(search).toHaveBeenCalledWith("how to stay calm");
      });

      it("prompts for a query without calling Miyo while the search box is empty", () => {
        const search = jest.fn();
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search);

        expect(modal.getSuggestions("   ")).toEqual([]);
        expect(modal.emptyStateText).toBe(MIYO_NOTE_SEARCH_PROMPT);
        expect(search).not.toHaveBeenCalled();
      });

      it("says no notes matched when Miyo finds nothing", async () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn().mockResolvedValue([]));

        await expect(modal.getSuggestions("query")).resolves.toEqual([]);
        expect(modal.emptyStateText).toBe(MIYO_NOTE_SEARCH_NO_MATCHES);
      });

      it("runs one search at a time and gives every keystroke the newest query's notes (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
        const first = deferred();
        const latest = deferred();
        let markNewestSearched!: () => void;
        const newestSearched = new Promise<void>((done) => {
          markNewestSearched = done;
        });
        const search = jest
          .fn()
          .mockReturnValueOnce(first.promise)
          .mockImplementationOnce(() => {
            markNewestSearched();
            return latest.promise;
          });
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search);
        const newest = match("Stoicism.md");

        const typedS = modal.getSuggestions("s");
        const typedSto = modal.getSuggestions("st");
        const typedStoic = modal.getSuggestions("stoic");
        expect(search).toHaveBeenCalledTimes(1);

        first.resolve([match("Stale.md")]);
        await newestSearched;
        expect(search).toHaveBeenLastCalledWith("stoic");
        latest.resolve([newest]);

        await expect(Promise.all([typedS, typedSto, typedStoic])).resolves.toEqual([
          [newest],
          [newest],
          [newest],
        ]);
        expect(search).toHaveBeenCalledTimes(2);
      });

      it("shows the prompt instead of stale notes when the box is cleared during a search (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
        const first = deferred();
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockReturnValue(first.promise)
        );

        const typed = modal.getSuggestions("stoic");
        const cleared = modal.getSuggestions("");
        first.resolve([match("Stale.md")]);

        await expect(Promise.all([typed, cleared])).resolves.toEqual([[], []]);
        expect(modal.emptyStateText).toBe(MIYO_NOTE_SEARCH_PROMPT);
      });

      it("searches the newest query instead of showing an older query's failure (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
        const first = deferred();
        const note = match("Stoicism.md");
        const search = jest.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce([note]);
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search);

        const typed = modal.getSuggestions("s");
        const typedStoic = modal.getSuggestions("stoic");
        first.reject(new Error("timed out"));

        await expect(Promise.all([typed, typedStoic])).resolves.toEqual([[note], [note]]);
        expect(search).toHaveBeenLastCalledWith("stoic");
        expect(modal.emptyStateText).toBe(MIYO_NOTE_SEARCH_NO_MATCHES);
      });

      it("shows the prompt instead of an error when the box is cleared during a failing search (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
        const first = deferred();
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockReturnValue(first.promise)
        );

        const typed = modal.getSuggestions("stoic");
        const cleared = modal.getSuggestions("");
        first.reject(new Error("timed out"));

        await expect(Promise.all([typed, cleared])).resolves.toEqual([[], []]);
        expect(modal.emptyStateText).toBe(MIYO_NOTE_SEARCH_PROMPT);
      });

      it.each([
        [new MiyoRequestError(404, "Folder not registered"), MIYO_NOTE_SEARCH_NOT_REGISTERED],
        [new Error("connection refused"), MIYO_NOTE_SEARCH_UNAVAILABLE],
      ])(
        "explains a failed search instead of reporting no matches (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)",
        async (error, message) => {
          const modal = new MiyoNoteSearchModal(
            appWithLeaf().app,
            jest.fn().mockRejectedValue(error)
          );

          await expect(modal.getSuggestions("query")).resolves.toEqual([]);
          expect(modal.emptyStateText).toBe(message);
        }
      );

      it("searches again after a failed search", async () => {
        const note = match("Note.md");
        const search = jest
          .fn()
          .mockRejectedValueOnce(new Error("connection refused"))
          .mockResolvedValueOnce([note]);
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search);

        await modal.getSuggestions("query");

        await expect(modal.getSuggestions("query")).resolves.toEqual([note]);
      });
    });

    describe("renderSuggestion()", () => {
      it("shows the note's name, folder, Miyo snippet, type, modified date, and Miyo score to two decimals", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn());

        expect(
          renderedTexts(
            modal,
            match("Reading/Philosophy/Stoicism.pdf", 0.5345, "…the obstacle is the way")
          )
        ).toEqual([
          "Stoicism",
          "Reading/Philosophy",
          "…the obstacle is the way",
          "PDF",
          DECEMBER_2_2026_IN_SYSTEM_LOCALE,
          "0.53",
        ]);
      });

      it("labels the score with its name and value for its tooltip and screen readers", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn());
        const el = document.createElement("div");

        modal.renderSuggestion(match("Stoicism.md", 0.5345), el);

        expect(el.querySelector("[aria-label]")?.getAttribute("aria-label")).toBe(
          "Miyo score 0.53"
        );
      });

      it("shows no snippet or score for a note matched only by its file name (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn());

        expect(renderedTexts(modal, match("CRM/Kowalczyk CRM.md", null, null))).toEqual([
          "Kowalczyk CRM",
          "CRM",
          "MD",
          DECEMBER_2_2026_IN_SYSTEM_LOCALE,
        ]);
      });

      it("shows no folder line for a note at the vault root", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn());

        expect(renderedTexts(modal, match("Inbox.md", 0.25, null))).toEqual([
          "Inbox",
          "MD",
          DECEMBER_2_2026_IN_SYSTEM_LOCALE,
          "0.25",
        ]);
      });
    });

    describe("onChooseSuggestion()", () => {
      it("opens the chosen note in the current tab", () => {
        const { app, getLeaf, openFile } = appWithLeaf();
        const note = match("Note.md");

        new MiyoNoteSearchModal(app, jest.fn()).onChooseSuggestion(
          note,
          new KeyboardEvent("keydown", { key: "Enter" })
        );

        expect(getLeaf).toHaveBeenCalledWith(false);
        expect(openFile).toHaveBeenCalledWith(note.file);
      });

      it("opens the chosen note in a new tab on Cmd or Ctrl", () => {
        const { app, getLeaf } = appWithLeaf();

        new MiyoNoteSearchModal(app, jest.fn()).onChooseSuggestion(
          match("Note.md"),
          new KeyboardEvent("keydown", { key: "Enter", metaKey: true })
        );

        expect(getLeaf).toHaveBeenCalledWith("tab");
      });
    });
  });
});
