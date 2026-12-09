import { logInfo } from "@/logger";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import {
  AI_BOOST_SETTLE_MS,
  MIYO_NOTE_SEARCH_NO_MATCHES,
  MIYO_NOTE_SEARCH_NOT_REGISTERED,
  MIYO_NOTE_SEARCH_PROMPT,
  MIYO_NOTE_SEARCH_UNAVAILABLE,
  MiyoNoteSearchModal,
  type NoteBooster,
} from "@/miyo/MiyoNoteSearchModal";
import type { NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { type App, TFile } from "obsidian";

jest.mock("@/logger", () => ({ logError: jest.fn(), logInfo: jest.fn() }));

function vaultFile(path: string): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  return new TFileConstructor(path);
}

function match(path: string, snippet: string | null = null): NoteMatch {
  return { file: vaultFile(path), miyoScore: null, snippet };
}

function renderRow(modal: MiyoNoteSearchModal, row: NoteMatch): HTMLElement {
  const el = document.createElement("div");
  modal.renderSuggestion(row, el);
  return el;
}

function renderedLines(modal: MiyoNoteSearchModal, row: NoteMatch): string[][] {
  const lines = renderRow(modal, row).querySelectorAll(".suggestion-content > *");
  return [...lines].map((line) =>
    line.childElementCount === 0
      ? [line.textContent ?? ""]
      : [...line.children].map((part) => part.textContent ?? "")
  );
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

function idleBooster(): NoteBooster {
  return { rerank: jest.fn().mockResolvedValue(null), cancel: jest.fn(), logOpened: jest.fn() };
}

function boosterAnswering(...rankings: Array<Promise<readonly NoteMatch[] | null>>) {
  const rerank = jest.fn();
  rankings.forEach((ranking) => rerank.mockReturnValueOnce(ranking));
  return { rerank, cancel: jest.fn(), logOpened: jest.fn() };
}

function deferredRanking() {
  let resolve!: (rows: readonly NoteMatch[] | null) => void;
  const promise = new Promise<readonly NoteMatch[] | null>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function appWithLeaf() {
  const openFile = jest.fn().mockResolvedValue(undefined);
  const getLeaf = jest.fn(() => ({ openFile }));
  return { app: { workspace: { getLeaf } } as unknown as App, getLeaf, openFile };
}

describe("MiyoNoteSearchModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  describe("MiyoNoteSearchModal", () => {
    describe("constructor()", () => {
      it("chooses the highlighted note on Cmd or Ctrl+Enter, so it opens in a new tab", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());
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
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search, idleBooster());

        const shown = modal.getSuggestions("  how to stay calm ");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        await expect(shown).resolves.toEqual([note]);
        expect(search).toHaveBeenCalledWith("how to stay calm");
      });

      it("prompts for a query without calling Miyo while the search box is empty", () => {
        const search = jest.fn();
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search, idleBooster());

        expect(modal.getSuggestions("   ")).toEqual([]);
        expect(modal.emptyStateText).toBe(MIYO_NOTE_SEARCH_PROMPT);
        expect(search).not.toHaveBeenCalled();
      });

      it("says no notes matched at once, with no AI boost, when Miyo finds nothing", async () => {
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue([]),
          idleBooster()
        );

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
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search, idleBooster());
        const newest = match("Stoicism.md");

        const typedS = modal.getSuggestions("s");
        const typedSto = modal.getSuggestions("st");
        const typedStoic = modal.getSuggestions("stoic");
        expect(search).toHaveBeenCalledTimes(1);

        first.resolve([match("Stale.md")]);
        await newestSearched;
        expect(search).toHaveBeenLastCalledWith("stoic");
        latest.resolve([newest]);
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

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
          jest.fn().mockReturnValue(first.promise),
          idleBooster()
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
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search, idleBooster());

        const typed = modal.getSuggestions("s");
        const typedStoic = modal.getSuggestions("stoic");
        first.reject(new Error("timed out"));
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        await expect(Promise.all([typed, typedStoic])).resolves.toEqual([[note], [note]]);
        expect(search).toHaveBeenLastCalledWith("stoic");
        expect(modal.emptyStateText).toBe(MIYO_NOTE_SEARCH_NO_MATCHES);
      });

      it("shows the prompt instead of an error when the box is cleared during a failing search (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
        const first = deferred();
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockReturnValue(first.promise),
          idleBooster()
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
            jest.fn().mockRejectedValue(error),
            idleBooster()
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
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search, idleBooster());

        await modal.getSuggestions("query");
        const retried = modal.getSuggestions("query");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        await expect(retried).resolves.toEqual([note]);
      });

      it(`keeps the previous list on screen and marks the dialog busy until the new query's list is ready, then shows it once in AI boost's order ${AI_BOOST_SETTLE_MS} ms after the typing settles (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)`, async () => {
        const miyo = [match("Freight renewal.md"), match("Meeting notes.md")];
        const boosted = [
          { ...miyo[1], aiScore: 0.84 },
          { ...miyo[0], aiScore: 0.31 },
        ];
        const booster = boosterAnswering(Promise.resolve(boosted));
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue(miyo),
          booster
        );
        let shown: NoteMatch[] | undefined;

        void Promise.resolve(modal.getSuggestions(" meeting ")).then((rows) => (shown = rows));
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS - 1);
        expect(shown).toBeUndefined();
        expect(modal.modalEl.getAttribute("aria-busy")).toBe("true");
        expect(booster.rerank).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(1);

        expect(booster.rerank).toHaveBeenCalledWith("meeting", miyo);
        expect(shown).toEqual(boosted);
        expect(modal.modalEl.getAttribute("aria-busy")).toBe("false");
      });

      it(`asks AI boost ${AI_BOOST_SETTLE_MS} ms after the search started, not ${AI_BOOST_SETTLE_MS} ms after Miyo answered, so Miyo's time does not add to the wait (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)`, async () => {
        const miyo = deferred();
        const booster = idleBooster();
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, () => miyo.promise, booster);

        void modal.getSuggestions("meeting");
        await jest.advanceTimersByTimeAsync(300);
        miyo.resolve([match("Meeting notes.md")]);
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS - 300);

        expect(booster.rerank).toHaveBeenCalledTimes(1);
      });

      it("shows Miyo's order at once when AI boost gives no ranking after a timeout or an error (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const miyo = [match("A.md"), match("B.md")];
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue(miyo),
          boosterAnswering(Promise.resolve(null))
        );

        const shown = modal.getSuggestions("notes");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        await expect(shown).resolves.toEqual(miyo);
        expect(modal.modalEl.getAttribute("aria-busy")).toBe("false");
      });

      it("shows a query shorter than 3 characters as soon as Miyo answers, with no AI boost", async () => {
        const booster = idleBooster();
        const notes = [match("AB testing.md")];
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue(notes),
          booster
        );

        await expect(modal.getSuggestions("ab")).resolves.toEqual(notes);

        expect(jest.getTimerCount()).toBe(0);
        expect(booster.rerank).not.toHaveBeenCalled();
        expect(modal.modalEl.getAttribute("aria-busy")).toBe("false");
      });

      it("searches a query typed while AI boost runs without waiting for the older ranking, and never shows it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const stale = deferredRanking();
        const newer = [match("Newer.md")];
        const booster = boosterAnswering(stale.promise, Promise.resolve(null));
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest
            .fn()
            .mockResolvedValueOnce([match("Older.md")])
            .mockResolvedValueOnce(newer),
          booster
        );
        const older = modal.getSuggestions("older");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        const newest = modal.getSuggestions("newer");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        await expect(Promise.all([older, newest])).resolves.toEqual([newer, newer]);
        expect(booster.cancel).toHaveBeenCalled();
        expect(booster.rerank).toHaveBeenLastCalledWith("newer", newer);
      });

      it("shows the prompt, clears the busy mark and asks AI boost nothing when the box is cleared while a search runs (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const search = deferred();
        const booster = idleBooster();
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, () => search.promise, booster);
        const typed = modal.getSuggestions("stoic");
        expect(modal.modalEl.getAttribute("aria-busy")).toBe("true");

        expect(modal.getSuggestions("")).toEqual([]);
        expect(modal.modalEl.getAttribute("aria-busy")).toBe("false");
        expect(booster.cancel).toHaveBeenCalled();
        search.resolve([match("Stale.md")]);
        await expect(typed).resolves.toEqual([]);
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        expect(booster.rerank).not.toHaveBeenCalled();
        expect(modal.emptyStateText).toBe(MIYO_NOTE_SEARCH_PROMPT);
      });

      it("logs Miyo's result count and latency once the typing settles, not for every keystroke, so the log keeps room for other diagnostics (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue([match("Meeting notes.md")]),
          idleBooster()
        );

        for (const query of ["mee", "meet", "meeting"]) void modal.getSuggestions(query);
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        const miyoLogs = (logInfo as jest.Mock).mock.calls.filter(
          ([message]) => message === "[Copilot search] Miyo"
        );
        expect(miyoLogs).toHaveLength(1);
        expect(miyoLogs[0][1]).toMatchObject({ queryLength: 7, results: 1 });
      });

      it("keeps the shown list and asks nothing again when only a space was added to the query (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const miyo = [match("Freight renewal.md"), match("Meeting notes.md")];
        const boosted = [miyo[1], miyo[0]];
        const booster = boosterAnswering(Promise.resolve(boosted));
        const search = jest.fn().mockResolvedValue(miyo);
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search, booster);
        const shown = modal.getSuggestions("meeting");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);
        await shown;

        const withSpace = modal.getSuggestions("meeting ");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        expect(withSpace).toEqual(boosted);
        expect(search).toHaveBeenCalledTimes(1);
        expect(booster.rerank).toHaveBeenCalledTimes(1);
      });

      it("shows the list and clears the busy mark when the query returns to its earlier text before Miyo answers (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const miyo = deferred();
        const boosted = [{ ...match("Meeting notes.md"), aiScore: 0.84 }];
        const booster = boosterAnswering(Promise.resolve(boosted));
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, () => miyo.promise, booster);
        let shown: NoteMatch[] | undefined;

        void Promise.resolve(modal.getSuggestions("meeting")).then((rows) => (shown = rows));
        void modal.getSuggestions("meetings");
        void modal.getSuggestions("meeting");
        miyo.resolve([match("Meeting notes.md")]);
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        expect(shown).toEqual(boosted);
        expect(modal.modalEl.getAttribute("aria-busy")).toBe("false");
      });

      it("keeps loading the same query when only a space was added while it loads (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const search = jest.fn().mockResolvedValue([match("Meeting notes.md")]);
        const booster = idleBooster();
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search, booster);

        const typed = modal.getSuggestions("meeting");
        const withSpace = modal.getSuggestions("meeting ");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        expect(withSpace).toBe(typed);
        expect(search).toHaveBeenCalledTimes(1);
        expect(booster.cancel).toHaveBeenCalledTimes(1);
      });
    });

    describe("selectSuggestion()", () => {
      it("opens the highlighted row on Enter once the typed query's list is shown", async () => {
        const { app, openFile } = appWithLeaf();
        const note = match("Note.md");
        const modal = new MiyoNoteSearchModal(
          app,
          jest.fn().mockResolvedValue([note]),
          idleBooster()
        );
        await modal.getSuggestions("no");

        modal.selectSuggestion(note, new KeyboardEvent("keydown", { key: "Enter" }));

        expect(openFile).toHaveBeenCalledWith(note.file);
      });

      it("ignores Enter while the typed query's list is loading, so a row of the previous query's list never opens (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const { app, openFile } = appWithLeaf();
        const modal = new MiyoNoteSearchModal(app, () => deferred().promise, idleBooster());
        void modal.getSuggestions("stoic");

        modal.selectSuggestion(
          match("Previous.md"),
          new KeyboardEvent("keydown", { key: "Enter" })
        );

        expect(openFile).not.toHaveBeenCalled();
        expect(modal.close).not.toHaveBeenCalled();
      });

      it("opens a row the user clicks while the list is loading", () => {
        const { app, openFile } = appWithLeaf();
        const clicked = match("Clicked.md");
        const modal = new MiyoNoteSearchModal(app, () => deferred().promise, idleBooster());
        void modal.getSuggestions("stoic");

        modal.selectSuggestion(clicked, new MouseEvent("click"));

        expect(openFile).toHaveBeenCalledWith(clicked.file);
      });
    });

    describe("onClose()", () => {
      it("shows nothing from a ranking that arrives after the dialog closed", async () => {
        const late = deferredRanking();
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue([match("A.md")]),
          boosterAnswering(late.promise)
        );
        const pending = modal.getSuggestions("notes");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        modal.onClose();
        late.resolve([match("Late.md")]);

        await expect(pending).resolves.toEqual([]);
      });

      it("cancels AI boost requests still waiting to be sent, so nothing more goes to Brevilabs after close (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const booster = idleBooster();
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), booster);

        modal.onClose();

        expect(booster.cancel).toHaveBeenCalled();
      });

      it("asks AI boost nothing for a search that lands after the dialog closed (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const search = deferred();
        const booster = idleBooster();
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, () => search.promise, booster);
        const pending = modal.getSuggestions("notes");

        modal.onClose();
        search.resolve([match("A.md")]);
        await pending;
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        expect(booster.rerank).not.toHaveBeenCalled();
      });
    });

    describe("renderSuggestion()", () => {
      it("shows the note's name, then its folder, then Miyo's snippet, each on its own line", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());

        expect(
          renderedLines(modal, match("Reading/Philosophy/Stoicism.md", "…the obstacle is the way"))
        ).toEqual([["Stoicism"], ["Reading/Philosophy"], ["…the obstacle is the way"]]);
      });

      it("shows the file type right after the name for a file that is not a Markdown note (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());

        expect(renderedLines(modal, match("Reading/Stoicism.pdf", "…the obstacle"))).toEqual([
          ["Stoicism", "PDF"],
          ["Reading"],
          ["…the obstacle"],
        ]);
        expect(renderedLines(modal, match("CRM/Kowalczyk org chart.canvas"))).toEqual([
          ["Kowalczyk org chart", "CANVAS"],
          ["CRM"],
        ]);
      });

      it("shows AI boost's score as a whole percentage at the end of the name line, never Miyo's score or a modified date (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());
        const judged = { ...match("Reading/Stoicism.pdf", "…the obstacle"), miyoScore: 0.5345 };

        expect(renderedLines(modal, { ...judged, aiScore: 0.784 })).toEqual([
          ["Stoicism", "PDF", "78%"],
          ["Reading"],
          ["…the obstacle"],
        ]);
      });

      it("labels AI boost's score with its name and value for its tooltip and screen readers", () => {
        const el = renderRow(new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster()), {
          ...match("Stoicism.md"),
          aiScore: 0.784,
        });

        expect(el.querySelector("[aria-label]")?.getAttribute("aria-label")).toBe(
          "AI boost relevance 78%"
        );
      });

      describe("AI boost score color (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const strong = "tw-text-success";
        const possible = "tw-text-[color:var(--color-yellow)]";
        const weak = "tw-text-muted";

        function renderedScore(aiScore: number): { text: string; colors: string[] } {
          const el = renderRow(
            new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster()),
            {
              ...match("Stoicism.md"),
              aiScore,
            }
          );
          const score = el.querySelector("[aria-label]");
          const classes = [...(score?.classList ?? [])];
          return {
            text: score?.textContent ?? "",
            colors: [strong, possible, weak].filter((color) => classes.includes(color)),
          };
        }

        it("colors a score of 78% or more green as a strong match", () => {
          expect(renderedScore(0.91)).toEqual({ text: "91%", colors: [strong] });
        });

        it("colors a score from 60% up to 77% yellow as a possible match", () => {
          expect(renderedScore(0.66)).toEqual({ text: "66%", colors: [possible] });
        });

        it("keeps a score below 60% in the muted text color rather than a warning color", () => {
          expect(renderedScore(0.52)).toEqual({ text: "52%", colors: [weak] });
        });

        it("colors a row by the percentage it shows, so one reading 78% is green and one reading 77% is yellow", () => {
          expect(renderedScore(0.775)).toEqual({ text: "78%", colors: [strong] });
          expect(renderedScore(0.774)).toEqual({ text: "77%", colors: [possible] });
        });

        it("colors a row by the percentage it shows, so one reading 60% is yellow and one reading 59% is muted", () => {
          expect(renderedScore(0.595)).toEqual({ text: "60%", colors: [possible] });
          expect(renderedScore(0.594)).toEqual({ text: "59%", colors: [weak] });
        });
      });

      it("shows no score on a row AI boost did not judge, so the number shown is always the one the list is sorted by (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());
        const unjudged = { ...match("Reading/Stoicism.pdf", "…the obstacle"), miyoScore: 0.5345 };

        expect(renderRow(modal, unjudged).textContent).toBe("StoicismPDFReading…the obstacle");
      });

      it("shows no snippet for a note matched only by its file name (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());

        expect(renderedLines(modal, match("CRM/Kowalczyk CRM.md"))).toEqual([
          ["Kowalczyk CRM"],
          ["CRM"],
        ]);
      });

      it("shows no folder line for a note at the vault root", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());

        expect(renderedLines(modal, match("Inbox.md", "…today's tasks"))).toEqual([
          ["Inbox"],
          ["…today's tasks"],
        ]);
      });
    });

    describe("onChooseSuggestion()", () => {
      it("reports the opened file to AI boost's logs", () => {
        const booster = idleBooster();
        const note = match("Note.md");

        new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), booster).onChooseSuggestion(
          note,
          new KeyboardEvent("keydown", { key: "Enter" })
        );

        expect(booster.logOpened).toHaveBeenCalledWith(note.file);
      });

      it("opens the chosen note in the current tab", () => {
        const { app, getLeaf, openFile } = appWithLeaf();
        const note = match("Note.md");

        new MiyoNoteSearchModal(app, jest.fn(), idleBooster()).onChooseSuggestion(
          note,
          new KeyboardEvent("keydown", { key: "Enter" })
        );

        expect(getLeaf).toHaveBeenCalledWith(false);
        expect(openFile).toHaveBeenCalledWith(note.file);
      });

      it("opens the chosen note in a new tab on Cmd or Ctrl", () => {
        const { app, getLeaf } = appWithLeaf();

        new MiyoNoteSearchModal(app, jest.fn(), idleBooster()).onChooseSuggestion(
          match("Note.md"),
          new KeyboardEvent("keydown", { key: "Enter", metaKey: true })
        );

        expect(getLeaf).toHaveBeenCalledWith("tab");
      });
    });
  });
});
