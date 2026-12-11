import { logInfo } from "@/logger";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import {
  AI_BOOST_SETTLE_MS,
  COPILOT_SEARCH_HOME_PLACEHOLDER,
  COPILOT_SEARCH_NO_MATCHES,
  COPILOT_SEARCH_NO_RESULTS,
  COPILOT_SEARCH_NOT_REGISTERED,
  COPILOT_SEARCH_PROMPT,
  COPILOT_SEARCH_RECENTS_LABEL,
  COPILOT_SEARCH_UNAVAILABLE,
  CopilotSearchModal,
  type CopilotSearchHome,
  type MissingNotes,
  type NoteBooster,
} from "@/miyo/CopilotSearchModal";
import type { CopilotSearchEntry } from "@/miyo/ui/CopilotSearchDialog";
import { EMPTY_MIYO_NOTE_MATCHES, type NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { openCopilotSettings } from "@/settings/openSettings";
import { act, fireEvent, within } from "@testing-library/react";
import { type App, type Modifier, TFile } from "obsidian";

jest.mock("@/logger", () => ({ logError: jest.fn(), logInfo: jest.fn() }));
jest.mock("@/settings/openSettings", () => ({ openCopilotSettings: jest.fn() }));

jest.mock("@/miyo/copilotSearchPreview", () => ({
  renderCopilotSearchPreview: jest.fn(
    async (_app: unknown, pane: HTMLElement, { file }: NoteMatch, signal: AbortSignal) => {
      const shown = pane.createEl("output", { text: file.path });
      signal.addEventListener("abort", () => shown.remove());
    }
  ),
}));

function vaultFile(path: string): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  return new TFileConstructor(path);
}

function match(path: string, snippet: string | null = null): NoteMatch {
  return { file: vaultFile(path), miyoScore: null, snippet };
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

function openModal(
  search: (query: string) => Promise<readonly NoteMatch[]>,
  booster: NoteBooster = idleBooster(),
  app: App = appWithLeaf().app,
  recentFiles: readonly NoteMatch[] = EMPTY_MIYO_NOTE_MATCHES,
  home: CopilotSearchHome | null = null
): CopilotSearchModal {
  const modal = new CopilotSearchModal(app, { search, booster, recentFiles }, home);
  document.body.append(modal.containerEl);
  act(() => {
    CopilotSearchModal.prototype.onOpen.call(modal);
  });
  return modal;
}

function closeModal(modal: CopilotSearchModal): void {
  act(() => {
    CopilotSearchModal.prototype.onClose.call(modal);
  });
}

function type(modal: CopilotSearchModal, query: string): Promise<void> {
  let pending!: Promise<void>;
  act(() => {
    pending = modal.search(query);
  });
  return pending;
}

async function typeAndWait(modal: CopilotSearchModal, query: string): Promise<void> {
  const pending = type(modal, query);
  await act(() => pending);
}

async function settle(ms = AI_BOOST_SETTLE_MS): Promise<void> {
  await act(() => jest.advanceTimersByTimeAsync(ms));
}

const HUMAN_KEYSTROKE_GAP_MS = 150;

async function searchAndWait(modal: CopilotSearchModal, query: string): Promise<void> {
  const typed = type(modal, query);
  await settle();
  await act(() => typed);
}

function dialog(modal: CopilotSearchModal) {
  return within(modal.contentEl);
}

function shown(modal: CopilotSearchModal): string[] {
  return dialog(modal)
    .queryAllByRole("option")
    .map((option) => option.textContent ?? "");
}

function emptyText(modal: CopilotSearchModal): string | null {
  return dialog(modal).queryAllByRole("option").length > 0
    ? null
    : (dialog(modal).getByRole("listbox").textContent ?? "");
}

function isBusy(modal: CopilotSearchModal): boolean {
  return dialog(modal).getByRole("listbox").getAttribute("aria-busy") === "true";
}

function isDimmed(modal: CopilotSearchModal): boolean {
  return dialog(modal).getByRole("listbox").classList.contains("tw-opacity-60");
}

function hasSpinner(modal: CopilotSearchModal): boolean {
  return modal.contentEl.querySelector(".tw-animate-spin") !== null;
}

function listName(modal: CopilotSearchModal): string {
  const labelId = dialog(modal).getByRole("listbox").getAttribute("aria-labelledby") ?? "";
  return document.getElementById(labelId)?.textContent ?? "";
}

function previewed(modal: CopilotSearchModal): string | null {
  return dialog(modal).queryByRole("status")?.textContent ?? null;
}

function press(modal: CopilotSearchModal, key: string, modifiers: Modifier[] = []): void {
  const registered = jest
    .mocked(modal.scope.register)
    .mock.calls.find(
      ([mods, registeredKey]) => registeredKey === key && (mods ?? []).join() === modifiers.join()
    );
  if (!registered) throw new Error(`No ${modifiers.join("+")} ${key} handler`);
  const evt = new KeyboardEvent("keydown", { key, metaKey: modifiers.includes("Mod") });
  Object.defineProperty(evt, "target", { value: dialog(modal).getByRole("combobox") });
  act(() => {
    expect(registered[2](evt, { modifiers: modifiers.join(","), key, vkey: key })).toBe(false);
  });
}

function openWithRecentFiles(rows: readonly NoteMatch[], app?: App) {
  const booster = idleBooster();
  const search = jest.fn().mockReturnValue(deferred().promise);
  const modal = openModal(search, booster, app, rows);
  return { modal, booster, search };
}

async function scoreShown(aiScore: number): Promise<{ text: string; tone: string }> {
  const row = { ...match("Stoicism.md"), aiScore };
  const modal = openModal(
    jest.fn().mockResolvedValue([row]),
    boosterAnswering(Promise.resolve([row]))
  );
  const typed = type(modal, "stoic");
  await settle();
  await act(() => typed);
  const score = dialog(modal).getByText(/%$/);
  const tones = {
    "tw-text-success": "strong",
    "tw-text-[color:var(--color-yellow)]": "possible",
    "tw-text-muted": "weak",
  };
  const tone = Object.entries(tones).find(([cls]) => score.classList.contains(cls));
  return { text: score.textContent ?? "", tone: tone?.[1] ?? "none" };
}

const HOME_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1142";

function entry(title: string, tags: readonly string[] = []): CopilotSearchEntry {
  return {
    id: title,
    icon: null,
    title,
    tags,
    time: null,
    meta: "Action",
    body: `About ${title}`,
    run: jest.fn(),
  };
}

const ACTIONS = [
  "New chat",
  "New teammate",
  "New project",
  "Open Relevant Notes",
  "Copilot settings",
].map((title) => entry(title));
const CHATS = [
  entry("Launch video plan", ["Fall launch"]),
  entry("Launch email draft", ["Archived"]),
  entry("Pricing page copy"),
];

function titled(entries: readonly CopilotSearchEntry[], query: string) {
  return entries.filter(({ title }) => title.toLowerCase().includes(query.toLowerCase()));
}

function homeWith(
  chats: readonly CopilotSearchEntry[] = CHATS,
  actions: CopilotSearchHome["actions"] = (query) =>
    query ? [entry(`New chat: ${query}`)] : ACTIONS
): CopilotSearchHome {
  return { chats: (query) => (query ? titled(chats, query) : chats), actions };
}

const NAMED_ACTIONS_ONLY: CopilotSearchHome["actions"] = (query) =>
  query ? titled(ACTIONS, query) : ACTIONS;

function openOnHome(
  search: (query: string) => Promise<readonly NoteMatch[]>,
  recentFiles: readonly NoteMatch[] = EMPTY_MIYO_NOTE_MATCHES,
  home: CopilotSearchHome = homeWith()
): CopilotSearchModal {
  return openModal(search, idleBooster(), appWithLeaf().app, recentFiles, home);
}

function openOnHomeWithout(notes: MissingNotes): CopilotSearchModal {
  const modal = new CopilotSearchModal(appWithLeaf().app, notes, homeWith());
  document.body.append(modal.containerEl);
  act(() => {
    CopilotSearchModal.prototype.onOpen.call(modal);
  });
  return modal;
}

function placeholderRows(modal: CopilotSearchModal): number {
  const loading = dialog(modal).queryByRole("group", { busy: true });
  return loading ? [...loading.children].filter((row) => row.textContent === "").length : 0;
}

function groups(modal: CopilotSearchModal): string[][] {
  return dialog(modal)
    .getAllByRole("group")
    .map((group) => [...group.children].map((line) => line.textContent ?? ""));
}

function previewText(modal: CopilotSearchModal): string {
  return dialog(modal).getByRole("listbox").parentElement?.nextElementSibling?.textContent ?? "";
}

describe("CopilotSearchModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    Element.prototype.scrollIntoView = jest.fn();
  });
  afterEach(() => {
    jest.useRealTimers();
    document.body.replaceChildren();
  });

  describe("CopilotSearchModal", () => {
    describe("constructor()", () => {
      it("moves the highlight and the preview down and up with the arrow keys, wrapping at either end", () => {
        const { modal } = openWithRecentFiles([match("A.md"), match("B.md"), match("C.md")]);

        press(modal, "ArrowDown");
        expect(previewed(modal)).toBe("B.md");
        press(modal, "ArrowDown");
        press(modal, "ArrowDown");
        expect(previewed(modal)).toBe("A.md");
        press(modal, "ArrowUp");
        expect(previewed(modal)).toBe("C.md");
        expect(dialog(modal).getByRole("option", { selected: true }).textContent).toContain("C");
      });

      it("opens the highlighted row in the current tab on Enter, closes the dialog and reports the opened file to AI boost's logs", () => {
        const { app, getLeaf, openFile } = appWithLeaf();
        const rows = [match("A.md"), match("B.md")];
        const { modal, booster } = openWithRecentFiles(rows, app);

        press(modal, "ArrowDown");
        press(modal, "Enter");

        expect(modal.close).toHaveBeenCalled();
        expect(getLeaf).toHaveBeenCalledWith(false);
        expect(openFile).toHaveBeenCalledWith(rows[1].file);
        expect(booster.logOpened).toHaveBeenCalledWith(rows[1].file);
      });

      it("opens the highlighted row in a new tab on Cmd or Ctrl+Enter", () => {
        const { app, getLeaf, openFile } = appWithLeaf();
        const rows = [match("A.md")];
        const { modal } = openWithRecentFiles(rows, app);

        press(modal, "Enter", ["Mod"]);

        expect(getLeaf).toHaveBeenCalledWith("tab");
        expect(openFile).toHaveBeenCalledWith(rows[0].file);
      });

      it("ignores Enter and Cmd+Enter while the typed query's list is loading, so a row of the previous query's list never opens (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const { app, openFile } = appWithLeaf();
        const { modal } = openWithRecentFiles([match("Previous.md")], app);
        void type(modal, "stoic");

        press(modal, "Enter");
        press(modal, "Enter", ["Mod"]);

        expect(openFile).not.toHaveBeenCalled();
        expect(modal.close).not.toHaveBeenCalled();
      });

      it(`on the new home, moves the highlight through the chats, the actions and then the notes with the arrow keys, skipping the group headings (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(jest.fn().mockResolvedValue([match("Launch plan.md")]));
        await searchAndWait(modal, "launch");

        const highlighted = () => dialog(modal).getByRole("option", { selected: true }).textContent;
        expect(highlighted()).toBe("Launch video planFall launch");
        press(modal, "ArrowDown");
        expect(highlighted()).toBe("Launch email draftArchived");
        press(modal, "ArrowDown");
        expect(highlighted()).toBe("New chat: launch");
        press(modal, "ArrowDown");
        expect(highlighted()).toBe("Launch plan");
        expect(previewed(modal)).toBe("Launch plan.md");
        press(modal, "ArrowDown");
        expect(highlighted()).toBe("Launch video planFall launch");
      });

      it(`on the new home, runs the highlighted chat or action on Enter and closes the window (${HOME_ISSUE})`, () => {
        const modal = openOnHome(jest.fn());

        press(modal, "ArrowDown");
        press(modal, "Enter");

        expect(modal.close).toHaveBeenCalled();
        expect(ACTIONS[1].run).toHaveBeenCalledWith(modal.containerEl.win);
        expect(ACTIONS[0].run).not.toHaveBeenCalled();
      });

      it(`on the new home, runs the highlighted chat on Enter while the notes are still loading, since chats and actions are already this query's (${HOME_ISSUE})`, () => {
        const modal = openOnHome(jest.fn().mockReturnValue(deferred().promise));
        void type(modal, "pricing");

        press(modal, "Enter");

        expect(modal.close).toHaveBeenCalled();
        expect(CHATS[2].run).toHaveBeenCalled();
      });

      it(`leaves Enter to a focused button or link, so Tab then Enter works the Miyo setup buttons instead of running the highlighted row (${HOME_ISSUE})`, () => {
        const modal = openOnHomeWithout("set-up-miyo");
        const setUp = dialog(modal).getByRole("button", { name: "Set up in Copilot" });
        const enter = jest
          .mocked(modal.scope.register)
          .mock.calls.find(([mods, key]) => key === "Enter" && (mods ?? []).length === 0)?.[2];
        const evt = new KeyboardEvent("keydown", { key: "Enter" });
        Object.defineProperty(evt, "target", { value: setUp });

        expect(enter?.(evt, { modifiers: "", key: "Enter", vkey: "Enter" })).toBe(true);
        expect(ACTIONS[0].run).not.toHaveBeenCalled();
        expect(modal.close).not.toHaveBeenCalled();
      });

      it("does nothing on Enter or the arrow keys when there is no row", () => {
        const { app, openFile } = appWithLeaf();
        const modal = openModal(jest.fn(), idleBooster(), app);

        press(modal, "ArrowDown");
        press(modal, "Enter");

        expect(previewed(modal)).toBeNull();
        expect(openFile).not.toHaveBeenCalled();
        expect(modal.close).not.toHaveBeenCalled();
      });
    });

    describe("onOpen()", () => {
      it("shows the recently edited files under a Recently edited label before anything is typed, with the first one highlighted and previewed and nothing sent to Miyo (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)", () => {
        const { modal, search } = openWithRecentFiles([
          match("Inbox.md"),
          match("Docs/Q3 invoices.pdf"),
          match("CRM/Kowalczyk CRM.md"),
        ]);

        expect(dialog(modal).getByRole<HTMLInputElement>("combobox").value).toBe("");
        expect(shown(modal)).toEqual(["Inbox", "Q3 invoicesPDFDocs", "Kowalczyk CRMCRM"]);
        expect(listName(modal)).toBe(COPILOT_SEARCH_RECENTS_LABEL);
        expect(dialog(modal).getByRole("option", { selected: true }).textContent).toBe("Inbox");
        expect(previewed(modal)).toBe("Inbox.md");
        expect(isDimmed(modal)).toBe(false);
        expect(search).not.toHaveBeenCalled();
      });

      it(`on the new home, lists Actions, then Recent chats, then Recently edited before anything is typed, with the first action highlighted and previewed and nothing sent to Miyo (${HOME_ISSUE})`, () => {
        const search = jest.fn();
        const modal = openOnHome(search, [match("Inbox.md")]);

        expect(dialog(modal).getByRole("combobox").getAttribute("placeholder")).toBe(
          COPILOT_SEARCH_HOME_PLACEHOLDER
        );
        expect(groups(modal)).toEqual([
          [
            "Actions",
            "New chat",
            "New teammate",
            "New project",
            "Open Relevant Notes",
            "Copilot settings",
          ],
          [
            "Recent chats",
            "Launch video planFall launch",
            "Launch email draftArchived",
            "Pricing page copy",
          ],
          ["Recently edited", "Inbox"],
        ]);
        expect(dialog(modal).getAllByText("Recently edited")).toHaveLength(1);
        expect(listName(modal)).toBe("Copilot search");
        expect(dialog(modal).getByRole("option", { selected: true }).textContent).toBe("New chat");
        expect(previewText(modal)).toBe("New chatActionAbout New chat");
        expect(search).not.toHaveBeenCalled();
      });

      it(`on the new home, leaves out Recent chats and Recently edited when there are no chats or files to list (${HOME_ISSUE})`, () => {
        const modal = openOnHome(jest.fn(), EMPTY_MIYO_NOTE_MATCHES, homeWith([]));

        expect(groups(modal).map(([heading]) => heading)).toEqual(["Actions"]);
      });

      it(`on the new home without Miyo set up in Copilot, lists the chats and actions and puts Miyo's setup words, Download Miyo and Set up in Copilot under Notes (${HOME_ISSUE})`, async () => {
        const modal = openOnHomeWithout("set-up-miyo");
        await typeAndWait(modal, "launch");

        expect(groups(modal)).toEqual([
          ["Chats", "Launch video planFall launch", "Launch email draftArchived"],
          ["Actions", "New chat: launch"],
          [
            "Notes",
            "Download Miyo, then connect it in Copilot settings to search notes by meaning.Download MiyoSet up in Copilot",
          ],
        ]);
        expect(dialog(modal).getByRole("link", { name: "Download Miyo" })).toBeTruthy();
        fireEvent.click(dialog(modal).getByRole("button", { name: "Set up in Copilot" }));
        expect(modal.close).toHaveBeenCalled();
        expect(openCopilotSettings).toHaveBeenCalledWith(modal.app, expect.anything(), "miyo");
      });

      it(`on the new home for a license without Copilot search, lists the chats and actions with no Notes group, and its search box promises no notes (${HOME_ISSUE})`, async () => {
        const modal = openOnHomeWithout("hidden");
        await typeAndWait(modal, "launch");

        expect(groups(modal).map(([heading]) => heading)).toEqual(["Chats", "Actions"]);
        expect(dialog(modal).getByRole("combobox").getAttribute("placeholder")).toBe(
          "Search chats and actions..."
        );
      });

      it("shows the prompt and no preview when the vault has no file to list", () => {
        const modal = openModal(jest.fn());

        expect(emptyText(modal)).toBe(COPILOT_SEARCH_PROMPT);
        expect(previewed(modal)).toBeNull();
      });

      it("searches what the user types into the search box", async () => {
        const search = jest.fn().mockResolvedValue([match("Stoicism.md")]);
        const modal = openModal(search);

        act(() => {
          fireEvent.change(dialog(modal).getByRole("combobox"), { target: { value: "st" } });
        });
        await settle(0);

        expect(search).toHaveBeenCalledWith("st");
        expect(dialog(modal).getByRole<HTMLInputElement>("combobox").value).toBe("st");
      });

      it("moves the highlight and the preview to the row under the pointer", () => {
        const { modal } = openWithRecentFiles([match("A.md"), match("B.md")]);

        act(() => {
          fireEvent.mouseMove(dialog(modal).getAllByRole("option")[1]);
        });

        expect(previewed(modal)).toBe("B.md");
      });

      it("opens a clicked row, in a new tab with Cmd or Ctrl, even while the list is loading", () => {
        const { app, getLeaf, openFile } = appWithLeaf();
        const rows = [match("A.md"), match("B.md")];
        const { modal } = openWithRecentFiles(rows, app);
        void type(modal, "stoic");

        act(() => {
          fireEvent.click(dialog(modal).getAllByRole("option")[1], { metaKey: true });
        });

        expect(modal.close).toHaveBeenCalled();
        expect(getLeaf).toHaveBeenCalledWith("tab");
        expect(openFile).toHaveBeenCalledWith(rows[1].file);
      });

      it("clears the box, brings back the recent files undimmed and cancels pending work when the clear button is clicked during loading (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)", async () => {
        const { modal, booster } = openWithRecentFiles([match("Inbox.md")]);
        void type(modal, "stoic");

        act(() => {
          fireEvent.click(dialog(modal).getByRole("button", { name: "Clear search" }));
        });
        await settle();

        expect(dialog(modal).getByRole<HTMLInputElement>("combobox").value).toBe("");
        expect(shown(modal)).toEqual(["Inbox"]);
        expect(isDimmed(modal)).toBe(false);
        expect(isBusy(modal)).toBe(false);
        expect(booster.cancel).toHaveBeenCalled();
        expect(booster.rerank).not.toHaveBeenCalled();
      });
    });

    describe("search()", () => {
      it(`on the new home, lists the typed query's Chats, Actions and Notes in that order, with the first chat highlighted and previewed (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(jest.fn().mockResolvedValue([match("Launch/Launch plan.md")]));

        await searchAndWait(modal, "launch");

        expect(groups(modal)).toEqual([
          ["Chats", "Launch video planFall launch", "Launch email draftArchived"],
          ["Actions", "New chat: launch"],
          ["Notes", "Launch planLaunch"],
        ]);
        expect(previewText(modal)).toBe("Launch video planActionAbout Launch video plan");
      });

      it(`on the new home, leaves out every section with nothing matching the typed words, heading included, highlights the first row shown, and moves the arrow keys only through the rows shown (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(
          jest.fn().mockResolvedValue([match("Zebra.md"), match("Zebra crossing.md")]),
          EMPTY_MIYO_NOTE_MATCHES,
          homeWith(CHATS, NAMED_ACTIONS_ONLY)
        );

        await searchAndWait(modal, "zebra");

        const highlighted = () => dialog(modal).getByRole("option", { selected: true }).textContent;
        expect(groups(modal)).toEqual([["Notes", "Zebra", "Zebra crossing"]]);
        expect(highlighted()).toBe("Zebra");
        expect(previewed(modal)).toBe("Zebra.md");
        press(modal, "ArrowDown");
        expect(highlighted()).toBe("Zebra crossing");
        press(modal, "ArrowDown");
        expect(highlighted()).toBe("Zebra");
        press(modal, "ArrowUp");
        expect(highlighted()).toBe("Zebra crossing");
      });

      it(`on the new home, leaves out Notes once Miyo finds no note for the typed words, keeping the chats and actions (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(jest.fn().mockResolvedValue(EMPTY_MIYO_NOTE_MATCHES));

        await searchAndWait(modal, "launch");

        expect(groups(modal).map(([heading]) => heading)).toEqual(["Chats", "Actions"]);
      });

      it(`on the new home, shows a typed query's chats and actions at once, while Miyo has not answered yet (${HOME_ISSUE})`, () => {
        const miyo = deferred();
        const modal = openOnHome(jest.fn().mockReturnValue(miyo.promise));

        void type(modal, "pricing");

        expect(groups(modal).slice(0, 2)).toEqual([
          ["Chats", "Pricing page copy"],
          ["Actions", "New chat: pricing"],
        ]);
        expect(dialog(modal).getByRole("option", { selected: true }).textContent).toBe(
          "Pricing page copy"
        );
      });

      it(`on the new home, shows three grey placeholder rows under Notes and the spinner while the notes load, with chats and actions not dimmed and the previous query's notes out of the arrow keys' reach (${HOME_ISSUE})`, () => {
        const modal = openOnHome(jest.fn().mockReturnValue(deferred().promise), [match("Old.md")]);

        void type(modal, "launch");

        expect(groups(modal)[2][0]).toBe("Notes");
        expect(placeholderRows(modal)).toBe(3);
        expect(shown(modal)).not.toContain("Old");
        expect(hasSpinner(modal)).toBe(true);
        expect(isDimmed(modal)).toBe(false);
        press(modal, "ArrowUp");
        expect(dialog(modal).getByRole("option", { selected: true }).textContent).toBe(
          "New chat: launch"
        );
        expect(previewed(modal)).toBeNull();
      });

      it(`on the new home, puts the notes in place of the placeholders in one step, leaving the rows above and the highlight where they were (${HOME_ISSUE})`, async () => {
        const miyo = deferred();
        const modal = openOnHome(jest.fn().mockReturnValue(miyo.promise));
        const typed = type(modal, "launch");
        press(modal, "ArrowDown");
        const above = groups(modal).slice(0, 2);

        miyo.resolve([match("Launch plan.md"), match("Shot list.md")]);
        await settle();
        await act(() => typed);

        expect(groups(modal)).toEqual([...above, ["Notes", "Launch plan", "Shot list"]]);
        expect(placeholderRows(modal)).toBe(0);
        expect(dialog(modal).getByRole("option", { selected: true }).textContent).toBe(
          "Launch email draftArchived"
        );
      });

      it(`on the new home, drops an older query's notes when a newer query is typed, so only the newest query's notes land (${HOME_ISSUE})`, async () => {
        const older = deferred();
        const newer = deferred();
        const search = jest
          .fn()
          .mockReturnValueOnce(older.promise)
          .mockReturnValueOnce(newer.promise);
        const modal = openOnHome(search);
        const first = type(modal, "lau");
        const second = type(modal, "launch");

        expect(placeholderRows(modal)).toBe(3);
        older.resolve([match("Laundry.md")]);
        newer.resolve([match("Launch plan.md")]);
        await settle();
        await act(() => Promise.all([first, second]));

        expect(groups(modal)[2]).toEqual(["Notes", "Launch plan"]);
      });

      it(`on the new home, shows one No results. line and no section when nothing matches the typed words anywhere, and Enter opens nothing (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(
          jest.fn().mockResolvedValue(EMPTY_MIYO_NOTE_MATCHES),
          EMPTY_MIYO_NOTE_MATCHES,
          homeWith(CHATS, NAMED_ACTIONS_ONLY)
        );

        await searchAndWait(modal, "zebra crossing");
        press(modal, "Enter");

        expect(dialog(modal).queryAllByRole("group")).toHaveLength(0);
        expect(emptyText(modal)).toBe(COPILOT_SEARCH_NO_RESULTS);
        expect(modal.close).not.toHaveBeenCalled();
      });

      it.each([
        {
          state: "Miyo does not know this vault",
          error: new MiyoRequestError(404, "Not found"),
          message: COPILOT_SEARCH_NOT_REGISTERED,
        },
        {
          state: "Miyo cannot be reached",
          error: new Error("offline"),
          message: COPILOT_SEARCH_UNAVAILABLE,
        },
      ])(
        `on the new home, says what is wrong under Notes and keeps the chats and actions when $state (${HOME_ISSUE})`,
        async ({ error, message }) => {
          const modal = openOnHome(jest.fn().mockRejectedValue(error));

          await searchAndWait(modal, "launch");

          expect(groups(modal)).toEqual([
            ["Chats", "Launch video planFall launch", "Launch email draftArchived"],
            ["Actions", "New chat: launch"],
            ["Notes", message],
          ]);
        }
      );

      it("shows Miyo's notes for the typed query with the first one highlighted and previewed", async () => {
        const search = jest.fn().mockResolvedValue([match("Stoicism.md"), match("Seneca.md")]);
        const modal = openModal(search);

        const typed = type(modal, "  how to stay calm ");
        await settle();
        await act(() => typed);

        expect(search).toHaveBeenCalledWith("how to stay calm");
        expect(shown(modal)).toEqual(["Stoicism", "Seneca"]);
        expect(dialog(modal).getByRole("option", { selected: true }).textContent).toContain(
          "Stoicism"
        );
        expect(previewed(modal)).toBe("Stoicism.md");
      });

      it("shows each result as its name, a type badge for files that are not Markdown notes, then its folder, and no snippet (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", async () => {
        const modal = openModal(
          jest
            .fn()
            .mockResolvedValue([
              match("Reading/Philosophy/Stoicism.md", "…the obstacle is the way"),
              match("CRM/Kowalczyk org chart.canvas"),
              match("Inbox.md", "…today's tasks"),
            ])
        );

        await searchAndWait(modal, "notes");

        expect(shown(modal)).toEqual([
          "StoicismReading/Philosophy",
          "Kowalczyk org chartCANVASCRM",
          "Inbox",
        ]);
      });

      it("shows AI boost's score as a whole percentage, colored strong at 78% or more (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        await expect(scoreShown(0.91)).resolves.toEqual({ text: "91%", tone: "strong" });
      });

      it("colors a score from 60% up to 77% as a possible match", async () => {
        await expect(scoreShown(0.66)).resolves.toEqual({ text: "66%", tone: "possible" });
      });

      it("keeps a score below 60% in the muted text color rather than a warning color", async () => {
        await expect(scoreShown(0.52)).resolves.toEqual({ text: "52%", tone: "weak" });
      });

      it("colors a row by the percentage it shows, so 77.5% reads 78% and is strong while 77.4% reads 77% and is possible", async () => {
        await expect(scoreShown(0.775)).resolves.toEqual({ text: "78%", tone: "strong" });
        await expect(scoreShown(0.774)).resolves.toEqual({ text: "77%", tone: "possible" });
      });

      it("colors a row by the percentage it shows, so 59.5% reads 60% and is possible while 59.4% reads 59% and is muted", async () => {
        await expect(scoreShown(0.595)).resolves.toEqual({ text: "60%", tone: "possible" });
        await expect(scoreShown(0.594)).resolves.toEqual({ text: "59%", tone: "weak" });
      });

      it("keeps the recent files undimmed without calling Miyo when only spaces are typed", async () => {
        const { modal, search } = openWithRecentFiles([match("Inbox.md")]);

        await typeAndWait(modal, "   ");

        expect(shown(modal)).toEqual(["Inbox"]);
        expect(isDimmed(modal)).toBe(false);
        expect(search).not.toHaveBeenCalled();
      });

      it(`keeps the recent files dimmed with the spinner while a 1 or 2 character query loads, then shows its results without AI boost once ${AI_BOOST_SETTLE_MS} ms pass with no newer keystroke (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)`, async () => {
        const search = jest.fn().mockResolvedValue([match("AI research.md"), match("Sailing.md")]);
        const booster = idleBooster();
        const modal = openModal(search, booster, undefined, [match("Inbox.md")]);

        const typed = type(modal, "ai");
        await settle(AI_BOOST_SETTLE_MS - 1);
        expect(search).toHaveBeenCalledWith("ai");
        expect(shown(modal)).toEqual(["Inbox"]);
        expect(isDimmed(modal)).toBe(true);
        expect(hasSpinner(modal)).toBe(true);
        await settle(1);
        await act(() => typed);

        expect(shown(modal)).toEqual(["AI research", "Sailing"]);
        expect(isBusy(modal)).toBe(false);
        expect(booster.rerank).not.toHaveBeenCalled();
      });

      it("keeps the recent files dimmed while a first query is typed at human speed, from its first letter on, then replaces them once with that query's boosted list (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)", async () => {
        const miyo = [match("CRM/Kowalczyk CRM.md"), match("Meetings/Meeting with Kowalczyk.md")];
        const booster = boosterAnswering(
          Promise.resolve([
            { ...miyo[1], aiScore: 0.91 },
            { ...miyo[0], aiScore: 0.84 },
          ])
        );
        const modal = openModal(jest.fn().mockResolvedValue(miyo), booster, undefined, [
          match("Inbox.md"),
          match("Weekly review.md"),
        ]);
        const lists: string[][] = [shown(modal)];
        const dimmedWhileRecent: boolean[] = [];
        const record = () => {
          const rows = shown(modal);
          if (rows.join() !== lists[lists.length - 1].join()) lists.push(rows);
          if (rows[0] === "Inbox") dimmedWhileRecent.push(isDimmed(modal));
        };

        const typing: Array<Promise<void>> = [];
        for (let length = 1; length <= "kowalczyk".length; length++) {
          typing.push(type(modal, "kowalczyk".slice(0, length)));
          record();
          await settle(HUMAN_KEYSTROKE_GAP_MS);
          record();
        }
        await settle();
        await act(() => Promise.all(typing));
        record();

        expect(lists).toEqual([
          ["Inbox", "Weekly review"],
          ["Meeting with Kowalczyk91%Meetings", "Kowalczyk CRM84%CRM"],
        ]);
        expect(dimmedWhileRecent).not.toContain(false);
        expect(isDimmed(modal)).toBe(false);
        expect(booster.rerank).toHaveBeenCalledTimes(1);
        expect(booster.rerank).toHaveBeenCalledWith("kowalczyk", miyo);
      });

      it("says no notes matched only once the typing settles, with no AI boost, when Miyo finds nothing (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)", async () => {
        const booster = idleBooster();
        const modal = openModal(jest.fn().mockResolvedValue([]), booster, undefined, [
          match("Inbox.md"),
        ]);

        const typed = type(modal, "query");
        await settle(AI_BOOST_SETTLE_MS - 1);
        expect(shown(modal)).toEqual(["Inbox"]);
        await settle(1);
        await act(() => typed);

        expect(emptyText(modal)).toBe(COPILOT_SEARCH_NO_MATCHES);
        expect(booster.rerank).not.toHaveBeenCalled();
      });

      it("runs one search at a time and finishes every keystroke with the newest query's notes (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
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
        const modal = openModal(search);

        const typing = ["s", "st", "stoic"].map((query) => type(modal, query));
        expect(search).toHaveBeenCalledTimes(1);

        first.resolve([match("Stale.md")]);
        await newestSearched;
        expect(search).toHaveBeenLastCalledWith("stoic");
        latest.resolve([match("Stoicism.md")]);
        await settle();
        await act(() => Promise.all(typing));

        expect(shown(modal)).toEqual(["Stoicism"]);
        expect(search).toHaveBeenCalledTimes(2);
      });

      it(`shows a query's list ${AI_BOOST_SETTLE_MS} ms after a keystroke that returns to the query Miyo is still answering, instead of loading until the next keystroke (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)`, async () => {
        const miyo = deferred();
        const modal = openModal(jest.fn().mockReturnValue(miyo.promise));

        const typing = [type(modal, "ai"), type(modal, "aim"), type(modal, "ai")];
        miyo.resolve([match("AI research.md")]);
        await settle(AI_BOOST_SETTLE_MS - 1);
        expect(isBusy(modal)).toBe(true);
        await settle(1);

        expect(shown(modal)).toEqual(["AI research"]);
        expect(isBusy(modal)).toBe(false);
        await act(() => Promise.all(typing));
      });

      it("shows the recent files instead of stale notes when the box is cleared during a search (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)", async () => {
        const first = deferred();
        const modal = openModal(
          jest.fn().mockReturnValue(first.promise),
          idleBooster(),
          undefined,
          [match("Inbox.md")]
        );

        const typed = type(modal, "stoic");
        await typeAndWait(modal, "");
        first.resolve([match("Stale.md")]);
        await act(() => typed);

        expect(shown(modal)).toEqual(["Inbox"]);
        expect(isDimmed(modal)).toBe(false);
      });

      it("searches the newest query instead of showing an older query's failure (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)", async () => {
        const first = deferred();
        const search = jest
          .fn()
          .mockReturnValueOnce(first.promise)
          .mockResolvedValueOnce([match("Stoicism.md")]);
        const modal = openModal(search);

        const typed = type(modal, "s");
        const typedStoic = type(modal, "stoic");
        first.reject(new Error("timed out"));
        await settle();
        await act(() => Promise.all([typed, typedStoic]));

        expect(search).toHaveBeenLastCalledWith("stoic");
        expect(shown(modal)).toEqual(["Stoicism"]);
      });

      it("shows the recent files instead of an error when the box is cleared during a failing search (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)", async () => {
        const first = deferred();
        const modal = openModal(
          jest.fn().mockReturnValue(first.promise),
          idleBooster(),
          undefined,
          [match("Inbox.md")]
        );

        const typed = type(modal, "stoic");
        await typeAndWait(modal, "");
        first.reject(new Error("timed out"));
        await act(() => typed);

        expect(shown(modal)).toEqual(["Inbox"]);
      });

      it.each([
        [new MiyoRequestError(404, "Folder not registered"), COPILOT_SEARCH_NOT_REGISTERED],
        [new Error("connection refused"), COPILOT_SEARCH_UNAVAILABLE],
      ])(
        "explains a failed search instead of reporting no matches (https://github.com/Brevilabs/obsidian-copilot-private/issues/515)",
        async (error, message) => {
          const modal = openModal(jest.fn().mockRejectedValue(error));

          await typeAndWait(modal, "query");

          expect(emptyText(modal)).toBe(message);
        }
      );

      it("searches again after a failed search when the same query is typed again", async () => {
        const search = jest
          .fn()
          .mockRejectedValueOnce(new Error("connection refused"))
          .mockResolvedValueOnce([match("Note.md")]);
        const modal = openModal(search);

        await typeAndWait(modal, "query");
        const retried = type(modal, "query ");
        await settle();
        await act(() => retried);

        expect(shown(modal)).toEqual(["Note"]);
      });

      it(`keeps the previous list on screen and busy until the new query's list is ready, then shows it once in AI boost's order with its scores ${AI_BOOST_SETTLE_MS} ms after the typing settles (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)`, async () => {
        const miyo = [match("Freight renewal.md"), match("Meeting notes.md")];
        const boosted = [
          { ...miyo[1], aiScore: 0.84 },
          { ...miyo[0], aiScore: 0.31 },
        ];
        const booster = boosterAnswering(Promise.resolve(boosted));
        const search = jest.fn().mockResolvedValueOnce([match("Previous.md")]);
        const modal = openModal(search.mockResolvedValueOnce(miyo), booster);
        await searchAndWait(modal, "me");

        void type(modal, " meeting ");
        await settle(AI_BOOST_SETTLE_MS - 1);
        expect(shown(modal)).toEqual(["Previous"]);
        expect(isBusy(modal)).toBe(true);
        expect(booster.rerank).not.toHaveBeenCalled();
        await settle(1);

        expect(booster.rerank).toHaveBeenCalledWith("meeting", miyo);
        expect(shown(modal)).toEqual(["Meeting notes84%", "Freight renewal31%"]);
        expect(isBusy(modal)).toBe(false);
      });

      it(`asks AI boost ${AI_BOOST_SETTLE_MS} ms after the last keystroke, not ${AI_BOOST_SETTLE_MS} ms after Miyo answered, so Miyo's time does not add to the wait (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)`, async () => {
        const miyo = deferred();
        const booster = idleBooster();
        const modal = openModal(() => miyo.promise, booster);

        void type(modal, "meeting");
        await settle(300);
        miyo.resolve([match("Meeting notes.md")]);
        await settle(AI_BOOST_SETTLE_MS - 300);

        expect(booster.rerank).toHaveBeenCalledTimes(1);
      });

      it("shows Miyo's order with no scores at once when AI boost gives no ranking after a timeout or an error (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const modal = openModal(
          jest.fn().mockResolvedValue([match("A.md"), match("B.md")]),
          boosterAnswering(Promise.resolve(null))
        );

        const typed = type(modal, "notes");
        await settle();
        await act(() => typed);

        expect(shown(modal)).toEqual(["A", "B"]);
        expect(isBusy(modal)).toBe(false);
      });

      it("searches a query typed while AI boost runs without waiting for the older ranking, and never shows it (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const stale = deferredRanking();
        const newer = [match("Newer.md")];
        const booster = boosterAnswering(stale.promise, Promise.resolve(null));
        const modal = openModal(
          jest
            .fn()
            .mockResolvedValueOnce([match("Older.md")])
            .mockResolvedValueOnce(newer),
          booster
        );
        const older = type(modal, "older");
        await settle();

        const newest = type(modal, "newer");
        await settle();
        await act(() => Promise.all([older, newest]));

        expect(shown(modal)).toEqual(["Newer"]);
        expect(booster.cancel).toHaveBeenCalled();
        expect(booster.rerank).toHaveBeenLastCalledWith("newer", newer);
      });

      it("shows the recent files, clears the busy mark and asks AI boost nothing when the box is cleared while a search runs (https://github.com/Brevilabs/obsidian-copilot-private/issues/1111)", async () => {
        const search = deferred();
        const booster = idleBooster();
        const modal = openModal(() => search.promise, booster, undefined, [match("Inbox.md")]);
        const typed = type(modal, "stoic");
        expect(isBusy(modal)).toBe(true);

        await typeAndWait(modal, "");
        expect(isBusy(modal)).toBe(false);
        expect(booster.cancel).toHaveBeenCalled();
        search.resolve([match("Stale.md")]);
        await act(() => typed);
        await settle();

        expect(booster.rerank).not.toHaveBeenCalled();
        expect(shown(modal)).toEqual(["Inbox"]);
      });

      it("logs Miyo's result count and latency once the typing settles, not for every keystroke, so the log keeps room for other diagnostics (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const modal = openModal(jest.fn().mockResolvedValue([match("Meeting notes.md")]));

        for (const query of ["mee", "meet", "meeting"]) void type(modal, query);
        await settle();

        const miyoLogs = (logInfo as jest.Mock).mock.calls.filter(
          ([message]) => message === "[Copilot search] Miyo"
        );
        expect(miyoLogs).toHaveLength(1);
        expect(miyoLogs[0][1]).toMatchObject({ queryLength: 7, results: 1 });
      });

      it("keeps the shown list and asks nothing again when only a space was added to the query (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const miyo = [match("Freight renewal.md"), match("Meeting notes.md")];
        const booster = boosterAnswering(Promise.resolve([miyo[1], miyo[0]]));
        const search = jest.fn().mockResolvedValue(miyo);
        const modal = openModal(search, booster);
        const typed = type(modal, "meeting");
        await settle();
        await act(() => typed);

        await typeAndWait(modal, "meeting ");
        await settle();

        expect(shown(modal)).toEqual(["Meeting notes", "Freight renewal"]);
        expect(dialog(modal).getByRole<HTMLInputElement>("combobox").value).toBe("meeting ");
        expect(search).toHaveBeenCalledTimes(1);
        expect(booster.rerank).toHaveBeenCalledTimes(1);
      });

      it("shows a new query's list from its first row even when the list was scrolled with the first row still highlighted, and leaves the scroll alone while the same list stays (https://github.com/Brevilabs/obsidian-copilot-private/issues/1109)", async () => {
        const search = jest
          .fn()
          .mockResolvedValueOnce([match("A.md"), match("B.md")])
          .mockResolvedValueOnce([match("C.md"), match("D.md")]);
        const modal = openModal(search);
        await searchAndWait(modal, "ab");
        const scroller = dialog(modal).getByRole("listbox").parentElement as HTMLElement;
        scroller.scrollTop = 48;

        await typeAndWait(modal, "ab ");
        expect(scroller.scrollTop).toBe(48);
        await searchAndWait(modal, "cd");

        expect(shown(modal)).toEqual(["C", "D"]);
        expect(scroller.scrollTop).toBe(0);
      });

      it("keeps loading the same query when only a space was added while it loads (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const search = jest.fn().mockResolvedValue([match("Meeting notes.md")]);
        const booster = idleBooster();
        const modal = openModal(search, booster);

        const typed = type(modal, "meeting");
        const withSpace = type(modal, "meeting ");
        await settle();

        expect(withSpace).toBe(typed);
        expect(search).toHaveBeenCalledTimes(1);
        expect(booster.cancel).toHaveBeenCalledTimes(1);
      });
    });

    describe("onClose()", () => {
      it("removes the dialog's content", async () => {
        const { modal } = openWithRecentFiles([match("A.md")]);

        closeModal(modal);

        expect(modal.contentEl.childElementCount).toBe(0);
      });

      it("cancels AI boost requests still waiting to be sent, so nothing more goes to Brevilabs after close (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", () => {
        const booster = idleBooster();
        const modal = openModal(jest.fn(), booster);

        closeModal(modal);

        expect(booster.cancel).toHaveBeenCalled();
      });

      it("asks AI boost nothing for a search that lands after the dialog closed (https://github.com/Brevilabs/obsidian-copilot-private/issues/516)", async () => {
        const search = deferred();
        const booster = idleBooster();
        const modal = openModal(() => search.promise, booster);
        const pending = type(modal, "notes");

        closeModal(modal);
        search.resolve([match("A.md")]);
        await act(() => pending);
        await settle();

        expect(booster.rerank).not.toHaveBeenCalled();
      });
    });
  });
});
