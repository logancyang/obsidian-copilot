import type { ProjectConfig } from "@/aiParams";
import { ProjectPicker } from "@/projects/ui/ProjectPicker";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
jest.mock("@/context", () => ({ useApp: () => ({}) }));
/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));
const mockCreateNamedProject = jest.fn(async (_app: unknown, _name: string) => "q1-planning");
jest.mock("@/projects/ui/AgentProjectCreateForm", () => ({
  createNamedProject: (app: unknown, name: string) => mockCreateNamedProject(app, name),
}));
const mockRowActions = {
  reveal: jest.fn(),
  edit: jest.fn(),
  archive: jest.fn(async () => {}),
  remove: jest.fn(),
};
const mockProjectRowActions = jest.fn((_props: { project: ProjectConfig }) => mockRowActions);
jest.mock("@/projects/ui/AgentProjectRowActions", () => ({
  projectRowActions: (props: { project: ProjectConfig }) => mockProjectRowActions(props),
}));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1137";

function project(id: string, name: string): ProjectConfig {
  return { id, name } as ProjectConfig;
}

const FALL_LAUNCH = project("fall-launch", "Fall launch");
const KYOTO = project("kyoto", "Trip to Kyoto");
const READING = project("reading", "Reading notes");
const SPRING = project("spring", "Spring campaign");

function renderPicker(props: Partial<React.ComponentProps<typeof ProjectPicker>> = {}) {
  const all = {
    projects: [FALL_LAUNCH, KYOTO, READING],
    archivedProjects: [],
    projectId: "fall-launch",
    onPick: jest.fn(),
    focusInput: jest.fn(),
    container: null,
    onViewArchived: jest.fn(),
    ...props,
  };
  render(<ProjectPicker {...all} />);
  return all;
}

function openMenu(name: string): HTMLElement {
  fireEvent.pointerDown(screen.getByRole("button", { name }), { button: 0, ctrlKey: false });
  return screen.getByRole("menu");
}

function row(name: string): HTMLElement {
  return screen.getByRole("menuitem", { name });
}

function rowNames(menu: HTMLElement): (string | null)[] {
  return within(menu)
    .getAllByRole("menuitem")
    .map((item) => item.getAttribute("aria-label") ?? item.textContent)
    .filter((name) => name !== "More actions");
}

describe("ProjectPicker", () => {
  beforeAll(() => {
    (window as unknown as { activeDocument: Document }).activeDocument = window.document;
    if (!("PointerEvent" in window)) {
      (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = MouseEvent;
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe("ProjectPicker()", () => {
    it(`names the picked project on a folder button with a chevron (${ISSUE})`, () => {
      renderPicker();
      expect(
        screen.getByRole("button", { name: "Fall launch" }).querySelectorAll("svg")
      ).toHaveLength(2);
    });

    it(`reads No project, with a slashed circle in place of the folder, when the new chat starts in none (${ISSUE})`, () => {
      renderPicker({ projectId: "__global__" });
      const button = screen.getByRole("button", { name: "No project" });
      expect(button.querySelector(".lucide-circle-slash")).not.toBeNull();
      expect(button.querySelector(".lucide-folder")).toBeNull();
    });

    it("puts Project files, then the Project settings gear, just before a picked project's button, and neither while the next chat starts in no project — https://github.com/Brevilabs/obsidian-copilot-private/issues/1170, https://github.com/Brevilabs/obsidian-copilot-private/issues/1183", () => {
      renderPicker();
      const files = screen.getByRole("button", { name: "Project files" });
      const gear = screen.getByRole("button", { name: "Project settings" });
      expect(files.nextElementSibling).toBe(gear);
      expect(gear.nextElementSibling).toBe(screen.getByRole("button", { name: "Fall launch" }));
      cleanup();

      renderPicker({ projectId: "__global__" });
      expect(screen.queryByRole("button", { name: "Project files" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Project settings" })).toBeNull();
    });

    it(`lists No project first, set apart by a line and a slashed circle where projects have a folder, then the projects in the order given and New project, with a check on the picked one and no View archived while no project is archived (${ISSUE})`, () => {
      renderPicker();

      const menu = openMenu("Fall launch");
      expect(row("No project").nextElementSibling?.getAttribute("role")).toBe("separator");
      expect(row("No project").querySelector(".lucide-circle-slash")).not.toBeNull();
      expect(row("No project").querySelector(".lucide-folder")).toBeNull();
      expect(row("Fall launch").querySelector(".lucide-folder")).not.toBeNull();

      expect(rowNames(menu)).toEqual([
        "No project",
        "Fall launch",
        "Trip to Kyoto",
        "Reading notes",
        "New project",
      ]);
      expect(row("Fall launch").querySelector("[data-picked]")).not.toBeNull();
      expect(row("Trip to Kyoto").querySelector("[data-picked]")).toBeNull();
      expect(within(menu).getByPlaceholderText("Search projects...")).toBe(document.activeElement);
    });

    it(`picks the project chosen in the menu, or No project, and puts the cursor in the input (${ISSUE})`, () => {
      const { onPick, focusInput } = renderPicker();
      openMenu("Fall launch");

      fireEvent.click(row("Trip to Kyoto"));
      expect(onPick).toHaveBeenLastCalledWith("kyoto");
      expect(focusInput).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("menu")).toBeNull();

      openMenu("Fall launch");
      fireEvent.click(row("No project"));
      expect(onPick).toHaveBeenLastCalledWith(null);
    });

    it(`narrows the list by name as the user types in search, and Enter picks the first match (${ISSUE})`, () => {
      const { onPick } = renderPicker();
      const menu = openMenu("Fall launch");

      const search = within(menu).getByPlaceholderText("Search projects...");
      fireEvent.change(search, { target: { value: "kyo" } });

      expect(rowNames(menu)).toEqual(["No project", "Trip to Kyoto", "New project"]);
      fireEvent.keyDown(search, { key: "Enter" });
      expect(onPick).toHaveBeenCalledWith("kyoto");
      expect(screen.queryByRole("menu")).toBeNull();
    });

    it(`keeps typing in the menu's field when the chat's input takes focus as the menu opens from another pane, so the text never lands in the chat (${ISSUE})`, () => {
      renderPicker();
      const input = document.body.appendChild(document.createElement("div"));
      input.contentEditable = "true";
      input.tabIndex = 0;
      const menu = openMenu("Fall launch");

      act(() => input.focus());
      expect(within(menu).getByPlaceholderText("Search projects...")).toBe(document.activeElement);

      fireEvent.click(row("New project"));
      act(() => input.focus());
      expect(screen.getByRole("textbox", { name: "Name" })).toBe(document.activeElement);
      input.remove();
    });

    it(`leaves the cursor in the chat's input after a pick from search with Enter (${ISSUE})`, () => {
      const input = document.body.appendChild(document.createElement("div"));
      input.contentEditable = "true";
      input.tabIndex = 0;
      renderPicker({ focusInput: () => input.focus() });
      const menu = openMenu("Fall launch");

      fireEvent.keyDown(within(menu).getByPlaceholderText("Search projects..."), { key: "Enter" });

      expect(document.activeElement).toBe(input);
      input.remove();
    });

    it(`asks for a new project's name in place, and Create makes the project and picks it without leaving the home (${ISSUE})`, async () => {
      const { onPick, focusInput } = renderPicker();
      openMenu("Fall launch");

      fireEvent.click(row("New project"));
      const menu = screen.getByRole("menu");
      const name = within(menu).getByRole("textbox", { name: "Name" });
      expect(name).toBe(document.activeElement);
      fireEvent.change(name, { target: { value: "  Q1 planning " } });
      await act(async () => {
        fireEvent.click(within(menu).getByRole("button", { name: "Create" }));
      });

      expect(mockCreateNamedProject).toHaveBeenCalledWith(expect.anything(), "Q1 planning");
      expect(onPick).toHaveBeenCalledWith("q1-planning");
      expect(focusInput).toHaveBeenCalled();
      expect(screen.queryByRole("menu")).toBeNull();
    });

    it(`goes back to the list from New project with Cancel, without making a project (${ISSUE})`, () => {
      renderPicker();
      openMenu("Fall launch");
      fireEvent.click(row("New project"));

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(mockCreateNamedProject).not.toHaveBeenCalled();
      expect(row("Trip to Kyoto")).toBeTruthy();
    });

    it(`keeps New project open with the reason shown when the project cannot be made, as when the name is taken (${ISSUE})`, async () => {
      mockCreateNamedProject.mockRejectedValueOnce(
        new Error("A project with this name already exists")
      );
      const { onPick } = renderPicker();
      openMenu("Fall launch");
      fireEvent.click(row("New project"));

      fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
        target: { value: "Fall launch" },
      });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Create" }));
      });

      expect(screen.getByText("A project with this name already exists")).toBeTruthy();
      expect(onPick).not.toHaveBeenCalled();
    });

    it(`keeps Create off until the new project has a name (${ISSUE})`, () => {
      renderPicker();
      openMenu("Fall launch");
      fireEvent.click(row("New project"));

      expect(screen.getByRole("button", { name: "Create" }).hasAttribute("disabled")).toBe(true);
    });

    it(`offers Reveal in vault, Edit project, Archive and Delete under each row's More actions, as the start screen's project rows do (${ISSUE})`, () => {
      renderPicker();
      openMenu("Fall launch");

      const trigger = within(row("Trip to Kyoto").parentElement as HTMLElement).getByRole(
        "menuitem",
        { name: "More actions" }
      );
      for (const name of ["tw-hidden", "group-hover:tw-flex", "group-focus-within:tw-flex"]) {
        expect(trigger.classList.contains(name)).toBe(true);
      }
      fireEvent.click(trigger);
      const actions = screen.getAllByRole("menu").at(-1) as HTMLElement;

      expect(
        within(actions)
          .getAllByRole("menuitem")
          .map((item) => item.textContent)
      ).toEqual(["Reveal in vault", "Edit project", "Archive", "Delete"]);
      expect(mockProjectRowActions).toHaveBeenCalledWith(
        expect.objectContaining({ project: KYOTO })
      );
      fireEvent.click(within(actions).getByRole("menuitem", { name: "Archive" }));
      expect(mockRowActions.archive).toHaveBeenCalled();
    });

    it(`ends the list with View archived after New project while a project is archived (${ISSUE})`, () => {
      renderPicker({ archivedProjects: [SPRING] });

      expect(rowNames(openMenu("Fall launch"))).toEqual([
        "No project",
        "Fall launch",
        "Trip to Kyoto",
        "Reading notes",
        "New project",
        "View archived",
      ]);
    });

    it(`opens Archived projects from View archived, reached with the arrow keys and Enter, only once the menu has closed and the project button has the keyboard, and gives the keyboard back to the project button when the dialog closes (${ISSUE})`, () => {
      jest.useFakeTimers();
      let menuWhenOpened: HTMLElement | null = null;
      let focusWhenOpened: Element | null = null;
      let dialogClosed: (() => void) | undefined;
      const onViewArchived = jest.fn((onClosed: () => void) => {
        menuWhenOpened = screen.queryByRole("menu");
        focusWhenOpened = document.activeElement;
        dialogClosed = onClosed;
      });
      const { onPick, focusInput } = renderPicker({ archivedProjects: [SPRING], onViewArchived });
      const button = screen.getByRole("button", { name: "Fall launch" });
      openMenu("Fall launch");

      const newProject = row("New project");
      newProject.focus();
      fireEvent.keyDown(newProject, { key: "ArrowDown" });
      act(() => jest.runAllTimers());
      const viewArchived = row("View archived");
      expect(document.activeElement).toBe(viewArchived);
      fireEvent.keyDown(viewArchived, { key: "Enter" });
      act(() => jest.runAllTimers());

      expect(onViewArchived).toHaveBeenCalledTimes(1);
      expect(menuWhenOpened).toBeNull();
      expect(focusWhenOpened).toBe(button);
      expect(onPick).not.toHaveBeenCalled();
      expect(focusInput).not.toHaveBeenCalled();
      act(() => (document.activeElement as HTMLElement | null)?.blur());
      act(() => dialogClosed?.());
      expect(document.activeElement).toBe(button);
    });
  });
});
