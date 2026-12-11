import {
  CopilotHomeFilter,
  filterHomeChats,
  NO_FILTER,
  HOME_CHAT_FILTER_STORAGE_KEY,
  NO_PROJECT,
  useFilteredHome,
  useHomeChatFilter,
  type FilterProject,
  type FilterTeammate,
  type HomeChatFilter,
} from "@/agentMode/ui/home/CopilotHomeFilter";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { App } from "obsidian";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1138";

const TEAMMATES = [
  { slug: "coco", name: "Coco", faceSrc: "app://coco" },
  { slug: "maya", name: "Maya", faceSrc: "app://maya" },
];
const PROJECT_NAMES = { fall: "Fall launch", kyoto: "Trip to Kyoto", spring: "Spring campaign" };
const ARCHIVED_PROJECTS = [{ id: "spring", name: "Spring campaign", archivedAt: 1 }];
const PICKER_PROJECTS = [
  { id: "kyoto", name: "Trip to Kyoto" },
  { id: "fall", name: "Fall launch" },
];

function chat(id: string, overrides: Partial<ChatHistoryItem> = {}): ChatHistoryItem {
  return {
    id: `chats/${id}.md`,
    title: id,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    lastAccessedAt: new Date("2026-12-01T10:00:00Z"),
    ...overrides,
  };
}

const ANNOUNCEMENT = chat("announcement", { agent: "coco", projectId: "fall" });
const CUT = chat("cut", { agent: "maya" });
const ROADMAP = chat("roadmap", { agent: "maya", projectId: "kyoto" });
const PLAIN = chat("plain");
const GONE_PROJECT = chat("gone", { agent: "maya", projectId: "deleted-project" });
const GLOBAL = chat("global", { agent: "coco", projectId: "__global__" });
const ALL = [ANNOUNCEMENT, CUT, ROADMAP, PLAIN, GONE_PROJECT, GLOBAL];

function fakeVaultStorage(saved?: unknown): Pick<App, "loadLocalStorage" | "saveLocalStorage"> {
  const stored = new Map<string, unknown>();
  if (saved !== undefined) stored.set(HOME_CHAT_FILTER_STORAGE_KEY, saved);
  return {
    loadLocalStorage: (key) => stored.get(key) ?? null,
    saveLocalStorage: (key, value) => void stored.set(key, value),
  };
}

function titles(items: readonly ChatHistoryItem[]): string[] {
  return items.map((item) => item.title);
}

function renderFilter(filter: HomeChatFilter = NO_FILTER, teammates = TEAMMATES) {
  const onChange = jest.fn();
  render(
    <CopilotHomeFilter
      filter={filter}
      onChange={onChange}
      teammates={teammates}
      projects={PICKER_PROJECTS}
      container={null}
    />
  );
  return { onChange };
}

function filterButton(): HTMLElement {
  return screen.getByRole("button", { name: "Filter chats" });
}

function openFilter(): void {
  fireEvent.pointerDown(filterButton(), { button: 0, ctrlKey: false });
}

function rowNames(): string[] {
  return screen.getAllByRole("menuitemradio").map((row) => row.textContent ?? "");
}

function checkedRows(): string[] {
  return screen
    .getAllByRole("menuitemradio")
    .filter((row) => row.getAttribute("aria-checked") === "true")
    .map((row) => row.textContent ?? "");
}

describe("CopilotHomeFilter", () => {
  beforeAll(() => installRadixMenuPolyfills());

  describe("filterHomeChats()", () => {
    it("keeps the same list, every chat in its order, while no filter is on", () => {
      expect(filterHomeChats(ALL, NO_FILTER, PROJECT_NAMES)).toBe(ALL);
      expect(filterHomeChats(ALL, { teammate: null, project: null }, PROJECT_NAMES)).toBe(ALL);
    });

    it(`keeps only the chats with the filtered teammate, in any project (${ISSUE})`, () => {
      expect(
        titles(filterHomeChats(ALL, { teammate: "maya", project: null }, PROJECT_NAMES))
      ).toEqual(["cut", "roadmap", "gone"]);
    });

    it(`keeps only the chats in the filtered project, with any teammate (${ISSUE})`, () => {
      expect(
        titles(filterHomeChats(ALL, { teammate: null, project: "fall" }, PROJECT_NAMES))
      ).toEqual(["announcement"]);
    });

    it(`keeps under No project every chat that shows no project, including one whose project no longer exists (${ISSUE})`, () => {
      expect(
        titles(filterHomeChats(ALL, { teammate: null, project: NO_PROJECT }, PROJECT_NAMES))
      ).toEqual(["cut", "plain", "gone", "global"]);
    });

    it(`keeps only the chats that match both a teammate and a project (${ISSUE})`, () => {
      expect(
        titles(filterHomeChats(ALL, { teammate: "maya", project: NO_PROJECT }, PROJECT_NAMES))
      ).toEqual(["cut", "gone"]);
      expect(filterHomeChats(ALL, { teammate: "coco", project: "kyoto" }, PROJECT_NAMES)).toEqual(
        []
      );
    });
  });

  describe("useHomeChatFilter()", () => {
    it(`starts with no filter, saves each pick for this vault on this device, and keeps it on until the user changes it (${ISSUE})`, () => {
      const app = fakeVaultStorage();
      const { result, rerender } = renderHook(() =>
        useHomeChatFilter(app, TEAMMATES, PICKER_PROJECTS)
      );
      expect(result.current[0]).toBe(NO_FILTER);

      act(() => result.current[1]({ teammate: "maya", project: NO_PROJECT }));
      rerender();

      expect(result.current[0]).toEqual({ teammate: "maya", project: NO_PROJECT });
      expect(app.loadLocalStorage(HOME_CHAT_FILTER_STORAGE_KEY)).toEqual({
        teammate: "maya",
        project: false,
      });
    });

    it(`restores the saved filter when the home mounts again, as after a restart (${ISSUE})`, () => {
      const project = renderHook(() =>
        useHomeChatFilter(
          fakeVaultStorage({ teammate: "coco", project: "fall" }),
          TEAMMATES,
          PICKER_PROJECTS
        )
      );
      const noProject = renderHook(() =>
        useHomeChatFilter(
          fakeVaultStorage({ teammate: null, project: false }),
          TEAMMATES,
          PICKER_PROJECTS
        )
      );

      expect(project.result.current[0]).toEqual({ teammate: "coco", project: "fall" });
      expect(noProject.result.current[0]).toEqual({ teammate: null, project: NO_PROJECT });
    });

    it.each([
      ["a string", "maya"],
      ["a number", 5],
      ["a teammate that is not a name", { teammate: 3, project: null }],
      ["a project that is not an id", { teammate: null, project: { id: "fall" } }],
      ["a project that is true", { teammate: null, project: true }],
      ["no pick at all", { teammate: null, project: null }],
    ])(`starts with no filter when the saved value is %s (${ISSUE})`, (_name, saved) => {
      const { result } = renderHook(() =>
        useHomeChatFilter(fakeVaultStorage(saved), TEAMMATES, PICKER_PROJECTS)
      );

      expect(result.current[0]).toBe(NO_FILTER);
    });

    it(`drops a teammate or a project the Filter list no longer offers, deleted or archived while filtered to, so the list never stays narrowed by a pick the user cannot see or undo (${ISSUE})`, () => {
      const app = fakeVaultStorage();
      const { result, rerender } = renderHook(
        ({ teammates, projects }) => useHomeChatFilter(app, teammates, projects),
        { initialProps: { teammates: TEAMMATES, projects: PICKER_PROJECTS } }
      );
      act(() => result.current[1]({ teammate: "maya", project: "fall" }));

      rerender({ teammates: [TEAMMATES[0]], projects: PICKER_PROJECTS });
      expect(result.current[0]).toEqual({ teammate: null, project: "fall" });

      rerender({ teammates: [TEAMMATES[0]], projects: [PICKER_PROJECTS[0]] });
      expect(result.current[0]).toBe(NO_FILTER);
      expect(app.loadLocalStorage(HOME_CHAT_FILTER_STORAGE_KEY)).toEqual(NO_FILTER);

      act(() => result.current[1]({ teammate: "coco", project: NO_PROJECT }));
      rerender({ teammates: [], projects: [] });
      expect(result.current[0]).toEqual({ teammate: null, project: NO_PROJECT });
    });

    it(`keeps a saved pick while its list is still loading at startup, and drops it only once the loaded list lacks it (${ISSUE})`, () => {
      const app = fakeVaultStorage({ teammate: "maya", project: "spring" });
      const { result, rerender } = renderHook(
        ({ teammates, projects }) => useHomeChatFilter(app, teammates, projects),
        {
          initialProps: {
            teammates: null as readonly FilterTeammate[] | null,
            projects: null as readonly FilterProject[] | null,
          },
        }
      );
      expect(result.current[0]).toEqual({ teammate: "maya", project: "spring" });

      rerender({ teammates: TEAMMATES, projects: null });
      expect(result.current[0]).toEqual({ teammate: "maya", project: "spring" });

      rerender({ teammates: TEAMMATES, projects: PICKER_PROJECTS });
      expect(result.current[0]).toEqual({ teammate: "maya", project: null });
      expect(app.loadLocalStorage(HOME_CHAT_FILTER_STORAGE_KEY)).toEqual({
        teammate: "maya",
        project: null,
      });
    });
  });

  describe("useFilteredHome()", () => {
    it("hands back the home's own lists while no filter is on", () => {
      const archived = [chat("old", { archivedAt: 1 })];
      const { result } = renderHook(() =>
        useFilteredHome(NO_FILTER, PROJECT_NAMES, ALL, archived, ARCHIVED_PROJECTS)
      );

      expect(result.current.listed).toBe(ALL);
      expect(result.current.archived).toBe(archived);
      expect(result.current.projects).toBe(ARCHIVED_PROJECTS);
    });

    it(`narrows the listed and the archived chats alike, and shows no archived project, since a project has no teammate and is never a filtered project, while a filter is on (${ISSUE})`, () => {
      const archived = [
        chat("old maya", { agent: "maya", archivedAt: 1 }),
        chat("old coco", { agent: "coco", archivedAt: 1 }),
      ];
      const { result } = renderHook(() =>
        useFilteredHome(
          { teammate: "maya", project: null },
          PROJECT_NAMES,
          ALL,
          archived,
          ARCHIVED_PROJECTS
        )
      );

      expect(titles(result.current.listed)).toEqual(["cut", "roadmap", "gone"]);
      expect(titles(result.current.archived)).toEqual(["old maya"]);
      expect(result.current.projects).toEqual([]);
    });
  });

  describe("CopilotHomeFilter()", () => {
    it(`is an icon-only Filter chats button that opens a Teammate list and a Project list, each row with an icon, with Everyone and All projects checked and the project picker's projects in its order (${ISSUE})`, () => {
      renderFilter();
      expect(filterButton().textContent).toBe("");
      expect(filterButton().className).not.toContain("tw-text-[color:var(--color-blue)]");

      openFilter();

      expect(screen.getByText("Teammate")).toBeTruthy();
      expect(screen.getByText("Project")).toBeTruthy();
      expect(rowNames()).toEqual([
        "Everyone",
        "Coco",
        "Maya",
        "All projects",
        "No project",
        "Trip to Kyoto",
        "Fall launch",
      ]);
      for (const row of screen.getAllByRole("menuitemradio")) {
        expect(row.firstElementChild?.matches("svg, img, span")).toBe(true);
      }
      expect(checkedRows()).toEqual(["Everyone", "All projects"]);
    });

    it(`filters to a teammate and keeps the project filter, and to a project and keeps the teammate filter (${ISSUE})`, () => {
      const { onChange } = renderFilter({ teammate: null, project: "fall" });
      openFilter();
      fireEvent.click(screen.getByRole("menuitemradio", { name: "Maya" }));
      expect(onChange).toHaveBeenLastCalledWith({ teammate: "maya", project: "fall" });
    });

    it(`filters to No project and back to All projects and Everyone (${ISSUE})`, () => {
      const { onChange } = renderFilter({ teammate: "coco", project: "fall" });
      openFilter();
      fireEvent.click(screen.getByRole("menuitemradio", { name: "No project" }));
      expect(onChange).toHaveBeenLastCalledWith({ teammate: "coco", project: NO_PROJECT });

      openFilter();
      fireEvent.click(screen.getByRole("menuitemradio", { name: "Everyone" }));
      expect(onChange).toHaveBeenLastCalledWith({ teammate: null, project: "fall" });

      openFilter();
      fireEvent.click(screen.getByRole("menuitemradio", { name: "All projects" }));
      expect(onChange).toHaveBeenLastCalledWith({ teammate: "coco", project: null });
    });

    it(`turns the button blue while a filter is on, and opening it again shows what is picked (${ISSUE})`, () => {
      renderFilter({ teammate: "maya", project: NO_PROJECT });
      expect(filterButton().className).toContain("tw-text-[color:var(--color-blue)]");

      openFilter();

      expect(checkedRows()).toEqual(["Maya", "No project"]);
    });

    it(`shows only the Project list when there are no teammates (${ISSUE})`, () => {
      renderFilter(NO_FILTER, []);
      openFilter();

      expect(screen.queryByText("Teammate")).toBeNull();
      expect(screen.queryByRole("menuitemradio", { name: "Everyone" })).toBeNull();
      expect(rowNames()[0]).toBe("All projects");
    });
  });
});
