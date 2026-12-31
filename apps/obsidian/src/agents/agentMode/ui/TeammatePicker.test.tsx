import { TeammatePicker } from "@/agents/agentMode/ui/TeammatePicker";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { COCO, LEO, MAYA } from "@/agents/ui/testing/rosterFixtures";
import type { AgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";
const ISSUE_1137 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1137";
const DEFAULT_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1141";
const COPILOT_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1188";

const mockSaveDefaultTeammate = jest.fn<void, [string | null]>();
jest.mock("@/agents/ui/useAgentHomeSelection", () => ({
  saveDefaultTeammate: (slug: string | null) => mockSaveDefaultTeammate(slug),
}));

const CLAUDE_NOT_SET_UP = { kind: "coding_agent", backendId: "claude" } as const;

function teammates(overrides: Partial<AgentHomeTeammates> = {}): AgentHomeTeammates {
  return {
    agents: [COCO, MAYA],
    selected: MAYA,
    select: jest.fn(() => Promise.resolve()),
    switching: false,
    defaultSlug: "maya",
    loaded: true,
    needsSetup: new Map(),
    gate: "full",
    newAgent: { onClick: jest.fn() },
    openCreateDialog: jest.fn(),
    getModels: jest.fn(),
    ...overrides,
  };
}

function renderPicker(
  props: Partial<React.ComponentProps<typeof TeammatePicker>> = {}
): React.ComponentProps<typeof TeammatePicker> {
  const all = {
    teammates: teammates(),
    store: { updateAgent: jest.fn(() => Promise.resolve()) } as unknown as CustomAgentStore,
    openProfile: jest.fn(),
    teammateTitle: (teammate: { title: string }) => teammate.title,
    focusInput: jest.fn(),
    container: null,
    ...props,
  };
  render(<TeammatePicker {...all} />);
  return all;
}

function openMenu(name: string) {
  fireEvent.pointerDown(screen.getByRole("button", { name }), { button: 0, ctrlKey: false });
  return screen.getByRole("menu");
}

function row(name: string): HTMLElement {
  return screen.getByRole("menuitem", { name: new RegExp(`^${name}`) });
}

function openMoreActions(name: string) {
  const actions = within(row(name).parentElement as HTMLElement).getByRole("menuitem", {
    name: "More actions",
  });
  fireEvent.click(actions);
  return screen.getAllByRole("menu").at(-1) as HTMLElement;
}

describe("TeammatePicker", () => {
  beforeAll(() => {
    (window as unknown as { activeDocument: Document }).activeDocument = window.document;
    if (!("PointerEvent" in window)) {
      (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = MouseEvent;
    }
  });

  beforeEach(() => jest.clearAllMocks());

  describe("TeammatePicker()", () => {
    it(`names the picked teammate on a button with its face and a chevron (${ISSUE})`, () => {
      renderPicker();

      const button = screen.getByRole("button", { name: "Maya" });
      expect(button.querySelector("img")).not.toBeNull();
      expect(button.querySelector("svg")).not.toBeNull();
    });

    it(`keeps a name that fits in under half the line whole, however long the project name beside it, and cuts off a longer one at 45% of the line with the full name on hover (${ISSUE_1137})`, () => {
      renderPicker();

      const button = screen.getByRole("button", { name: "Maya" });
      const name = screen.getByText("Maya");
      expect(button.classList.contains("tw-shrink-0")).toBe(true);
      expect(button.classList.contains("tw-max-w-[45%]")).toBe(true);
      expect(name.classList.contains("tw-truncate")).toBe(true);
      expect(name.getAttribute("title")).toBe("Maya");
    });

    it(`opens a menu of Copilot, then every teammate with its description and a check on the picked one, then New teammate (${COPILOT_ISSUE})`, () => {
      renderPicker({ teammates: teammates({ agents: [COCO, MAYA, LEO] }) });

      const menu = openMenu("Maya");

      expect(within(menu).getByText("Keeps the whole vault in view")).toBeTruthy();
      expect(within(menu).getByText("Product critic. Pushes back on plans")).toBeTruthy();
      expect(within(menu).getByText("Keeps the company books")).toBeTruthy();
      expect(row("Maya").querySelector("[data-picked]")).not.toBeNull();
      expect(row("Coco").querySelector("[data-picked]")).toBeNull();
      expect(row("Copilot").querySelector("[data-picked]")).toBeNull();
      const names = within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.getAttribute("aria-label") ?? item.textContent);
      expect(names.filter((name) => name !== "More actions")).toEqual([
        "Copilot",
        "CocoKeeps the whole vault in view",
        "MayaProduct critic. Pushes back on plans",
        "LeoKeeps the company books",
        "New teammate",
      ]);
    });

    it(`lets the menu scroll when the teammates do not fit the room above the button, under the menu shadow (${ISSUE})`, () => {
      renderPicker();

      const menu = openMenu("Maya");

      expect(menu.className).toContain("tw-overflow-y-auto");
      expect(menu.className).toContain("tw-shadow-[shadow:var(--menu-shadow)]");
      expect(menu.className).not.toContain("tw-shadow-md");
      expect(menu.className).toContain(
        "tw-max-h-[var(--radix-dropdown-menu-content-available-height)]"
      );
    });

    it(`picks the teammate chosen in the menu and puts the cursor in the input (${ISSUE})`, () => {
      const { teammates: home, focusInput } = renderPicker();
      openMenu("Maya");

      fireEvent.click(row("Coco"));

      expect(home.select).toHaveBeenCalledWith("coco");
      expect(focusInput).toHaveBeenCalled();
      expect(screen.queryByRole("menu")).toBeNull();
    });

    it(`opens the New teammate dialog from the menu's last row once the menu has left the page, with the keyboard on the teammate button so closing the dialog hands it back there (${ISSUE})`, async () => {
      const opened: [Element | null, Element | null][] = [];
      renderPicker({
        teammates: teammates({
          newAgent: {
            onClick: jest.fn(() =>
              opened.push([document.querySelector("[role=menu]"), document.activeElement])
            ),
          },
        }),
      });
      openMenu("Maya");

      fireEvent.click(screen.getByRole("menuitem", { name: "New teammate" }));

      await waitFor(() =>
        expect(opened).toEqual([[null, screen.getByRole("button", { name: "Maya" })]])
      );
    });

    it(`offers Pin, Set as default and Edit profile under each row's More actions (${ISSUE})`, () => {
      const { store } = renderPicker();
      openMenu("Maya");

      const actions = openMoreActions("Coco");
      expect(
        within(actions)
          .getAllByRole("menuitem")
          .map((item) => item.textContent)
      ).toEqual(["Pin", "Set as default", "Edit profile"]);
      fireEvent.click(within(actions).getByRole("menuitem", { name: "Pin" }));
      expect(store?.updateAgent).toHaveBeenCalledWith("coco", {
        pinnedAt: expect.any(Number) as number,
      });
    });

    it(`opens a teammate's profile from Edit profile only once the menu has left the page, so the closing menu cannot take the keyboard from the profile (${ISSUE})`, async () => {
      const menuOnPage: (Element | null)[] = [];
      renderPicker({
        openProfile: jest.fn(() => menuOnPage.push(document.querySelector("[role=menu]"))),
      });
      openMenu("Maya");

      fireEvent.click(
        within(openMoreActions("Coco")).getByRole("menuitem", { name: "Edit profile" })
      );

      await waitFor(() => expect(menuOnPage).toEqual([null]));
    });

    it(`makes a teammate the default from its More actions, and leaves Set as default out of the default teammate's own (${DEFAULT_ISSUE})`, () => {
      renderPicker();
      openMenu("Maya");

      expect(
        within(openMoreActions("Maya")).queryByRole("menuitem", { name: "Set as default" })
      ).toBeNull();
      fireEvent.keyDown(screen.getAllByRole("menu").at(-1) as HTMLElement, { key: "Escape" });
      openMenu("Maya");
      fireEvent.click(
        within(openMoreActions("Coco")).getByRole("menuitem", { name: "Set as default" })
      );

      expect(mockSaveDefaultTeammate).toHaveBeenCalledWith("coco");
    });

    it(`picks Copilot chosen in the menu and puts the cursor in the input (${COPILOT_ISSUE})`, () => {
      const { teammates: home, focusInput } = renderPicker();
      openMenu("Maya");

      fireEvent.click(row("Copilot"));

      expect(home.select).toHaveBeenCalledWith(null);
      expect(focusInput).toHaveBeenCalled();
    });

    it(`marks Copilot picked on the button and in the menu, and passes a repeat choice of it on as the user's pick (${COPILOT_ISSUE})`, () => {
      const { teammates: home, focusInput } = renderPicker({
        teammates: teammates({ selected: null }),
      });
      openMenu("Copilot");

      expect(row("Copilot").querySelector("[data-picked]")).not.toBeNull();
      fireEvent.click(row("Copilot"));

      expect(home.select).toHaveBeenCalledWith(null);
      expect(focusInput).toHaveBeenCalled();
    });

    it(`makes Copilot the default from its More actions, which offer nothing else (${COPILOT_ISSUE})`, () => {
      renderPicker();
      openMenu("Maya");

      const actions = openMoreActions("Copilot");
      expect(
        within(actions)
          .getAllByRole("menuitem")
          .map((item) => item.textContent)
      ).toEqual(["Set as default"]);
      fireEvent.click(within(actions).getByRole("menuitem", { name: "Set as default" }));
      expect(mockSaveDefaultTeammate).toHaveBeenCalledWith(null);
    });

    it(`gives Copilot no More actions while it is the default (${COPILOT_ISSUE})`, () => {
      renderPicker({ teammates: teammates({ defaultSlug: null }) });
      openMenu("Maya");

      expect(
        within(row("Copilot").parentElement as HTMLElement).queryByRole("menuitem", {
          name: "More actions",
        })
      ).toBeNull();
    });

    it(`offers Unpin for a pinned teammate (${ISSUE})`, () => {
      renderPicker({ teammates: teammates({ agents: [{ ...COCO, pinnedAt: 1 }, MAYA] }) });
      openMenu("Maya");

      expect(within(openMoreActions("Coco")).getByRole("menuitem", { name: "Unpin" })).toBeTruthy();
    });

    it(`shows More actions on a row only while the row is pointed at or focused, taking its place from the row's text (${ISSUE})`, () => {
      renderPicker();
      openMenu("Maya");

      const actions = within(row("Coco").parentElement as HTMLElement).getByRole("menuitem", {
        name: "More actions",
      });
      for (const name of ["tw-hidden", "group-hover:tw-flex", "group-focus-within:tw-flex"]) {
        expect(actions.classList.contains(name)).toBe(true);
      }
    });

    it(`greys a teammate that needs setup with a lock and opens its profile, once the menu has left the page, instead of picking it (${ISSUE})`, async () => {
      const opened: [string, Element | null][] = [];
      const { teammates: home } = renderPicker({
        teammates: teammates({ needsSetup: new Map([["coco", CLAUDE_NOT_SET_UP]]) }),
        openProfile: jest.fn((slug: string) =>
          opened.push([slug, document.querySelector("[role=menu]")])
        ),
      });
      openMenu("Maya");

      expect(row("Coco").querySelector("[data-locked]")).not.toBeNull();
      fireEvent.click(row("Coco"));

      await waitFor(() => expect(opened).toEqual([["coco", null]]));
      expect(home.select).not.toHaveBeenCalled();
    });

    it(`names Copilot on the button while no teammate can chat, as when the license no longer includes teammates, and opens a teammate's locked profile from the menu with no More actions (${ISSUE})`, () => {
      const onOpen = jest.fn();
      const { teammates: home } = renderPicker({
        teammates: teammates({ defaultSlug: null }),
        openLocked: onOpen,
      });

      const menu = openMenu("Copilot");
      expect(within(menu).queryByRole("menuitem", { name: "More actions" })).toBeNull();
      fireEvent.click(row("Coco"));

      expect(onOpen).toHaveBeenCalledWith("coco");
      expect(home.select).not.toHaveBeenCalled();
    });

    it(`reads Add a teammate with no teammates and opens the New teammate dialog (${ISSUE})`, () => {
      const { teammates: home } = renderPicker({
        teammates: teammates({ agents: [], selected: null }),
      });

      fireEvent.click(screen.getByRole("button", { name: "Add a teammate" }));

      expect(home.newAgent?.onClick).toHaveBeenCalled();
      expect(screen.queryByRole("menu")).toBeNull();
    });

    it(`shows nothing while the teammates are still being checked, so Add a teammate never flashes (${ISSUE})`, () => {
      renderPicker({
        teammates: teammates({ agents: [], selected: null, gate: "pending", newAgent: undefined }),
      });

      expect(screen.queryByRole("button")).toBeNull();
    });
  });
});
