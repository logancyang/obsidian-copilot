import { TimeoutError } from "@/error";
import { logInfo } from "@/logger";
import { MiyoRequestError } from "@/miyo/MiyoClient";
import {
  AI_BOOST_SETTLE_MS,
  COPILOT_SEARCH_NO_MATCHES,
  COPILOT_SEARCH_NO_RESULTS,
  COPILOT_SEARCH_NOT_REGISTERED,
  COPILOT_SEARCH_SLOW,
  COPILOT_SEARCH_PROMPT,
  COPILOT_SEARCH_RECENTS_LABEL,
  COPILOT_SEARCH_UNAVAILABLE,
  COPILOT_SEARCH_TYPE_PLACEHOLDERS,
  CopilotSearchModal,
  type CopilotSearchHome,
  type NoteBooster,
  NOTE_MATCH_MIN_PERCENT,
} from "@/miyo/CopilotSearchModal";
import type { CopilotSearchEntry, CopilotSearchType } from "@/miyo/ui/CopilotSearchDialog";
import { EMPTY_MIYO_NOTE_MATCHES, type NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { setSettings } from "@/settings/model";
import { openCopilotSettings } from "@/settings/openSettings";
import { act, fireEvent, within } from "@testing-library/react";
import { type App, type Modifier, TFile } from "obsidian";

const mockPrompt = jest.fn<void, [boolean, () => void]>();
jest.mock("@/miyo/SearchBoostModal", () => ({
  SearchBoostModal: jest.fn((_app: App, plus: boolean, enable: () => void) => ({
    open: () => mockPrompt(plus, enable),
  })),
}));
jest.mock("@/miyo/miyoRuntimePolicy", () => ({ shouldUseMiyo: () => true }));
let mockHasBoostGrant = true;
jest.mock("@/plusUtils", () => ({ hasVerifiedFeature: () => mockHasBoostGrant }));
const mockAuthorize = jest.fn<Promise<boolean>, unknown[]>().mockResolvedValue(true);
jest.mock("@/entitlement/paidActions", () => ({
  authorizePaidAction: (...args: unknown[]) => mockAuthorize(...args),
}));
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

function vaultFile(path: string, mtime = Date.now()): TFile {
  const TFileConstructor = TFile as unknown as new (path: string) => TFile;
  return Object.assign(new TFileConstructor(path), { stat: { mtime, ctime: mtime, size: 0 } });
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
  return {
    app: {
      loadLocalStorage: jest.fn(() => true),
      saveLocalStorage: jest.fn(),
      workspace: { getLeaf },
    } as unknown as App,
    getLeaf,
    openFile,
  };
}

function openModal(
  search: (query: string) => Promise<readonly NoteMatch[]>,
  booster: NoteBooster | null = idleBooster(),
  app: App = appWithLeaf().app,
  recentFiles: readonly NoteMatch[] = EMPTY_MIYO_NOTE_MATCHES,
  home: CopilotSearchHome | null = null,
  type: CopilotSearchType = "all"
): CopilotSearchModal {
  const modal = new CopilotSearchModal(
    app,
    booster ? { search, booster, recentFiles } : { search, booster: null, recentFiles },
    home,
    type
  );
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

function entry(title: string, project: string | null = null, archived = false): CopilotSearchEntry {
  return {
    id: title,
    icon: null,
    title,
    project,
    archived,
    time: archived ? "2mo" : null,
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
  entry("Launch video plan", "Fall launch"),
  entry("Launch email draft", null, true),
  entry("Pricing page copy"),
  entry("Q1 roadmap review"),
  entry("Offsite agenda"),
];
const TEAMMATES = [entry("Maya"), entry("Launch writer")];
const PROJECTS = [entry("Fall launch"), entry("Trip to Kyoto")];

function titled(entries: readonly CopilotSearchEntry[], query: string) {
  return entries.filter(({ title }) => title.toLowerCase().includes(query.toLowerCase()));
}

interface HomeLists {
  chats?: readonly CopilotSearchEntry[];
  actions?: readonly CopilotSearchEntry[];
  teammates?: readonly CopilotSearchEntry[];
  projects?: readonly CopilotSearchEntry[];
}

function homeWith({
  chats = CHATS,
  actions = ACTIONS,
  teammates = TEAMMATES,
  projects = PROJECTS,
}: HomeLists = {}): CopilotSearchHome {
  return {
    chats: jest.fn((query: string) => titled(chats, query)),
    actions: jest.fn((query: string) => titled(actions, query)),
    teammates: jest.fn((query: string) => titled(teammates, query)),
    projects: jest.fn((query: string) => titled(projects, query)),
  };
}

function openOnHome(
  search: (query: string) => Promise<readonly NoteMatch[]>,
  recentFiles: readonly NoteMatch[] = EMPTY_MIYO_NOTE_MATCHES,
  home: CopilotSearchHome = homeWith(),
  booster: NoteBooster = idleBooster()
): CopilotSearchModal {
  return openModal(search, booster, appWithLeaf().app, recentFiles, home);
}

function openOnHomeWithoutMiyo() {
  return openModal(
    jest.fn().mockResolvedValue([match("Launch.md")]),
    null,
    appWithLeaf().app,
    [],
    homeWith()
  );
}

function pickType(modal: CopilotSearchModal, label: string): void {
  act(() => {
    fireEvent.click(dialog(modal).getByRole("radio", { name: label }));
  });
}

function groups(modal: CopilotSearchModal): string[][] {
  return dialog(modal)
    .getAllByRole("group")
    .map((group) => {
      const label = group.getAttribute("aria-labelledby");
      return [...group.children].map((line) =>
        line.firstElementChild?.id === label
          ? (line.firstElementChild.textContent ?? "")
          : (line.textContent ?? "")
      );
    });
}

function headings(modal: CopilotSearchModal): string[] {
  return groups(modal).map(([heading]) => heading);
}

function highlighted(modal: CopilotSearchModal): string | null {
  return dialog(modal).queryByRole("option", { selected: true })?.textContent ?? null;
}

function previewText(modal: CopilotSearchModal): string {
  return dialog(modal).getByRole("listbox").parentElement?.nextElementSibling?.textContent ?? "";
}

function scored(path: string, aiScore: number): NoteMatch {
  return { ...match(path), aiScore };
}

const MIYO_SETUP = "Set up Miyo to search notes by meaning";

const SIX = ["1", "2", "3", "4", "5", "6"];

function sixOfEachType(): CopilotSearchHome {
  return homeWith({
    chats: SIX.map((n) => entry(`Launch chat ${n}`)),
    actions: SIX.map((n) => entry(`Launch action ${n}`)),
    teammates: SIX.map((n) => entry(`Launch teammate ${n}`)),
    projects: SIX.map((n) => entry(`Launch project ${n}`)),
  });
}

function sixNotes(): NoteMatch[] {
  return SIX.map((n) => match(`Launch note ${n}.md`));
}

describe("CopilotSearchModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHasBoostGrant = true;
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

      it("does nothing on Enter or the arrow keys when there is no row", () => {
        const { app, openFile } = appWithLeaf();
        const modal = openModal(jest.fn(), idleBooster(), app);

        press(modal, "ArrowDown");
        press(modal, "Enter");

        expect(previewed(modal)).toBeNull();
        expect(openFile).not.toHaveBeenCalled();
        expect(modal.close).not.toHaveBeenCalled();
      });
      it(`on the new home, opens with the type its opener picked checked, its hint in the search box and its list, as Chats is picked when opened from a chat (${HOME_ISSUE})`, () => {
        const modal = new CopilotSearchModal(
          appWithLeaf().app,
          { search: jest.fn(), recentFiles: [], booster: null },
          homeWith(),
          "chats"
        );
        document.body.append(modal.containerEl);
        act(() => {
          CopilotSearchModal.prototype.onOpen.call(modal);
        });

        expect(dialog(modal).getByRole("radio", { checked: true }).textContent).toBe("Chats");
        expect(dialog(modal).getByRole("combobox").getAttribute("placeholder")).toBe(
          "Search chats..."
        );
        expect(headings(modal)).toEqual(["Recent chats"]);
      });

      it(`on the new home, moves the highlight through every group's rows in list order with the arrow keys, skipping the headings and wrapping at either end (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(jest.fn().mockResolvedValue([match("Launch plan.md")]));
        await searchAndWait(modal, "launch");

        expect(highlighted(modal)).toBe("Launch plan");
        expect(previewed(modal)).toBe("Launch plan.md");
        press(modal, "ArrowDown");
        expect(highlighted(modal)).toBe("Launch video planFall launch");
        press(modal, "ArrowDown");
        press(modal, "ArrowDown");
        expect(highlighted(modal)).toBe("Launch writer");
        press(modal, "ArrowDown");
        expect(highlighted(modal)).toBe("Fall launch");
        press(modal, "ArrowDown");
        expect(highlighted(modal)).toBe("Launch plan");
        press(modal, "ArrowUp");
        expect(highlighted(modal)).toBe("Fall launch");
        expect(previewText(modal)).toBe("Fall launchActionAbout Fall launch");
      });

      it(`on the new home, moves the highlight only through the five rows of each type All lists, wrapping from the first note to the fifth project and back, and Enter opens the highlighted note (${HOME_ISSUE})`, async () => {
        const { app, openFile } = appWithLeaf();
        const notes = sixNotes();
        const search = jest.fn().mockResolvedValue(notes);
        const modal = openModal(search, idleBooster(), app, [], sixOfEachType());
        await searchAndWait(modal, "launch");

        press(modal, "ArrowUp");
        expect(highlighted(modal)).toBe("Launch project 5");
        expect(previewText(modal)).toBe("Launch project 5ActionAbout Launch project 5");
        for (let step = 0; step < 5; step++) press(modal, "ArrowUp");
        expect(highlighted(modal)).toBe("Launch teammate 5");
        press(modal, "ArrowDown");
        for (let step = 0; step < 5; step++) press(modal, "ArrowDown");
        expect(highlighted(modal)).toBe("Launch note 1");
        press(modal, "Enter");
        expect(modal.close).toHaveBeenCalled();
        expect(openFile).toHaveBeenCalledWith(notes[0].file);
      });

      it(`on the new home, runs the highlighted chat, action, teammate or project on Enter and closes the window (${HOME_ISSUE})`, () => {
        const modal = openOnHome(jest.fn());
        pickType(modal, "Teammates");

        press(modal, "ArrowDown");
        press(modal, "Enter");

        expect(modal.close).toHaveBeenCalled();
        expect(TEAMMATES[1].run).toHaveBeenCalledWith(modal.containerEl.win);
        expect(TEAMMATES[0].run).not.toHaveBeenCalled();
      });

      it(`on the new home, ignores Enter while the typed query's list waits for its notes, so a row of the list still shown never runs (${HOME_ISSUE})`, () => {
        const modal = openOnHome(jest.fn().mockReturnValue(deferred().promise));
        void type(modal, "pricing");

        press(modal, "Enter");

        expect(modal.close).not.toHaveBeenCalled();
        expect(CHATS[0].run).not.toHaveBeenCalled();
      });

      it(`leaves Enter to a focused button or link, so Tab then Enter works the Miyo setup link instead of running the highlighted row (${HOME_ISSUE})`, () => {
        const modal = openOnHomeWithoutMiyo();
        pickType(modal, "Notes");
        const setUp = dialog(modal).getByRole("button", { name: MIYO_SETUP });
        const enter = jest
          .mocked(modal.scope.register)
          .mock.calls.find(([mods, key]) => key === "Enter" && (mods ?? []).length === 0)?.[2];
        const evt = new KeyboardEvent("keydown", { key: "Enter" });
        Object.defineProperty(evt, "target", { value: setUp });

        expect(enter?.(evt, { modifiers: "", key: "Enter", vkey: "Enter" })).toBe(true);
        expect(CHATS[0].run).not.toHaveBeenCalled();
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

      it("restores the query and refreshes Notes after opening a file, until the user clears search (https://github.com/Brevilabs/obsidian-copilot-private/issues/1157)", async () => {
        const { app, openFile } = appWithLeaf();
        const search = jest
          .fn()
          .mockResolvedValueOnce([match("Launch.md")])
          .mockResolvedValue([match("Launch plan.md")]);
        const open = () => openModal(search, null, app, [], homeWith());
        const first = open();
        pickType(first, "Notes");
        await searchAndWait(first, "Launch");
        press(first, "Enter");
        expect(openFile).toHaveBeenCalledWith(expect.objectContaining({ path: "Launch.md" }));
        closeModal(first);

        const next = open();
        expect(dialog(next).getByRole<HTMLInputElement>("combobox").value).toBe("Launch");
        expect(dialog(next).getByRole("radio", { checked: true }).textContent).toBe("Notes");
        await settle();
        expect(shown(next)).toEqual(["Launch plan"]);

        fireEvent.click(dialog(next).getByRole("button", { name: "Clear search" }));
        closeModal(next);
        const fresh = open();
        expect(dialog(fresh).getByRole<HTMLInputElement>("combobox").value).toBe("");
        expect(headings(fresh)).toEqual(["Recent chats", "Actions"]);
      });

      it("restores a chat-only query without searching notes or sharing the text with another vault (https://github.com/Brevilabs/obsidian-copilot-private/issues/1157)", async () => {
        const { app } = appWithLeaf();
        const search = jest.fn();
        const first = openModal(search, idleBooster(), app, [], homeWith());
        pickType(first, "Chats");
        await typeAndWait(first, "Pricing");
        closeModal(first);

        const next = openModal(search, idleBooster(), app, [], homeWith());
        expect(shown(next)).toEqual(["Pricing page copy"]);
        expect(search).not.toHaveBeenCalled();
        expect(dialog(openOnHome(search)).getByRole<HTMLInputElement>("combobox").value).toBe("");
      });

      it("opens Search chats separately from the home search (https://github.com/Brevilabs/obsidian-copilot-private/issues/1157)", async () => {
        const { app } = appWithLeaf();
        const search = jest.fn();
        const chats = () => openModal(search, idleBooster(), app, [], homeWith(), "chats");
        const first = chats();
        await typeAndWait(first, "Pricing");
        closeModal(first);

        const home = openModal(search, idleBooster(), app, [], homeWith());
        expect(dialog(home).getByRole<HTMLInputElement>("combobox").value).toBe("");
        closeModal(home);
        expect(shown(chats())).toEqual(["Pricing page copy"]);
        expect(search).not.toHaveBeenCalled();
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
      it(`on the new home, lists three Recently edited notes, four Recent chats, then Copilot's actions under All before anything is typed, with the first note highlighted and nothing sent to Miyo (${HOME_ISSUE})`, () => {
        const search = jest.fn();
        const recent = ["A.md", "B.md", "C.md", "D.md"].map((path) => match(path));
        const modal = openOnHome(search, recent);

        expect(dialog(modal).getByRole("radio", { checked: true }).textContent).toBe("All");
        expect(dialog(modal).getByRole("combobox").getAttribute("placeholder")).toBe(
          "Search notes, chats and more..."
        );
        expect(groups(modal)).toEqual([
          ["Recently edited", "A", "B", "C"],
          [
            "Recent chats",
            "Launch video planFall launch",
            "Launch email draftArchived2mo",
            "Pricing page copy",
            "Q1 roadmap review",
          ],
          [
            "Actions",
            "New chat",
            "New teammate",
            "New project",
            "Open Relevant Notes",
            "Copilot settings",
          ],
        ]);
        expect(highlighted(modal)).toBe("A");
        expect(previewed(modal)).toBe("A.md");
        expect(search).not.toHaveBeenCalled();
      });

      it(`on the new home, leaves out Recently edited and Recent chats before anything is typed when there are no files or chats to list (${HOME_ISSUE})`, () => {
        const modal = openOnHome(jest.fn(), EMPTY_MIYO_NOTE_MATCHES, homeWith({ chats: [] }));

        expect(headings(modal)).toEqual(["Actions"]);
      });

      it.each([
        {
          type: "Notes",
          rows: [["Recently edited", "Anow", "Bnow", "Cnow", "Dnow"]],
        },
        {
          type: "Chats",
          rows: [
            [
              "Recent chats",
              "Launch video planFall launch",
              "Launch email draftArchived2mo",
              "Pricing page copy",
              "Q1 roadmap review",
              "Offsite agenda",
            ],
          ],
        },
        { type: "Actions", rows: [ACTIONS.map(({ title }) => title)] },
        { type: "Teammates", rows: [["Maya", "Launch writer"]] },
        { type: "Projects", rows: [["Fall launch", "Trip to Kyoto"]] },
      ])(
        `on the new home, lists every $type before anything is typed, with no group but the recent notes and chats named (${HOME_ISSUE})`,
        ({ type, rows }) => {
          const recent = ["A.md", "B.md", "C.md", "D.md"].map((path) => match(path));
          const modal = openOnHome(jest.fn(), recent);

          pickType(modal, type);

          expect(groups(modal)).toEqual(rows);
          const named = type === "Notes" || type === "Chats";
          expect(highlighted(modal)).toBe(rows[0][named ? 1 : 0]);
        }
      );

      it(`on the new home, says how long ago each note was edited once Notes is picked with nothing typed, and shows no edit time under All (${HOME_ISSUE})`, () => {
        const hour = 60 * 60 * 1000;
        const recent = [
          {
            file: vaultFile("Plan.md", Date.now() - 20 * 60 * 1000),
            miyoScore: null,
            snippet: null,
          },
          { file: vaultFile("Retro.md", Date.now() - 26 * hour), miyoScore: null, snippet: null },
        ];
        const modal = openOnHome(jest.fn(), recent);
        expect(groups(modal)[0]).toEqual(["Recently edited", "Plan", "Retro"]);

        pickType(modal, "Notes");

        expect(groups(modal)).toEqual([["Recently edited", "Plan20m", "Retro1d"]]);
      });

      it.each([
        ["Notes", "Search notes..."],
        ["Chats", "Search chats..."],
        ["Actions", "Search actions..."],
        ["Teammates", "Search teammates..."],
        ["Projects", "Search projects..."],
        ["All", "Search notes, chats and more..."],
      ])(
        `on the new home, hints at what the search box finds once %s is picked (${HOME_ISSUE})`,
        (type, hint) => {
          const modal = openOnHome(jest.fn());
          pickType(modal, type === "All" ? "Notes" : type);
          pickType(modal, type);

          expect(dialog(modal).getByRole("combobox").getAttribute("placeholder")).toBe(hint);
          expect(COPILOT_SEARCH_TYPE_PLACEHOLDERS.all).toBe("Search notes, chats and more...");
        }
      );

      it("puts Miyo setup immediately after the local notes in All and inside the scrolling Notes pane, away from recent chats (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const modal = openOnHomeWithoutMiyo();
        expect(dialog(modal).queryByText(MIYO_SETUP)).toBeNull();
        await searchAndWait(modal, "launch");
        expect(headings(modal)).toEqual(["Notes", "Chats", "Teammates", "Projects"]);
        const notes = dialog(modal).getByRole("group", { name: "Notes" });
        expect(within(notes).getByRole("option").nextElementSibling).toBe(
          within(notes).getByRole("button", { name: MIYO_SETUP })
        );
        pickType(modal, "Notes");
        expect(groups(modal)).toEqual([["Launch"]]);
        expect(dialog(modal).queryByText("Download Miyo")).toBeNull();
        expect(dialog(modal).queryByText(/AI boost/)).toBeNull();
        const setup = dialog(modal).getByRole("button", { name: MIYO_SETUP });
        expect(dialog(modal).getByRole("listbox").nextElementSibling).toBe(setup);
        fireEvent.click(setup);
        expect(openCopilotSettings).toHaveBeenCalledWith(modal.app, expect.anything(), "miyo");
      });
      it("restarts a local search when Notes is picked after leaving All before the scan started (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const modal = openOnHomeWithoutMiyo();
        const pending = type(modal, "launch");
        pickType(modal, "Chats");
        await act(() => pending);
        pickType(modal, "Notes");
        await searchAndWait(modal, "launch");
        expect(shown(modal)).toEqual(["Launch"]);
      });
      it("starts with AI boost off and never reranks a query before consent (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const { app } = appWithLeaf();
        jest.mocked(app.loadLocalStorage).mockReturnValue(null);
        const booster = idleBooster();
        const modal = openModal(
          jest.fn().mockResolvedValue([match("Launch.md")]),
          booster,
          app,
          [],
          homeWith()
        );
        await searchAndWait(modal, "launch");
        expect(dialog(modal).getByRole("button", { name: "Turn on AI boost" })).toBeTruthy();
        expect(booster.rerank).not.toHaveBeenCalled();
        expect(mockAuthorize).not.toHaveBeenCalled();
        expect(shown(modal)).toContain("Launch");
        pickType(modal, "Chats");
        expect(dialog(modal).queryByText(/AI boost/)).toBeNull();
      });
      it("shows no AI boost control and never reranks while AI boost search is switched off, even with this device's consent saved (https://github.com/Brevilabs/obsidian-copilot-private/issues/1193)", async () => {
        const { app } = appWithLeaf();
        jest.mocked(app.loadLocalStorage).mockReturnValue(true);
        setSettings({ aiBoostSearch: false });
        try {
          const booster = idleBooster();
          const modal = openModal(
            jest.fn().mockResolvedValue([match("Launch.md")]),
            booster,
            app,
            [],
            homeWith()
          );
          pickType(modal, "Notes");
          await searchAndWait(modal, "launch");
          expect(shown(modal)).toEqual(["Launch"]);
          expect(dialog(modal).queryByText(/AI boost/)).toBeNull();
          expect(booster.rerank).not.toHaveBeenCalled();
        } finally {
          setSettings({ aiBoostSearch: true });
        }
      });
      it("checks access before choosing the upgrade dialog and never enables on denial (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const { app } = appWithLeaf();
        jest.mocked(app.loadLocalStorage).mockReturnValue(null);
        const modal = openModal(jest.fn(), idleBooster(), app, [], homeWith());
        pickType(modal, "Notes");
        mockAuthorize.mockClear().mockResolvedValueOnce(false);
        const button = dialog(modal).getByRole("button", { name: "Turn on AI boost" });
        await act(async () => {
          fireEvent.click(button);
          fireEvent.click(button);
          expect(mockPrompt).not.toHaveBeenCalled();
        });
        expect(mockAuthorize.mock.calls).toEqual([[app, "ai_boost_attempt"]]);
        expect(mockPrompt).toHaveBeenCalledWith(false, expect.any(Function));
        expect(app.saveLocalStorage).not.toHaveBeenCalledWith(expect.any(String), true);
      });
      it("refuses consent if access is lost before saving (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const { app } = appWithLeaf();
        jest.mocked(app.loadLocalStorage).mockReturnValue(null);
        const modal = openModal(jest.fn(), idleBooster(), app, [], homeWith());
        pickType(modal, "Notes");
        await act(async () => {
          fireEvent.click(dialog(modal).getByRole("button", { name: "Turn on AI boost" }));
        });
        mockAuthorize.mockResolvedValueOnce(false);
        await act(async () => {
          mockPrompt.mock.calls[0][1]();
        });
        expect(app.saveLocalStorage).not.toHaveBeenCalledWith(expect.any(String), true);
      });
      it("saves confirmed consent when search closes before the access check answers (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const { app } = appWithLeaf();
        jest.mocked(app.loadLocalStorage).mockReturnValue(null);
        const modal = openModal(jest.fn(), idleBooster(), app, [], homeWith());
        pickType(modal, "Notes");
        await act(async () => {
          fireEvent.click(dialog(modal).getByRole("button", { name: "Turn on AI boost" }));
        });
        let grant: (granted: boolean) => void = () => {};
        mockAuthorize.mockReturnValueOnce(new Promise((resolve) => (grant = resolve)));
        mockPrompt.mock.calls[0][1]();
        closeModal(modal);
        await act(async () => grant(true));
        expect(app.saveLocalStorage).toHaveBeenCalledWith(expect.any(String), true);
      });
      it("asks before enabling, then remembers consent in the same vault when search reopens (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const { app } = appWithLeaf();
        jest.mocked(app.loadLocalStorage).mockReturnValue(null);
        jest.mocked(app.saveLocalStorage).mockImplementation((_key, v) => {
          jest.mocked(app.loadLocalStorage).mockReturnValue(v);
        });
        const booster = idleBooster();
        const modal = openModal(jest.fn(), booster, app, [], homeWith());
        pickType(modal, "Notes");
        mockAuthorize.mockClear();
        await act(async () => {
          fireEvent.click(dialog(modal).getByRole("button", { name: "Turn on AI boost" }));
        });
        expect(mockAuthorize.mock.calls).toEqual([[app, "ai_boost_attempt"]]);
        expect(mockPrompt).toHaveBeenCalledWith(true, expect.any(Function));
        expect(app.saveLocalStorage).not.toHaveBeenCalledWith(expect.any(String), true);
        await act(async () => {
          mockPrompt.mock.calls[0][1]();
        });
        expect(mockAuthorize.mock.calls).toEqual([
          [app, "ai_boost_attempt"],
          [app, "ai_boost_enable"],
        ]);
        expect(dialog(modal).getByRole("button", { name: "AI boost" })).toBeTruthy();
        closeModal(modal);
        const reopened = openModal(
          jest.fn().mockResolvedValue([match("Launch.md")]),
          booster,
          app,
          [],
          homeWith()
        );
        await searchAndWait(reopened, "launch");
        expect(booster.rerank).toHaveBeenCalledTimes(1);
      });
      it("drops consent saved before access lapsed, so Keep off keeps boost off when the access check restores access (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const { app } = appWithLeaf();
        jest.mocked(app.loadLocalStorage).mockReturnValue(true);
        jest.mocked(app.saveLocalStorage).mockImplementation((_key, v) => {
          jest.mocked(app.loadLocalStorage).mockReturnValue(v);
        });
        mockHasBoostGrant = false;
        mockAuthorize.mockImplementationOnce(async () => {
          mockHasBoostGrant = true;
          return true;
        });
        const booster = idleBooster();
        const modal = openModal(
          jest.fn().mockResolvedValue([match("Launch.md")]),
          booster,
          app,
          [],
          homeWith()
        );
        pickType(modal, "Notes");
        await act(async () => {
          fireEvent.click(dialog(modal).getByRole("button", { name: "Turn on AI boost" }));
        });
        expect(mockPrompt).toHaveBeenCalledWith(true, expect.any(Function));
        await searchAndWait(modal, "launch");
        expect(booster.rerank).not.toHaveBeenCalled();
        expect(dialog(modal).getByRole("button", { name: "Turn on AI boost" })).toBeTruthy();
      });
      it("turns boost off without a dialog and restores unscored results for the same query in Notes and All (https://github.com/Brevilabs/obsidian-copilot-private/issues/1143)", async () => {
        const { app } = appWithLeaf();
        jest.mocked(app.saveLocalStorage).mockImplementation((_key, v) => {
          jest.mocked(app.loadLocalStorage).mockReturnValue(v);
        });
        const booster = boosterAnswering(
          Promise.resolve([scored("Release dates.md", 0.96), scored("Launch ideas.md", 0.64)])
        );
        const modal = openModal(
          jest.fn().mockResolvedValue([match("Launch ideas.md"), match("Release dates.md")]),
          booster,
          app,
          [],
          homeWith()
        );
        await searchAndWait(modal, "launch");
        expect(groups(modal)[0]).toEqual(["Notes", "Release dates96%", "Launch ideas64%"]);
        fireEvent.click(dialog(modal).getByRole("button", { name: "AI boost" }));
        await typeAndWait(modal, "launch");
        expect(mockPrompt).not.toHaveBeenCalled();
        expect(groups(modal)[0]).toEqual(["Notes", "Launch ideas", "Release dates"]);
        pickType(modal, "Notes");
        expect(shown(modal)).toEqual(["Launch ideas", "Release dates"]);
        await searchAndWait(modal, "updated");
        expect(dialog(modal).getByRole("button", { name: "Turn on AI boost" })).toBeTruthy();
        expect(booster.rerank).toHaveBeenCalledTimes(1);
      });
    });

    describe("search()", () => {
      it(`on the new home, lists the typed query's Notes, Chats, Actions, Teammates and Projects in that order under All, with the first note highlighted and previewed (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(jest.fn().mockResolvedValue([match("Launch/Launch plan.md")]));

        await searchAndWait(modal, "launch");

        expect(groups(modal)).toEqual([
          ["Notes", "Launch planLaunch"],
          ["Chats", "Launch video planFall launch", "Launch email draftArchived2mo"],
          ["Teammates", "Launch writer"],
          ["Projects", "Fall launch"],
        ]);
        expect(previewed(modal)).toBe("Launch/Launch plan.md");
      });

      it.each([
        { empty: "notes", lists: {}, notes: [] },
        { empty: "chats", lists: { chats: [] }, notes: ["Settings.md"] },
        { empty: "actions", lists: { actions: [] }, notes: ["Settings.md"] },
        { empty: "teammates", lists: { teammates: [] }, notes: ["Settings.md"] },
        { empty: "projects", lists: { projects: [] }, notes: ["Settings.md"] },
      ])(
        `on the new home, keeps All's groups in their fixed order and leaves out the group with no match, heading included, when $empty match nothing (${HOME_ISSUE})`,
        async ({ lists, notes }) => {
          const everyType: HomeLists = {
            chats: [entry("Settings tour")],
            actions: ACTIONS,
            teammates: [entry("Settings expert")],
            projects: [entry("Settings redesign")],
            ...lists,
          };
          const modal = openOnHome(
            jest.fn().mockResolvedValue(notes.map((path) => match(path))),
            EMPTY_MIYO_NOTE_MATCHES,
            homeWith(everyType)
          );

          await searchAndWait(modal, "settings");

          const expected = [
            notes.length > 0 && "Notes",
            everyType.chats?.length && "Chats",
            everyType.actions?.length && "Actions",
            everyType.teammates?.length && "Teammates",
            everyType.projects?.length && "Projects",
          ].filter(Boolean);
          expect(headings(modal)).toEqual(expected);
          expect(expected).toHaveLength(4);
        }
      );

      it(`on the new home, keeps the whole list exactly as it was, dimmed and with the spinner, while the notes for the typed words are searched, then replaces it in one step, undimmed, with its first row highlighted (${HOME_ISSUE})`, async () => {
        const miyo = deferred();
        const modal = openOnHome(jest.fn().mockReturnValue(miyo.promise), [match("Old.md")]);
        press(modal, "ArrowDown");
        const before = groups(modal);
        expect(isDimmed(modal)).toBe(false);

        const typed = type(modal, "launch");
        await settle();

        expect(groups(modal)).toEqual(before);
        expect(highlighted(modal)).toBe("Launch video planFall launch");
        expect(hasSpinner(modal)).toBe(true);
        expect(isDimmed(modal)).toBe(true);
        miyo.resolve([match("Launch plan.md"), match("Shot list.md")]);
        await act(() => typed);

        expect(headings(modal)).toEqual(["Notes", "Chats", "Teammates", "Projects"]);
        expect(groups(modal)[0]).toEqual(["Notes", "Launch plan", "Shot list"]);
        expect(highlighted(modal)).toBe("Launch plan");
        expect(hasSpinner(modal)).toBe(false);
        expect(isDimmed(modal)).toBe(false);
      });

      it(`on the new home, drops an older query's note search when a newer query is typed, so only the newest query's notes land (${HOME_ISSUE})`, async () => {
        const older = deferred();
        const newer = deferred();
        const search = jest
          .fn()
          .mockReturnValueOnce(older.promise)
          .mockReturnValueOnce(newer.promise);
        const modal = openOnHome(search);
        const first = type(modal, "lau");
        const second = type(modal, "launch");

        older.resolve([match("Laundry.md")]);
        newer.resolve([match("Launch plan.md")]);
        await settle();
        await act(() => Promise.all([first, second]));

        expect(groups(modal)[0]).toEqual(["Notes", "Launch plan"]);
        expect(shown(modal)).not.toContain("Laundry");
      });

      it(`on the new home, lists a type that does not search notes from the device on every keystroke, never dimmed and never asking Miyo (${HOME_ISSUE})`, async () => {
        const search = jest.fn().mockReturnValue(deferred().promise);
        const modal = openOnHome(search);
        pickType(modal, "Chats");

        void type(modal, "off");
        expect(groups(modal)).toEqual([["Offsite agenda"]]);
        void type(modal, "launch");

        expect(groups(modal)).toEqual([
          ["Launch video planFall launch", "Launch email draftArchived2mo"],
        ]);
        expect(hasSpinner(modal)).toBe(false);
        expect(isDimmed(modal)).toBe(false);
        await settle();
        expect(search).not.toHaveBeenCalled();
      });

      it(`on the new home, keeps the typed words when another type is picked and lists only that type's matches with no heading (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(jest.fn().mockResolvedValue([match("Launch plan.md")]));
        await searchAndWait(modal, "launch");

        pickType(modal, "Projects");

        expect(dialog(modal).getByRole<HTMLInputElement>("combobox").value).toBe("launch");
        expect(groups(modal)).toEqual([["Fall launch"]]);
        expect(highlighted(modal)).toBe("Fall launch");
      });

      it(`on the new home, shows the notes already found for the typed words at once when All or Notes is picked again, without asking Miyo again (${HOME_ISSUE})`, async () => {
        const search = jest.fn().mockResolvedValue([match("Launch plan.md")]);
        const modal = openOnHome(search);
        await searchAndWait(modal, "launch");
        pickType(modal, "Chats");

        pickType(modal, "Notes");

        expect(groups(modal)).toEqual([["Launch plan"]]);
        expect(search).toHaveBeenCalledTimes(1);
      });

      it(`on the new home, waits for the notes, dimmed, once Notes is picked after typing under a type that does not search them (${HOME_ISSUE})`, async () => {
        const miyo = deferred();
        const search = jest.fn().mockReturnValue(miyo.promise);
        const modal = openOnHome(search);
        pickType(modal, "Chats");
        await typeAndWait(modal, "launch");
        const chats = groups(modal);

        pickType(modal, "Notes");
        expect(groups(modal)).toEqual(chats);
        expect(hasSpinner(modal)).toBe(true);
        expect(isDimmed(modal)).toBe(true);
        miyo.resolve([match("Launch plan.md")]);
        await settle();

        expect(groups(modal)).toEqual([["Launch plan"]]);
        expect(search).toHaveBeenCalledWith("launch");
      });

      it(`on the new home, leaves a type that does not search notes and its highlight unchanged when the notes searched under All land, and shows them at once when All is picked again (${HOME_ISSUE})`, async () => {
        const miyo = deferred();
        const search = jest.fn().mockReturnValue(miyo.promise);
        const modal = openOnHome(search);
        const typed = type(modal, "launch");
        pickType(modal, "Chats");
        press(modal, "ArrowDown");
        const chats = groups(modal);
        expect(highlighted(modal)).toBe("Launch email draftArchived2mo");
        expect(hasSpinner(modal)).toBe(false);

        miyo.resolve([match("Launch plan.md")]);
        await settle();
        await act(() => typed);
        expect(groups(modal)).toEqual(chats);
        expect(highlighted(modal)).toBe("Launch email draftArchived2mo");

        pickType(modal, "All");
        expect(groups(modal)[0]).toEqual(["Notes", "Launch plan"]);
        expect(search).toHaveBeenCalledTimes(1);
      });

      it(`on the new home, lists at most the top 5 matches of each type under All, notes AI boost did not score included, and every match once a single type is picked (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(jest.fn().mockResolvedValue(sixNotes()), [], sixOfEachType());

        await searchAndWait(modal, "launch");

        expect(groups(modal).map(([heading, ...rows]) => [heading, rows.length])).toEqual([
          ["Notes", 5],
          ["Chats", 5],
          ["Actions", 5],
          ["Teammates", 5],
          ["Projects", 5],
        ]);
        expect(groups(modal)[1].slice(1)).toEqual(SIX.slice(0, 5).map((n) => `Launch chat ${n}`));
        expect(shown(modal)).toHaveLength(25);
        for (const label of ["Notes", "Chats", "Actions", "Teammates", "Projects"]) {
          pickType(modal, label);
          expect(shown(modal)).toHaveLength(6);
        }
      });

      it(`on the new home, lists under All the five best notes that pass the ${NOTE_MATCH_MIN_PERCENT}% cut, and every note that passes it under Notes (${HOME_ISSUE})`, async () => {
        const rows = [
          scored("Launch plan.md", 0.91),
          scored("Launch video.md", 0.84),
          scored("Laundry.md", 0.05),
          scored("Launch email.md", 0.62),
          scored("Launch budget.md", 0.4),
          scored("Launch risks.md", 0.22),
          scored("Launch party.md", 0.12),
          scored("Lantern.md", 0.03),
        ];
        const modal = openOnHome(
          jest.fn().mockResolvedValue(rows),
          EMPTY_MIYO_NOTE_MATCHES,
          homeWith(),
          boosterAnswering(Promise.resolve(rows))
        );

        await searchAndWait(modal, "launch");
        expect(groups(modal)[0]).toEqual([
          "Notes",
          "Launch plan91%",
          "Launch video84%",
          "Launch email62%",
          "Launch budget40%",
          "Launch risks22%",
        ]);
        pickType(modal, "Notes");

        expect(shown(modal)).toEqual([
          "Launch plan91%",
          "Launch video84%",
          "Launch email62%",
          "Launch budget40%",
          "Launch risks22%",
          "Launch party12%",
        ]);
      });

      it(`on the new home, lists a note AI boost scored ${NOTE_MATCH_MIN_PERCENT}% and leaves out one scored 9%, in All and in Notes, while a note it did not score stays (${HOME_ISSUE})`, async () => {
        const rows = [
          scored("Launch plan.md", 0.92),
          scored("Launch checklist.md", 0.1),
          scored("Laundry.md", 0.09),
          match("Lantern.md"),
        ];
        const modal = openOnHome(
          jest.fn().mockResolvedValue(rows),
          EMPTY_MIYO_NOTE_MATCHES,
          homeWith(),
          boosterAnswering(Promise.resolve(rows))
        );

        await searchAndWait(modal, "launch");
        expect(groups(modal)[0]).toEqual([
          "Notes",
          "Launch plan92%",
          "Launch checklist10%",
          "Lantern",
        ]);
        pickType(modal, "Notes");

        expect(groups(modal)).toEqual([["Launch plan92%", "Launch checklist10%", "Lantern"]]);
        expect(NOTE_MATCH_MIN_PERCENT).toBe(10);
      });

      it(`on the new home, keeps a note AI boost did not score, with no percentage, when AI boost fails or leaves the row out (${HOME_ISSUE})`, async () => {
        const rows = [scored("Launch plan.md", 0.92), match("Laundry.md")];
        const partly = openOnHome(
          jest.fn().mockResolvedValue(rows),
          EMPTY_MIYO_NOTE_MATCHES,
          homeWith(),
          boosterAnswering(Promise.resolve(rows))
        );
        await searchAndWait(partly, "launch");
        expect(groups(partly)[0]).toEqual(["Notes", "Launch plan92%", "Laundry"]);

        const failed = openOnHome(jest.fn().mockResolvedValue([match("Laundry.md")]));
        await searchAndWait(failed, "launch");
        expect(groups(failed)[0]).toEqual(["Notes", "Laundry"]);
      });

      it(`on the new home, leaves out Notes once Miyo finds no note for the typed words, keeping the other groups (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(jest.fn().mockResolvedValue(EMPTY_MIYO_NOTE_MATCHES));

        await searchAndWait(modal, "launch");

        expect(headings(modal)).toEqual(["Chats", "Teammates", "Projects"]);
      });

      it(`on the new home, shows one No results. line and no group when nothing matches the typed words anywhere, and Enter opens nothing (${HOME_ISSUE})`, async () => {
        const modal = openOnHome(jest.fn().mockResolvedValue(EMPTY_MIYO_NOTE_MATCHES));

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
        `on the new home, says what is wrong in the Notes group's place and keeps the other types' matches when $state (${HOME_ISSUE})`,
        async ({ error, message }) => {
          const modal = openOnHome(jest.fn().mockRejectedValue(error));

          await searchAndWait(modal, "launch");

          expect(groups(modal)).toEqual([
            ["Notes", message],
            ["Chats", "Launch video planFall launch", "Launch email draftArchived2mo"],
            ["Teammates", "Launch writer"],
            ["Projects", "Fall launch"],
          ]);
          const notesOnly = openOnHome(jest.fn().mockRejectedValue(error));
          pickType(notesOnly, "Notes");
          await searchAndWait(notesOnly, "launch");
          expect(groups(notesOnly)).toEqual([[message]]);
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

      it("shows AI boost's score as a whole percentage, colored strong at 80% or more (https://github.com/Brevilabs/obsidian-copilot-private/issues/1147)", async () => {
        await expect(scoreShown(0.91)).resolves.toEqual({ text: "91%", tone: "strong" });
      });

      it("colors a score from 60% up to 77% as a possible match", async () => {
        await expect(scoreShown(0.66)).resolves.toEqual({ text: "66%", tone: "possible" });
      });

      it("keeps a score below 60% in the muted text color rather than a warning color", async () => {
        await expect(scoreShown(0.32)).resolves.toEqual({ text: "32%", tone: "weak" });
      });

      it("colors a row by the percentage it shows, so 79.5% reads 80% and is strong while 79.4% reads 79% and is possible", async () => {
        await expect(scoreShown(0.795)).resolves.toEqual({ text: "80%", tone: "strong" });
        await expect(scoreShown(0.794)).resolves.toEqual({ text: "79%", tone: "possible" });
      });

      it("colors a row by the percentage it shows, so 39.5% reads 40% and is possible while 39.4% reads 39% and is muted", async () => {
        await expect(scoreShown(0.395)).resolves.toEqual({ text: "40%", tone: "possible" });
        await expect(scoreShown(0.394)).resolves.toEqual({ text: "39%", tone: "weak" });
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

      it("asks for another search first instead of saying Miyo is unavailable when Miyo answers too slowly (https://github.com/logancyang/obsidian-copilot/issues/4979)", async () => {
        const modal = openModal(
          jest.fn().mockRejectedValue(new TimeoutError("Miyo note search", 8000))
        );

        await typeAndWait(modal, "query");

        expect(emptyText(modal)).toBe(COPILOT_SEARCH_SLOW);
      });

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
