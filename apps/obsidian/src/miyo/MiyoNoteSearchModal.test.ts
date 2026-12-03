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
import { getSettings, setSettings } from "@/settings/model";
import { type App, TFile } from "obsidian";

jest.mock("@/logger", () => ({ logError: jest.fn(), logInfo: jest.fn() }));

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

function idleBooster(): NoteBooster {
  return { rerank: jest.fn().mockResolvedValue(null), cancel: jest.fn(), logOpened: jest.fn() };
}

interface ResultList {
  values: NoteMatch[] | null;
  selectedItem: number;
  setSuggestions(values: NoteMatch[]): void;
}

function resultListOf(modal: MiyoNoteSearchModal): ResultList {
  return (modal as unknown as { chooser: ResultList }).chooser;
}

async function showResults(modal: MiyoNoteSearchModal, query: string): Promise<NoteMatch[]> {
  const shown = await modal.getSuggestions(query);
  resultListOf(modal).setSuggestions(shown);
  return shown;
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

function toggleOf(modal: MiyoNoteSearchModal): HTMLElement {
  const toggle = modal.inputEl.parentElement?.querySelector<HTMLElement>(".checkbox-container");
  if (!toggle) throw new Error("No AI boost toggle");
  return toggle;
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
    setSettings({ copilotSearchAiBoost: true });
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

    describe("onOpen()", () => {
      it("puts an AI boost toggle beside the search box, on by default, with a tooltip saying what it does (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());

        modal.onOpen();

        expect(modal.inputEl.nextElementSibling?.textContent).toBe("AI boost");
        expect(toggleOf(modal).classList.contains("is-enabled")).toBe(true);
        expect(toggleOf(modal).getAttribute("aria-label")).toBe("Re-ranks results with AI");
      });

      it("remembers AI boost switched off the next time the dialog opens (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const first = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());
        first.onOpen();

        toggleOf(first).click();
        const reopened = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());
        reopened.onOpen();

        expect(getSettings().copilotSearchAiBoost).toBe(false);
        expect(toggleOf(reopened).classList.contains("is-enabled")).toBe(false);
      });

      it("restores Miyo's order without asking Jev again when AI boost is switched off (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const miyo = [match("Freight renewal.md"), match("media/Vendor agreement.pdf", null)];
        const booster = boosterAnswering(Promise.resolve([...miyo].reverse()));
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue(miyo),
          booster
        );
        modal.onOpen();
        await showResults(modal, "vendor pdf");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);
        await booster.rerank.mock.results[0].value;

        toggleOf(modal).click();

        expect(resultListOf(modal).values).toEqual(miyo);
        expect(booster.rerank).toHaveBeenCalledTimes(1);
        expect(jest.getTimerCount()).toBe(0);
      });
      it("cancels AI boost requests still waiting to be sent when AI boost is switched off, so nothing more goes to Brevilabs (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const booster = idleBooster();
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), booster);
        modal.onOpen();

        toggleOf(modal).click();

        expect(booster.cancel).toHaveBeenCalled();
      });
    });

    describe("getSuggestions()", () => {
      it("returns Miyo's notes for the typed query", async () => {
        const note = match("Reading/Stoicism.md");
        const search = jest.fn().mockResolvedValue([note]);
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search, idleBooster());

        await expect(modal.getSuggestions("  how to stay calm ")).resolves.toEqual([note]);
        expect(search).toHaveBeenCalledWith("how to stay calm");
      });

      it("prompts for a query without calling Miyo while the search box is empty", () => {
        const search = jest.fn();
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search, idleBooster());

        expect(modal.getSuggestions("   ")).toEqual([]);
        expect(modal.emptyStateText).toBe(MIYO_NOTE_SEARCH_PROMPT);
        expect(search).not.toHaveBeenCalled();
      });

      it("says no notes matched when Miyo finds nothing", async () => {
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

        await expect(modal.getSuggestions("query")).resolves.toEqual([note]);
      });

      it(`re-sorts the shown list by AI boost ${AI_BOOST_SETTLE_MS} ms after the typing settles (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)`, async () => {
        const miyo = [match("Freight renewal.md"), match("Meeting notes.md")];
        const boosted = [{ ...miyo[1], aiProbability: 0.92 }, miyo[0]];
        const booster = boosterAnswering(Promise.resolve(boosted));
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue(miyo),
          booster
        );

        await showResults(modal, " meeting ");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS - 1);
        expect(booster.rerank).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(1);
        await booster.rerank.mock.results[0].value;

        expect(booster.rerank).toHaveBeenCalledWith("meeting", miyo);
        expect(resultListOf(modal).values).toEqual(boosted);
      });

      it("keeps the highlight on the row the user moved to when the list re-sorts (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const miyo = [match("A.md"), match("B.md"), match("C.md")];
        const boosted = [miyo[2], miyo[0], miyo[1]];
        const booster = boosterAnswering(Promise.resolve(boosted));
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue(miyo),
          booster
        );
        await showResults(modal, "notes");
        resultListOf(modal).selectedItem = 1;

        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);
        await booster.rerank.mock.results[0].value;

        expect(resultListOf(modal).values?.[resultListOf(modal).selectedItem]).toBe(miyo[1]);
      });

      it("highlights the new first row when the user had not moved the highlight, so Enter opens AI boost's best match (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const miyo = [match("A.md"), match("B.md")];
        const booster = boosterAnswering(Promise.resolve([miyo[1], miyo[0]]));
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue(miyo),
          booster
        );
        await showResults(modal, "notes");

        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);
        await booster.rerank.mock.results[0].value;

        expect(resultListOf(modal).selectedItem).toBe(0);
        expect(resultListOf(modal).values?.[0]).toBe(miyo[1]);
      });

      it("leaves the list exactly as it was when AI boost gives no ranking after a timeout or an HTTP error (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const miyo = [match("A.md"), match("B.md")];
        const booster = boosterAnswering(Promise.resolve(null));
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue(miyo),
          booster
        );
        const shown = await showResults(modal, "notes");
        resultListOf(modal).selectedItem = 1;
        const setSuggestions = jest.spyOn(resultListOf(modal), "setSuggestions");

        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);
        await booster.rerank.mock.results[0].value;

        expect(setSuggestions).not.toHaveBeenCalled();
        expect(resultListOf(modal).values).toBe(shown);
        expect(resultListOf(modal).selectedItem).toBe(1);
      });

      it("drops a ranking that arrives after the user typed a newer query (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const stale = deferredRanking();
        const booster = boosterAnswering(stale.promise);
        const newer = [match("Newer.md")];
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest
            .fn()
            .mockResolvedValueOnce([match("Older.md")])
            .mockResolvedValueOnce(newer),
          booster
        );
        await showResults(modal, "older");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        await showResults(modal, "newer");
        stale.resolve([match("Stale.md")]);
        await stale.promise;

        expect(resultListOf(modal).values).toEqual(newer);
      });

      it("logs Miyo's result count and latency once the typing settles, not for every keystroke, so the log keeps room for other diagnostics (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue([match("Meeting notes.md")]),
          idleBooster()
        );

        for (const query of ["mee", "meet", "meeting"]) await showResults(modal, query);
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        const miyoLogs = (logInfo as jest.Mock).mock.calls.filter(
          ([message]) => message === "[Copilot search] Miyo"
        );
        expect(miyoLogs).toHaveLength(1);
        expect(miyoLogs[0][1]).toMatchObject({ queryLength: 7, results: 1 });
      });

      it("keeps the AI boost ranking and asks nothing again when only a space was added to the query (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const miyo = [match("Freight renewal.md"), match("Meeting notes.md")];
        const boosted = [{ ...miyo[1], aiProbability: 0.92 }, miyo[0]];
        const booster = boosterAnswering(Promise.resolve(boosted));
        const search = jest.fn().mockResolvedValue(miyo);
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, search, booster);
        await showResults(modal, "meeting");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);
        await booster.rerank.mock.results[0].value;

        await showResults(modal, "meeting ");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        expect(resultListOf(modal).values).toEqual(boosted);
        expect(search).toHaveBeenCalledTimes(1);
        expect(booster.rerank).toHaveBeenCalledTimes(1);
      });

      it("schedules no AI boost for a query shorter than 3 characters", async () => {
        const booster = idleBooster();
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue([match("AB testing.md")]),
          booster
        );

        await showResults(modal, "ab");

        expect(jest.getTimerCount()).toBe(0);
        expect(booster.rerank).not.toHaveBeenCalled();
      });

      it("schedules no timer and asks Jev nothing while AI boost is off (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        setSettings({ copilotSearchAiBoost: false });
        const booster = idleBooster();
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue([match("Meeting notes.md")]),
          booster
        );

        await showResults(modal, "meeting notes");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        expect(jest.getTimerCount()).toBe(0);
        expect(booster.rerank).not.toHaveBeenCalled();
      });
    });

    describe("onClose()", () => {
      it("drops a ranking that arrives after the dialog closed", async () => {
        const late = deferredRanking();
        const booster = boosterAnswering(late.promise);
        const miyo = [match("A.md")];
        const modal = new MiyoNoteSearchModal(
          appWithLeaf().app,
          jest.fn().mockResolvedValue(miyo),
          booster
        );
        await showResults(modal, "notes");
        await jest.advanceTimersByTimeAsync(AI_BOOST_SETTLE_MS);

        modal.onClose();
        late.resolve([match("Late.md")]);
        await late.promise;

        expect(resultListOf(modal).values).toEqual(miyo);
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
      it("shows AI boost's probability as a percentage in place of the Miyo score (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());
        const el = document.createElement("div");

        modal.renderSuggestion(
          { ...match("Vendor agreement.pdf", 0.21), aiProbability: 0.917 },
          el
        );

        expect(el.querySelector(".suggestion-aux")?.lastElementChild?.textContent).toBe("92%");
        expect(el.querySelector("[aria-label]")?.getAttribute("aria-label")).toBe("AI boost 92%");
      });

      it("shows the note's name, folder, Miyo snippet, type, modified date, and Miyo score to two decimals", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());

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
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());
        const el = document.createElement("div");

        modal.renderSuggestion(match("Stoicism.md", 0.5345), el);

        expect(el.querySelector("[aria-label]")?.getAttribute("aria-label")).toBe(
          "Miyo score 0.53"
        );
      });

      it("shows no snippet or score for a note matched only by its file name (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());

        expect(renderedTexts(modal, match("CRM/Kowalczyk CRM.md", null, null))).toEqual([
          "Kowalczyk CRM",
          "CRM",
          "MD",
          DECEMBER_2_2026_IN_SYSTEM_LOCALE,
        ]);
      });

      it("shows no folder line for a note at the vault root", () => {
        const modal = new MiyoNoteSearchModal(appWithLeaf().app, jest.fn(), idleBooster());

        expect(renderedTexts(modal, match("Inbox.md", 0.25, null))).toEqual([
          "Inbox",
          "MD",
          DECEMBER_2_2026_IN_SYSTEM_LOCALE,
          "0.25",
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
