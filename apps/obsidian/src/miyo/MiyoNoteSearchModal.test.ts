import { MiyoRequestError } from "@/miyo/MiyoClient";
import {
  MIYO_NOTE_SEARCH_NO_MATCHES,
  MIYO_NOTE_SEARCH_NOT_REGISTERED,
  MIYO_NOTE_SEARCH_PROMPT,
  MIYO_NOTE_SEARCH_UNAVAILABLE,
  MiyoNoteSearchModal,
} from "@/miyo/MiyoNoteSearchModal";
import { type App, TFile } from "obsidian";

jest.mock("@/logger", () => ({ logError: jest.fn() }));

function vaultFile(path: string): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  return new TFileConstructor(path);
}

interface Deferred {
  promise: Promise<readonly TFile[]>;
  resolve: (files: readonly TFile[]) => void;
  reject: (error: Error) => void;
}

function deferred(): Deferred {
  let resolve!: (files: readonly TFile[]) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<readonly TFile[]>((done, fail) => {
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
    describe("getSuggestions()", () => {
      it("returns Miyo's notes for the typed query", async () => {
        const note = vaultFile("Reading/Stoicism.md");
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
        const newest = vaultFile("Stoicism.md");

        const typedS = modal.getSuggestions("s");
        const typedSto = modal.getSuggestions("st");
        const typedStoic = modal.getSuggestions("stoic");
        expect(search).toHaveBeenCalledTimes(1);

        first.resolve([vaultFile("Stale.md")]);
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
        first.resolve([vaultFile("Stale.md")]);

        await expect(Promise.all([typed, cleared])).resolves.toEqual([[], []]);
        expect(modal.emptyStateText).toBe(MIYO_NOTE_SEARCH_PROMPT);
      });

      it("searches the newest query instead of showing an older query's failure (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
        const first = deferred();
        const note = vaultFile("Stoicism.md");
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
        const note = vaultFile("Note.md");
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
      it("shows the note's name with its vault path beneath", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn());
        const el = document.createElement("div");

        modal.renderSuggestion(vaultFile("Reading/Stoicism.md"), el);

        expect(el.querySelector(".suggestion-title")?.textContent).toBe("Stoicism");
        expect(el.querySelector(".suggestion-note")?.textContent).toBe("Reading/Stoicism.md");
      });
    });

    describe("onChooseSuggestion()", () => {
      it("opens the chosen note in the current tab", () => {
        const { app, getLeaf, openFile } = appWithLeaf();
        const note = vaultFile("Note.md");

        new MiyoNoteSearchModal(app, jest.fn()).onChooseSuggestion(
          note,
          new KeyboardEvent("keydown", { key: "Enter" })
        );

        expect(getLeaf).toHaveBeenCalledWith(false);
        expect(openFile).toHaveBeenCalledWith(note);
      });

      it("opens the chosen note in a new tab on Cmd or Ctrl", () => {
        const { app, getLeaf } = appWithLeaf();

        new MiyoNoteSearchModal(app, jest.fn()).onChooseSuggestion(
          vaultFile("Note.md"),
          new KeyboardEvent("keydown", { key: "Enter", metaKey: true })
        );

        expect(getLeaf).toHaveBeenCalledWith("tab");
      });
    });
  });
});
