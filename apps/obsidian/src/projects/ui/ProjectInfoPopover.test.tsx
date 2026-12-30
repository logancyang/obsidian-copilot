import { buildTurnFileChange } from "@/agentMode/session/turnFileChanges";
import type { AgentChatMessage, TurnFileChange } from "@/agentMode/session/types";
import {
  ChatProjectButton,
  HomeProjectButton,
  ProjectInfoPanel,
} from "@/projects/ui/ProjectInfoPopover";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import type { ProjectConfig } from "@/aiParams";
import { AppContext } from "@/context";
import { updateCachedProjectRecords } from "@/projects/state";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App, EventRef, TAbstractFile, TFile, TFolder } from "obsidian";
import React from "react";

const PROJECT_FOLDER = "copilot/projects/Q4 Launch";
const ISSUE_1137 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1137";
const ISSUE_1170 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1170";
const ISSUE_1183 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1183";
const mockRowActions = {
  edit: jest.fn(),
  reveal: jest.fn(),
  archive: jest.fn(),
  remove: jest.fn(),
};
jest.mock("@/projects/ui/AgentProjectRowActions", () => ({
  projectRowActions: () => mockRowActions,
}));

const PROJECT: ProjectConfig = {
  id: "q4",
  name: "Q4 Launch",
  systemPrompt: "",
  contextSource: {},
  created: 0,
  UsageTimestamps: 0,
};

function change(path: string, before: string | null, after: string | null): TurnFileChange {
  const built = buildTurnFileChange(path, before, after);
  if (!built) throw new Error(`no change for ${path}`);
  return built;
}

function turn(id: string, fileChanges?: TurnFileChange[]): AgentChatMessage {
  return { id, sender: "ai", timestamp: null, isVisible: true, message: "", fileChanges };
}

function makeFile(path: string): TFile {
  return new (TFile as unknown as new (path: string) => TFile)(path);
}

function makeFolder(path: string, children: TAbstractFile[]): TFolder {
  const folder = new (TFolder as unknown as new (path: string) => TFolder)(path);
  (folder as unknown as { children: TAbstractFile[] }).children = children;
  return folder;
}

function setProjectFolder(folderPath: string): void {
  updateCachedProjectRecords([
    {
      folderName: folderPath.split("/").pop()!,
      filePath: `${folderPath}/project.md`,
      project: PROJECT,
    },
  ]);
}

function makeApp(entries: TAbstractFile[]) {
  const byPath = new Map<string, TAbstractFile>();
  const index = (entry: TAbstractFile): void => {
    byPath.set(entry.path, entry);
    if (entry instanceof TFolder) entry.children.forEach(index);
  };
  entries.forEach(index);
  const openFile = jest.fn().mockResolvedValue(undefined);
  const events = { on: () => ({}) as EventRef, offref: () => {} };
  const app = {
    vault: {
      ...events,
      getAbstractFileByPath: (path: string) => byPath.get(path) ?? null,
      getFiles: () => [...byPath.values()].filter((entry) => entry instanceof TFile),
    },
    metadataCache: events,
    workspace: { iterateAllLeaves: () => {}, getLeaf: () => ({ openFile }) },
  } as unknown as App;
  return { app, openFile, add: index };
}

function projectFolderFixture(folderPath = PROJECT_FOLDER) {
  return makeFolder(folderPath, [
    makeFile(`${folderPath}/project.md`),
    makeFolder(`${folderPath}/outputs`, [makeFile(`${folderPath}/outputs/timeline.md`)]),
    makeFile(`${folderPath}/brief.md`),
  ]);
}

function changedRows(): string[] {
  return within(screen.getByRole("region", { name: "Changed in this chat" }))
    .queryAllByRole("button")
    .map((row) => row.textContent ?? "");
}

function sectionTitles(): string[] {
  return screen
    .getAllByRole("region")
    .map((region) => region.getAttribute("aria-labelledby") ?? "")
    .map((id) => document.getElementById(id)?.textContent ?? "");
}

beforeAll(installRadixMenuPolyfills);

beforeEach(() => setProjectFolder(PROJECT_FOLDER));

afterEach(() => updateCachedProjectRecords([]));

describe("ProjectInfoPopover", () => {
  describe("ProjectInfoPanel()", () => {
    it(`inside a chat on the Copilot home, lists each changed file by name with its change and only the line counts that are not zero, and shows a file's folder only when another changed file has the same name (${ISSUE_1137})`, () => {
      render(
        <ProjectInfoPanel
          changes={[
            change(`${PROJECT_FOLDER}/outputs/timeline.md`, null, "week 1\nweek 2\n"),
            change(`${PROJECT_FOLDER}/brief.md`, "one\ntwo\n", "one\nTWO\nthree\n"),
            change(`${PROJECT_FOLDER}/draft.md`, "old\n", null),
            change(`${PROJECT_FOLDER}/outputs/brief.md`, "a\n", "a\nb\n"),
          ]}
          onOpenFile={() => {}}
        >
          {null}
        </ProjectInfoPanel>
      );

      expect(changedRows()).toEqual([
        "timeline.mdnew+2",
        `brief.md${PROJECT_FOLDER}/edited+2−1`,
        "draft.mddeleted−1",
        `brief.md${PROJECT_FOLDER}/outputs/edited+1`,
      ]);
    });

    it("says nothing has changed yet when the chat has changed no file — https://github.com/Brevilabs/obsidian-copilot-private/issues/839", () => {
      render(
        <ProjectInfoPanel changes={[]} onOpenFile={() => {}}>
          {null}
        </ProjectInfoPanel>
      );

      expect(changedRows()).toEqual([]);
      expect(screen.getByText("No files changed in this chat yet.")).toBeTruthy();
    });

    it("opens a clicked file by its vault path, in a new tab when the click asks for one", () => {
      const onOpenFile = jest.fn();
      render(
        <ProjectInfoPanel
          changes={[change(`${PROJECT_FOLDER}/brief.md`, "a\n", "b\n")]}
          onOpenFile={onOpenFile}
        >
          {null}
        </ProjectInfoPanel>
      );

      fireEvent.click(screen.getByRole("button", { name: /brief\.md/ }));
      fireEvent.click(screen.getByRole("button", { name: /brief\.md/ }), { metaKey: true });

      expect(onOpenFile.mock.calls).toEqual([
        [`${PROJECT_FOLDER}/brief.md`, false],
        [`${PROJECT_FOLDER}/brief.md`, "tab"],
      ]);
    });
  });

  describe("ChatProjectButton()", () => {
    function renderButton(app: App, messages: AgentChatMessage[]) {
      const container = document.createElement("div");
      document.body.appendChild(container);
      render(
        <AppContext.Provider value={app}>
          <ChatProjectButton project={PROJECT} messages={messages} container={container} />
        </AppContext.Provider>
      );
    }

    function openList(name: RegExp): void {
      fireEvent.click(screen.getByRole("button", { name }));
    }

    it(`names the chat's project with how many files the chat changed (${ISSUE_1137})`, () => {
      const { app } = makeApp([projectFolderFixture()]);
      renderButton(app, [turn("first", [change(`${PROJECT_FOLDER}/brief.md`, "a\n", "b\n")])]);

      expect(screen.getByRole("button", { name: "Q4 Launch 1 changed" })).toBeTruthy();
    });

    it(`keeps the list open under a dialog opened from it, as Link context's pickers, and while focus moves to the chat's input, and closes it on a click elsewhere or Escape (${ISSUE_1137})`, async () => {
      jest.useFakeTimers();
      const { app } = makeApp([projectFolderFixture()]);
      renderButton(app, [turn("reply")]);
      const dialog = document.body.appendChild(document.createElement("div"));
      dialog.className = "modal-container";
      const picker = dialog.appendChild(document.createElement("input"));
      const elsewhere = document.body.appendChild(document.createElement("button"));
      openList(/Q4 Launch/);
      act(() => jest.runOnlyPendingTimers());

      fireEvent.pointerDown(picker);
      act(() => picker.focus());
      fireEvent.keyDown(picker, { key: "Escape" });
      act(() => elsewhere.focus());
      expect(screen.getByRole("dialog", { name: "Project info for Q4 Launch" })).toBeTruthy();

      dialog.remove();
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
      openList(/Q4 Launch/);
      act(() => jest.runOnlyPendingTimers());
      fireEvent.pointerDown(elsewhere);
      expect(screen.queryByRole("dialog")).toBeNull();
      elsewhere.remove();
      jest.useRealTimers();
    });

    it(`starts the project button at the chat controls' own inset, in line with the input, as board Ver2A-Chat-Project draws it (${ISSUE_1137})`, () => {
      const { app } = makeApp([projectFolderFixture()]);
      renderButton(app, []);

      expect(screen.getByRole("button", { name: "Q4 Launch" }).className).not.toMatch(/-tw-ml-/);
    });

    it(`names only the project while the chat has changed no file (${ISSUE_1137})`, () => {
      const { app } = makeApp([projectFolderFixture()]);
      renderButton(app, [turn("reply")]);

      expect(screen.getByRole("button", { name: "Q4 Launch" })).toBeTruthy();
    });

    it(`opens the files the chat changed, the project folder and Linked with Link context beside it, then Project settings and Reveal in vault, with no Open project (${ISSUE_1137})`, async () => {
      const { app } = makeApp([projectFolderFixture()]);
      renderButton(app, [turn("first", [change(`${PROJECT_FOLDER}/brief.md`, "a\n", "b\n")])]);

      openList(/Q4 Launch/);
      const list = await screen.findByRole("dialog", { name: "Project info for Q4 Launch" });

      expect(sectionTitles()).toEqual(["Changed in this chat", "Project folder", "Linked"]);
      expect(changedRows()[0]).toMatch(/^brief\.md/);
      expect(
        within(screen.getByRole("region", { name: "Linked" })).getByRole("button", {
          name: "Link context",
        })
      ).toBeTruthy();
      expect(within(list).queryByText("Open project")).toBeNull();
      fireEvent.click(within(list).getByRole("button", { name: "Project settings" }));
      await waitFor(() => expect(mockRowActions.edit).toHaveBeenCalled());
      expect(screen.queryByRole("dialog")).toBeNull();

      openList(/Q4 Launch/);
      fireEvent.click(await screen.findByRole("button", { name: "Reveal in vault" }));
      await waitFor(() => expect(mockRowActions.reveal).toHaveBeenCalled());
    });

    it("caps the list's height and scrolls only the files, so Project settings and Reveal in vault stay in view however many files there are", async () => {
      const files = Array.from({ length: 60 }, (_, i) =>
        makeFile(`${PROJECT_FOLDER}/note-${i}.md`)
      );
      const { app } = makeApp([makeFolder(PROJECT_FOLDER, files)]);
      renderButton(app, [turn("reply")]);

      openList(/Q4 Launch/);
      const list = await screen.findByRole("dialog", { name: "Project info for Q4 Launch" });
      const scroller = screen
        .getByRole("region", { name: "Project folder" })
        .closest(".tw-overflow-y-auto");

      expect(list.className).toContain(
        "tw-max-h-[min(400px,var(--radix-popover-content-available-height))]"
      );
      expect(scroller).not.toBeNull();
      expect(list.contains(scroller)).toBe(true);
      expect(scroller).not.toBe(list);
      for (const name of ["Project settings", "Reveal in vault"]) {
        expect(scroller?.contains(within(list).getByRole("button", { name }))).toBe(false);
      }
    });

    it(`opens Project settings only once the keyboard is back on the project button, where Obsidian returns it when the dialog closes (${ISSUE_1137})`, async () => {
      const { app } = makeApp([projectFolderFixture()]);
      renderButton(app, [turn("reply")]);
      let focusedAtOpen: Element | null = null;
      mockRowActions.edit.mockImplementationOnce(() => {
        focusedAtOpen = document.activeElement;
      });

      openList(/Q4 Launch/);
      fireEvent.click(await screen.findByRole("button", { name: "Project settings" }));

      await waitFor(() => expect(focusedAtOpen).not.toBeNull());
      expect(focusedAtOpen).toBe(screen.getByRole("button", { name: "Q4 Launch" }));
    });

    it(`puts the open list right after its button, so Tab from the button goes into the list and Shift+Tab from the list's first row goes back to the button (${ISSUE_1137})`, async () => {
      const { app } = makeApp([projectFolderFixture()]);
      renderButton(app, [turn("first", [change(`${PROJECT_FOLDER}/brief.md`, "a\n", "b\n")])]);
      const button = screen.getByRole("button", { name: /Q4 Launch/ });

      openList(/Q4 Launch/);
      const list = await screen.findByRole("dialog", { name: "Project info for Q4 Launch" });
      const first = within(list).getAllByRole("button")[0];
      first.focus();
      fireEvent.keyDown(first, { key: "Tab", shiftKey: true });

      expect(button.nextElementSibling?.contains(list)).toBe(true);
      expect(document.activeElement).toBe(button);
      expect(screen.getByRole("dialog")).toBeTruthy();
    });
  });

  describe("HomeProjectButton()", () => {
    function renderHomeButton(app: App) {
      const container = document.body.appendChild(document.createElement("div"));
      const line = container.appendChild(document.createElement("div"));
      container.getBoundingClientRect = () => ({ left: 0, width: 1200 }) as DOMRect;
      line.getBoundingClientRect = () => ({ left: 260, width: 680 }) as DOMRect;
      render(
        <AppContext.Provider value={app}>
          <HomeProjectButton project={PROJECT} container={container} span={line} />
        </AppContext.Provider>
      );
    }

    it(`opens the project folder and Linked with Link context beside it, with no Changed in this chat, then Project settings and Reveal in vault (${ISSUE_1170})`, async () => {
      const { app } = makeApp([projectFolderFixture()]);
      renderHomeButton(app);

      fireEvent.click(screen.getByRole("button", { name: "Project files" }));
      const list = await screen.findByRole("dialog", { name: "Project info for Q4 Launch" });

      expect(sectionTitles()).toEqual(["Project folder", "Linked"]);
      expect(within(list).getByRole("button", { name: "Link context" })).toBeTruthy();
      fireEvent.click(within(list).getByRole("button", { name: "Project settings" }));
      await waitFor(() => expect(mockRowActions.edit).toHaveBeenCalled());

      fireEvent.click(screen.getByRole("button", { name: "Project files" }));
      fireEvent.click(await screen.findByRole("button", { name: "Reveal in vault" }));
      await waitFor(() => expect(mockRowActions.reveal).toHaveBeenCalled());
    });

    it(`puts a Project settings gear right after Project files, which opens the project's settings without opening the list (${ISSUE_1183})`, () => {
      mockRowActions.edit.mockClear();
      const { app } = makeApp([projectFolderFixture()]);
      renderHomeButton(app);
      const files = screen.getByRole("button", { name: "Project files" });
      const gear = screen.getByRole("button", { name: "Project settings" });

      expect(files.nextElementSibling).toBe(gear);
      fireEvent.click(gear);

      expect(mockRowActions.edit).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it(`spans the list across the home's line, as wide as the input, rather than across the whole pane (${ISSUE_1170})`, async () => {
      const { app } = makeApp([projectFolderFixture()]);
      renderHomeButton(app);

      fireEvent.click(screen.getByRole("button", { name: "Project files" }));
      const list = await screen.findByRole("dialog", { name: "Project info for Q4 Launch" });

      expect(list.style.width).toBe("680px");
    });
  });
});
