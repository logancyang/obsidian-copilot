import type { LiveChatTab } from "@/agentMode/session/types";
import { AgentTabStrip, type AgentIcon } from "@/agentMode/ui/AgentTabStrip";
import { SessionClientContext } from "@/agentMode/ui/hooks/useSessionSlice";
import {
  fakeSessionClient,
  type FakeSessionClient,
} from "@/agentMode/ui/testing/fakeSessionClient";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SESSIONS_SIDEBAR_VIEWTYPE } from "@/constants";
import { AppContext } from "@/context";
import {
  makeFakeWorkspaceApp,
  type FakeWorkspaceApp,
} from "@/agentMode/ui/testing/fakeWorkspaceApp";
import { setNavigatorAccess } from "@/agentMode/ui/testing/navigatorAccess";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import type { PickerAgent, PickerCatalog } from "@copilot/protocol/pickerCatalog";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

jest.mock("@/entitlement");

const IDENTITY_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/938";
const DOTS_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/948";
const HOST_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/612";

const CATALOG: PickerCatalog = {
  defaultAgent: "claude",
  agents: [
    { id: "claude", displayName: "Claude" } as PickerAgent,
    { id: "codex", displayName: "Codex" } as PickerAgent,
  ],
};

const ClaudeIcon: AgentIcon = ({ className }) =>
  React.createElement("svg", { className, "data-agent-icon": "claude" });

const ICONS: Readonly<Record<string, AgentIcon>> = { claude: ClaudeIcon };

const FACES: Readonly<Record<string, string>> = { coco: "face:coco", leo: "face:leo" };

function faceOf(tab: LiveChatTab): string | undefined {
  return tab.agentSlug ? FACES[tab.agentSlug] : undefined;
}

function tab(label: string | null, fields: Partial<LiveChatTab> = {}): LiveChatTab {
  return {
    liveChatId: label ?? "unlabelled",
    backendId: "claude",
    projectId: "__global__",
    status: "idle",
    label,
    needsAttention: false,
    agentSlug: null,
    askedAgentWaitsOn: null,
    ...fields,
  };
}

interface StripOptions {
  active?: string | null;
  projectId?: string;
  workspace?: FakeWorkspaceApp;
  onOpenSidebar?: () => void;
  onShow?: (liveChatId: string) => void;
  onTabClick?: () => void;
  faces?: boolean;
  isCreatingChat?: boolean;
}

function renderStrip(
  tabs: LiveChatTab[],
  {
    active = tabs[0]?.liveChatId ?? null,
    projectId = "__global__",
    workspace = makeFakeWorkspaceApp(),
    onOpenSidebar = jest.fn(),
    onShow = jest.fn(),
    onTabClick,
    faces = false,
    isCreatingChat = false,
  }: StripOptions = {}
): { fake: FakeSessionClient } {
  const fake = fakeSessionClient({}, { tabs, pickerCatalog: CATALOG, isCreatingChat });
  render(
    React.createElement(
      AppContext.Provider,
      { value: workspace.app },
      React.createElement(
        SessionClientContext.Provider,
        { value: fake.client },
        React.createElement(
          TooltipProvider,
          null,
          React.createElement(AgentTabStrip, {
            activeLiveChatId: active,
            projectId,
            agentIcons: ICONS,
            onShow,
            onOpenSidebar,
            faceOf: faces ? faceOf : undefined,
            onTabClick,
          })
        )
      )
    )
  );
  return { fake };
}

function iconOf(element: HTMLElement) {
  return {
    face: element.querySelector("img")?.getAttribute("src") ?? null,
    ring: element.querySelector('[data-agent-face-ring="running"]') !== null,
    spinner: element.querySelector("svg.tw-animate-spin") !== null,
  };
}

function tabIcon(label: string) {
  return iconOf(screen.getByRole("tab", { name: new RegExp(label) }));
}

function dotOf(element: HTMLElement): string | null {
  const className = element.querySelector("span[aria-hidden].tw-rounded-full")?.className ?? "";
  return (
    className
      .match(/--color-(orange|green)|tw-bg-(red)/)
      ?.slice(1)
      .find(Boolean) ?? null
  );
}

function openOverflow(name: string) {
  fireEvent.pointerDown(screen.getByRole("button", { name }), { button: 0, ctrlKey: false });
}

describe("AgentTabStrip", () => {
  beforeAll(() => installRadixMenuPolyfills());

  describe("AgentTabStrip()", () => {
    beforeEach(() => setNavigatorAccess("supporter"));
    afterEach(() => jest.restoreAllMocks());

    it("shows the host's tabs for the client's project in the host's order, marking the client's own active chat", () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
      renderStrip(
        [
          tab("Garden plan", { projectId: "garden" }),
          tab("Release notes"),
          tab("Taxes", { projectId: "garden" }),
        ],
        { active: "Taxes", projectId: "garden" }
      );

      expect(screen.getAllByRole("tab").map((element) => element.textContent)).toEqual([
        "Garden plan",
        "Taxes",
      ]);
      expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Taxes");
    });

    it("pins the active chat into the last visible slot and lists the rest in the overflow menu when the strip is too narrow for https://github.com/Brevilabs/obsidian-copilot-private/issues/891", () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);

      renderStrip([tab("First"), tab("Second"), tab("Third"), tab("Fourth")], {
        active: "Fourth",
      });

      expect(screen.getAllByRole("tab").map((element) => element.textContent)).toEqual([
        "First",
        "Fourth",
      ]);
      expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Fourth");
      expect(screen.getByRole("button", { name: "Show 2 more chats" })).not.toBeNull();
    });

    it(`labels an unnamed chat with its agent's name from the host's catalog, and shows the agent's icon handed in by the composition (${HOST_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
      renderStrip([
        tab(null, { liveChatId: "c1" }),
        tab(null, { liveChatId: "c2", backendId: "codex" }),
      ]);

      const [claude, codex] = screen.getAllByRole("tab");
      expect([claude.textContent, codex.textContent]).toEqual(["Claude", "Codex"]);
      expect(claude.querySelector('[data-agent-icon="claude"]')).not.toBeNull();
      expect(codex.querySelector("[data-agent-icon]")).toBeNull();
    });

    it(`sends closeTab to the host for the close button, without closing the chat itself (${HOST_ISSUE}, https://github.com/Brevilabs/obsidian-copilot-private/issues/429)`, () => {
      const { fake } = renderStrip([tab("Existing chat")]);

      fireEvent.click(screen.getByRole("button", { name: "Close tab" }));

      expect(fake.hostCommands).toEqual([{ name: "closeTab", liveChatId: "Existing chat" }]);
    });

    it("sends closeTab when a tab is middle-clicked and ignores other auxiliary buttons", () => {
      const { fake } = renderStrip([tab("Existing chat")]);
      const element = screen.getByRole("tab");

      fireEvent(element, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
      expect(fake.hostCommands).toEqual([]);

      fireEvent(element, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
      expect(fake.hostCommands).toEqual([{ name: "closeTab", liveChatId: "Existing chat" }]);
    });

    it(`sends closeTab for a chat closed from the overflow menu (${HOST_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
      const { fake } = renderStrip([tab("First"), tab("Second"), tab("Third")]);

      openOverflow("Show 1 more chat");
      const row = screen.getByRole("menuitem", { name: /Third/ });
      fireEvent.click(row.querySelector('button[aria-label="Close tab"]')!);

      expect(fake.hostCommands).toEqual([{ name: "closeTab", liveChatId: "Third" }]);
    });

    it(`shows a chat picked from the overflow menu on this client, without a host command, and closes the menu (${HOST_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
      const onShow = jest.fn();
      const { fake } = renderStrip([tab("First"), tab("Second"), tab("Third")], { onShow });

      openOverflow("Show 1 more chat");
      fireEvent.click(screen.getByRole("menuitem", { name: /Third/ }));

      expect(onShow).toHaveBeenCalledWith("Third");
      expect(fake.hostCommands).toEqual([]);
      expect(screen.queryByRole("menuitem")).toBeNull();
    });

    it("tells its host when the active tab is clicked, so an agent's profile covering the chat goes back to it for https://github.com/Brevilabs/obsidian-copilot-private/issues/940", () => {
      const onShow = jest.fn();
      const onTabClick = jest.fn();
      renderStrip([tab("Existing chat")], { onShow, onTabClick });

      fireEvent.click(screen.getByRole("tab", { selected: true }));

      expect(onShow).toHaveBeenCalledWith("Existing chat");
      expect(onTabClick).toHaveBeenCalledTimes(1);
    });

    it(`sends createChat to the host when the new-chat button is clicked (${HOST_ISSUE})`, () => {
      const { fake } = renderStrip([tab("Existing chat")]);

      fireEvent.click(screen.getByRole("button", { name: "New chat" }));

      expect(fake.hostCommands).toEqual([{ name: "createChat" }]);
    });

    it(`disables the new-chat button and sends nothing while the host is starting a chat (${HOST_ISSUE})`, () => {
      const { fake } = renderStrip([tab("Existing chat")], { isCreatingChat: true });
      const button = screen.getByRole("button", { name: "New chat" });

      fireEvent.click(button);

      expect((button as HTMLButtonElement).disabled).toBe(true);
      expect(fake.hostCommands).toEqual([]);
    });

    it(`sends renameChat with the typed name on Enter, and nothing when the rename is cancelled with Escape (${HOST_ISSUE})`, () => {
      const { fake } = renderStrip([tab("Existing chat")]);

      fireEvent.contextMenu(screen.getByRole("tab"));
      fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
      const input = screen.getByDisplayValue("Existing chat");
      fireEvent.change(input, { target: { value: "Garden plan" } });
      fireEvent.keyDown(input, { key: "Enter" });

      fireEvent.contextMenu(screen.getByRole("tab"));
      fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
      fireEvent.keyDown(screen.getByDisplayValue("Existing chat"), { key: "Escape" });

      expect(fake.hostCommands).toEqual([
        { name: "renameChat", liveChatId: "Existing chat", label: "Garden plan" },
      ]);
    });

    it(`follows the host's tab set as tabs open, change and close (${HOST_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
      const { fake } = renderStrip([tab("First")]);

      act(() => fake.setHostState({ tabs: [tab("First"), tab("Second", { status: "running" })] }));
      expect(screen.getAllByRole("tab").map((element) => element.textContent)).toEqual([
        "First",
        "Second",
      ]);
      expect(tabIcon("Second").spinner).toBe(true);

      act(() => fake.setHostState({ tabs: [tab("Second")] }));
      expect(screen.getAllByRole("tab").map((element) => element.textContent)).toEqual(["Second"]);
    });

    it("opens the sessions sidebar from the icon at the left end of the strip for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", () => {
      const onOpenSidebar = jest.fn();
      renderStrip([tab("Existing chat")], { onOpenSidebar });

      const [leftmost] = screen.getAllByRole("button");
      expect(leftmost).toBe(screen.getByRole("button", { name: "Open Copilot Navigator" }));
      fireEvent.click(leftmost);

      expect(onOpenSidebar).toHaveBeenCalledTimes(1);
    });

    it("hides every tab while a sessions sidebar leaf exists and shows the same tabs once the last leaf closes for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", () => {
      const workspace = makeFakeWorkspaceApp();
      renderStrip([tab("Existing chat")], { workspace });
      expect(screen.getByRole("tab", { name: /Existing chat/ })).toBeTruthy();

      act(() => workspace.setLeaves({ [SESSIONS_SIDEBAR_VIEWTYPE]: 1 }));
      expect(screen.queryByRole("tab")).toBeNull();
      expect(screen.queryByRole("button", { name: "Open Copilot Navigator" })).toBeNull();

      act(() => workspace.setLeaves({ [SESSIONS_SIDEBAR_VIEWTYPE]: 2 }));
      act(() => workspace.setLeaves({ [SESSIONS_SIDEBAR_VIEWTYPE]: 1 }));
      expect(screen.queryByRole("tab")).toBeNull();

      act(() => workspace.setLeaves({}));
      expect(screen.getByRole("tab", { name: /Existing chat/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Open Copilot Navigator" })).toBeTruthy();
    });

    it("starts hidden when a sessions sidebar leaf already exists for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", () => {
      const workspace: FakeWorkspaceApp = makeFakeWorkspaceApp();
      workspace.setLeaves({ [SESSIONS_SIDEBAR_VIEWTYPE]: 1 });

      renderStrip([tab("Existing chat")], { workspace });

      expect(screen.queryByRole("tab")).toBeNull();
    });

    it("keeps the tabs and the Navigator icon beside a Navigator leaf blocked for a user without Navigator access for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", async () => {
      await setNavigatorAccess("free");
      const workspace: FakeWorkspaceApp = makeFakeWorkspaceApp();
      workspace.setLeaves({ [SESSIONS_SIDEBAR_VIEWTYPE]: 1 });

      renderStrip([tab("Existing chat")], { workspace });

      expect(screen.getByRole("tab", { name: /Existing chat/ })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Open Copilot Navigator" })).toBeTruthy();
    });

    it(`shows the face the composition hands in for an agent chat's tab, and keeps the backend icon on a Copilot chat (${IDENTITY_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
      renderStrip([tab("Launch video plan", { agentSlug: "coco" }), tab("Notes")], {
        faces: true,
      });

      expect(tabIcon("Launch video plan")).toEqual({
        face: "face:coco",
        ring: false,
        spinner: false,
      });
      expect(tabIcon("Notes")).toEqual({ face: null, ring: false, spinner: false });
    });

    it(`keeps the backend icon on a chat whose agent has no face and on every chat while no faces are handed in (${IDENTITY_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
      renderStrip([
        tab("Taxes", { agentSlug: "gone" }),
        tab("Launch video plan", { agentSlug: "coco" }),
      ]);

      expect(tabIcon("Taxes").face).toBeNull();
      expect(tabIcon("Launch video plan").face).toBeNull();
    });

    it(`keeps a running agent chat's face and spins a ring around it, while a running Copilot chat keeps its spinner (${IDENTITY_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
      renderStrip(
        [
          tab("October books", { agentSlug: "leo", status: "running" }),
          tab("Notes", { status: "running" }),
        ],
        { faces: true }
      );

      expect(tabIcon("October books")).toEqual({ face: "face:leo", ring: true, spinner: false });
      expect(tabIcon("Notes")).toEqual({ face: null, ring: false, spinner: true });
    });

    it(`keeps the 128px tabs and shows each agent chat's face, ring included, at 20px in the overflow menu (${IDENTITY_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
      renderStrip(
        [
          tab("Launch video plan", { agentSlug: "coco" }),
          tab("Release notes"),
          tab("October books", { agentSlug: "leo", status: "running" }),
        ],
        { faces: true }
      );
      expect(screen.getAllByRole("tab").map((element) => element.textContent)).toEqual([
        "Launch video plan",
        "Release notes",
      ]);
      const element = screen.getByRole("tab", { name: /Launch video plan/ });
      expect(element.className).toContain("tw-w-32");
      expect(element.querySelector("img")?.className).toContain("tw-size-4");

      openOverflow("Show 1 more chat");

      const row = screen.getByRole("menuitem", { name: /October books/ });
      expect(iconOf(row)).toEqual({ face: "face:leo", ring: true, spinner: false });
      expect(row.querySelector("img")?.className).toContain("tw-size-5");
    });

    it(`dots a chat orange while an agent it asked waits on the user and green once it finished while the user was elsewhere, and none on a chat that doesn't want the user (${DOTS_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
      renderStrip([
        tab("School pickup", { agentSlug: "nora" }),
        tab("October books", { needsAttention: true, askedAgentWaitsOn: "question" }),
        tab("Release notes", { needsAttention: true }),
      ]);

      expect(dotOf(screen.getByRole("tab", { name: /School pickup/ }))).toBeNull();
      expect(dotOf(screen.getByRole("tab", { name: /October books/ }))).toBe("orange");
      expect(dotOf(screen.getByRole("tab", { name: /Release notes/ }))).toBe("green");
    });

    it(`puts a dot on the "…" button when a chat with a dot sits in its menu (${DOTS_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
      renderStrip([
        tab("School pickup"),
        tab("Launch plan"),
        tab("October books", { needsAttention: true, askedAgentWaitsOn: "question" }),
        tab("Release notes", { needsAttention: true }),
      ]);

      expect(dotOf(screen.getByRole("button", { name: "Show 2 more chats" }))).toBe("orange");
    });

    it(`turns a background chat's tab and "…" orange as soon as an agent it asked waits for the user's OK, though no turn ran in that chat, and not the chat on screen (${DOTS_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
      const { fake } = renderStrip([
        tab("School pickup"),
        tab("October books"),
        tab("Release notes"),
      ]);

      act(() =>
        fake.setHostState({
          tabs: [
            tab("School pickup", { askedAgentWaitsOn: "permission" }),
            tab("October books", { askedAgentWaitsOn: "permission" }),
            tab("Release notes", { askedAgentWaitsOn: "permission" }),
          ],
        })
      );

      expect(dotOf(screen.getByRole("tab", { name: /School pickup/ }))).toBeNull();
      expect(dotOf(screen.getByRole("tab", { name: /October books/ }))).toBe("orange");
      expect(dotOf(screen.getByRole("button", { name: "Show 1 more chat" }))).toBe("orange");
    });
  });
});
