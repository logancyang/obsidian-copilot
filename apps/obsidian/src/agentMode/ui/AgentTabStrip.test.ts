import type { AgentChatMessage } from "@/agentMode/session/types";
import { AgentTabStrip, useAnyChatDot, useNavigatorDot } from "@/agentMode/ui/AgentTabStrip";
import type { CustomAgent } from "@/agents/CustomAgentStore";
import type { AgentSession } from "@/agentMode/session/AgentSession";
import type { AgentSessionManager, ChatTab } from "@/agentMode/session/AgentSessionManager";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppContext } from "@/context";
import { makeFakeWorkspaceApp } from "@/agentMode/ui/testing/fakeWorkspaceApp";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import React from "react";

jest.mock("@/entitlement");

const IDENTITY_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/938";
const DOTS_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/948";

function chatTabsOf(sessions: readonly { internalId: string }[]): ChatTab[] {
  return sessions.map(
    (session) => ({ kind: "chat", id: session.internalId, session }) as unknown as ChatTab
  );
}

function renderStrip(
  manager: unknown,
  {
    workspace = makeFakeWorkspaceApp(),
    agents = undefined as readonly CustomAgent[] | undefined,
    onTabClick = undefined as (() => void) | undefined,
  } = {}
) {
  return render(
    React.createElement(
      AppContext.Provider,
      { value: workspace.app },
      React.createElement(
        TooltipProvider,
        null,
        React.createElement(AgentTabStrip, {
          manager: manager as AgentSessionManager,
          agents,
          onTabClick,
        })
      )
    )
  );
}

function makeManagerWithOneChat() {
  const session = {
    internalId: "existing",
    backendId: "test",
    subscribe: () => () => {},
    getLabel: () => "Existing chat",
    getStatus: () => "idle",
    getNeedsAttention: () => false,
  };
  return {
    subscribe: () => () => {},
    getSessionsForScope: () => [session],
    getTabsForScope: () => chatTabsOf([session]),
    getActiveProjectId: () => null,
    getActiveSession: () => session,
    getIsStarting: () => false,
  };
}

interface FakeChat {
  label: string;
  agentSlug?: string;
  status?: string;
  needsAttention?: boolean;
  messages?: AgentChatMessage[];
}

function makeManagerWithChats(chats: FakeChat[]) {
  const sessions = chats.map(({ label, agentSlug, status, needsAttention, messages = [] }) => {
    const listeners: Array<{ onMessagesChanged(): void }> = [];
    const session = {
      internalId: label,
      backendId: "claude",
      agentSlug: agentSlug ?? null,
      messages,
      subscribe: (listener?: { onMessagesChanged(): void }) => {
        if (listener) listeners.push(listener);
        return () => {};
      },
      setMessages: (next: AgentChatMessage[]) => {
        session.messages = next;
        listeners.forEach((listener) => listener.onMessagesChanged());
      },
      getLabel: () => label,
      getStatus: () => status ?? "idle",
      getNeedsAttention: () => needsAttention ?? false,
      store: { getDisplayMessages: () => session.messages },
    };
    return session;
  });
  return {
    subscribe: () => () => {},
    getSessionsForScope: () => sessions,
    getTabsForScope: () => chatTabsOf(sessions),
    getActiveProjectId: () => null,
    getActiveSession: () => sessions[0],
    getIsStarting: () => false,
  };
}

const NAVIGATOR_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1103";

function attentionChat(status: string, needsAttention = false) {
  const listeners = new Set<{ onNeedsAttentionChanged?: (value: boolean) => void }>();
  let attention = needsAttention;
  const session = {
    getStatus: () => status,
    getNeedsAttention: () => attention,
    store: { getDisplayMessages: () => [] },
    subscribe: (listener: { onNeedsAttentionChanged?: (value: boolean) => void }) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } as unknown as AgentSession;
  const setNeedsAttention = (value: boolean): void => {
    attention = value;
    listeners.forEach((listener) => listener.onNeedsAttentionChanged?.(value));
  };
  return { session, setNeedsAttention };
}

const ACTIVITY_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1062";

function savedChat(id: string, extra: Partial<ChatHistoryItem> = {}): ChatHistoryItem {
  return {
    id,
    title: `Title of ${id}`,
    createdAt: new Date(1_000),
    lastAccessedAt: new Date(2_000),
    ...extra,
  };
}

function makeManagerWithSavedChats(savedChats: ChatHistoryItem[], sessions: AgentSession[] = []) {
  let saved = savedChats;
  let revision = 0;
  let lastLoad: Promise<ChatHistoryItem[]> = Promise.resolve(saved);
  const listeners = new Set<() => void>();
  const manager = {
    getSessions: () => sessions,
    getHistoryRevision: () => revision,
    getChatHistoryItems: () => {
      lastLoad = Promise.resolve(saved);
      return lastLoad;
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } as unknown as AgentSessionManager;
  return {
    manager,
    loaded: () => lastLoad,
    saveAndNotify: (next: ChatHistoryItem[]) => {
      saved = next;
      revision++;
      listeners.forEach((listener) => listener());
    },
  };
}

async function renderNavigatorDot(
  fake: ReturnType<typeof makeManagerWithSavedChats>,
  { navigatorEnabled = true } = {}
) {
  const rendered = renderHook(() => useNavigatorDot(fake.manager, navigatorEnabled));
  await act(async () => {
    await fake.loaded();
  });
  return rendered;
}

const COCO = {
  slug: "coco",
  name: "Coco",
  title: "Keeps the whole vault in view",
  instruction: "",
  faceSrc: "face:coco",
} as CustomAgent;
const LEO = {
  slug: "leo",
  name: "Leo",
  title: "Keeps the books",
  instruction: "",
  faceSrc: "face:leo",
} as CustomAgent;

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

function hasDot(element: HTMLElement): boolean {
  return element.querySelector("[data-attention-dot]") !== null;
}

const LEO_WAITS: AgentChatMessage[] = [
  {
    id: "asked",
    sender: "user",
    timestamp: null,
    isVisible: true,
    message: "@Leo reconcile October",
    agentMentions: [{ id: "run", agent: "leo", name: "Leo", status: "question", startedAt: 0 }],
  },
];

describe("AgentTabStrip", () => {
  beforeAll(() => installRadixMenuPolyfills());

  describe("AgentTabStrip()", () => {
    afterEach(() => jest.restoreAllMocks());

    it("pins the active chat into the last visible slot and lists the rest in the overflow menu when the strip is too narrow for https://github.com/Brevilabs/obsidian-copilot-private/issues/891", () => {
      const sessions = ["First", "Second", "Third", "Fourth"].map((label) => ({
        internalId: label.toLowerCase(),
        backendId: "test",
        subscribe: () => () => {},
        getLabel: () => label,
        getStatus: () => "idle",
        getNeedsAttention: () => false,
        store: { getDisplayMessages: () => [] },
      }));
      const manager = {
        subscribe: () => () => {},
        getSessionsForScope: () => sessions,
        getTabsForScope: () => chatTabsOf(sessions),
        getActiveProjectId: () => null,
        getActiveSession: () => sessions[3],
        getIsStarting: () => false,
      };
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);

      renderStrip(manager);

      expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["First", "Fourth"]);
      expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Fourth");
      expect(screen.getByRole("button", { name: "Show 2 more chats" })).not.toBeNull();
    });

    it("detaches a closed tab without closing its backend session for https://github.com/Brevilabs/obsidian-copilot-private/issues/429", () => {
      const session = {
        internalId: "existing",
        backendId: "test",
        subscribe: () => () => {},
        getLabel: () => "Existing chat",
        getStatus: () => "idle",
        getNeedsAttention: () => false,
      };
      const manager = {
        subscribe: () => () => {},
        getSessionsForScope: () => [session],
        getTabsForScope: () => chatTabsOf([session]),
        getActiveProjectId: () => null,
        getActiveSession: () => session,
        getIsStarting: () => false,
        detachSessionFromTab: jest.fn(),
        closeSession: jest.fn(),
      };
      renderStrip(manager);

      fireEvent.click(screen.getByRole("button", { name: "Close tab" }));

      expect(manager.detachSessionFromTab).toHaveBeenCalledWith(session.internalId);
      expect(manager.closeSession).not.toHaveBeenCalled();
    });

    it("detaches a tab when it is middle-clicked and ignores other auxiliary buttons", () => {
      const session = {
        internalId: "existing",
        backendId: "test",
        subscribe: () => () => {},
        getLabel: () => "Existing chat",
        getStatus: () => "idle",
        getNeedsAttention: () => false,
      };
      const manager = {
        subscribe: () => () => {},
        getSessionsForScope: () => [session],
        getTabsForScope: () => chatTabsOf([session]),
        getActiveProjectId: () => null,
        getActiveSession: () => session,
        getIsStarting: () => false,
        detachSessionFromTab: jest.fn(),
      };
      renderStrip(manager);
      const tab = screen.getByRole("tab");

      fireEvent(tab, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
      expect(manager.detachSessionFromTab).not.toHaveBeenCalled();

      fireEvent(tab, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
      expect(manager.detachSessionFromTab).toHaveBeenCalledWith(session.internalId);
    });

    it("tells its host when the active tab is clicked, so an agent's profile covering the chat goes back to it for https://github.com/Brevilabs/obsidian-copilot-private/issues/940", () => {
      const manager = { ...makeManagerWithOneChat(), setActiveSession: jest.fn() };
      const onTabClick = jest.fn();
      renderStrip(manager, { onTabClick });

      fireEvent.click(screen.getByRole("tab", { selected: true }));

      expect(manager.setActiveSession).toHaveBeenCalledWith("existing");
      expect(onTabClick).toHaveBeenCalledTimes(1);
    });

    it("starts a new chat when the new-chat button is clicked", () => {
      const session = {
        internalId: "existing",
        backendId: "test",
        subscribe: () => () => {},
        getLabel: () => "Existing chat",
        getStatus: () => "idle",
        getNeedsAttention: () => false,
      };
      const manager = {
        subscribe: () => () => {},
        getSessionsForScope: () => [session],
        getTabsForScope: () => chatTabsOf([session]),
        getActiveProjectId: () => null,
        getActiveSession: () => session,
        getIsStarting: () => false,
        createSession: jest.fn(async () => undefined),
      };
      renderStrip(manager);
      fireEvent.click(screen.getByRole("button", { name: "New chat" }));
      expect(manager.createSession).toHaveBeenCalledTimes(1);
    });

    it("says who a teammate's tab is with when the tab is hovered or focused, and shows no card on a Copilot chat's tab — https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
      renderStrip(
        makeManagerWithChats([
          { label: "Launch video plan", agentSlug: "coco" },
          { label: "Notes" },
        ]),
        { agents: [COCO, LEO] }
      );

      fireEvent.focus(screen.getByRole("tab", { name: /Launch video plan/ }));
      expect(screen.getAllByText("Working with you in Launch video plan").length).toBeGreaterThan(
        0
      );
      expect(screen.getAllByText(COCO.name).length).toBeGreaterThan(0);

      fireEvent.blur(screen.getByRole("tab", { name: /Launch video plan/ }));
      fireEvent.focus(screen.getByRole("tab", { name: /Notes/ }));
      expect(screen.queryByText(/Working with you in/)).toBeNull();
    });

    it(`shows an agent chat's face as its tab icon and keeps the backend icon on a Copilot chat (${IDENTITY_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
      renderStrip(
        makeManagerWithChats([
          { label: "Launch video plan", agentSlug: "coco" },
          { label: "Notes" },
        ]),
        { agents: [COCO, LEO] }
      );

      expect(tabIcon("Launch video plan")).toEqual({
        face: "face:coco",
        ring: false,
        spinner: false,
      });
      expect(tabIcon("Notes")).toEqual({ face: null, ring: false, spinner: false });
    });

    it(`keeps the backend icon on a chat whose agent is gone and on every chat while no agents are listed (${IDENTITY_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
      const manager = makeManagerWithChats([
        { label: "Taxes", agentSlug: "gone" },
        { label: "Launch video plan", agentSlug: "coco" },
      ]);

      const { unmount } = renderStrip(manager, { agents: [COCO] });
      expect(tabIcon("Taxes").face).toBeNull();
      unmount();

      renderStrip(manager);
      expect(tabIcon("Taxes").face).toBeNull();
      expect(tabIcon("Launch video plan").face).toBeNull();
    });

    it(`keeps a running agent chat's face and spins a ring around it, while a running Copilot chat keeps its spinner (${IDENTITY_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
      renderStrip(
        makeManagerWithChats([
          { label: "October books", agentSlug: "leo", status: "running" },
          { label: "Notes", status: "running" },
        ]),
        { agents: [COCO, LEO] }
      );

      expect(tabIcon("October books")).toEqual({ face: "face:leo", ring: true, spinner: false });
      expect(tabIcon("Notes")).toEqual({ face: null, ring: false, spinner: true });
    });

    it(`keeps the 128px tabs and shows each agent chat's face, ring included, at 20px in the overflow menu (${IDENTITY_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
      renderStrip(
        makeManagerWithChats([
          { label: "Launch video plan", agentSlug: "coco" },
          { label: "Release notes" },
          { label: "October books", agentSlug: "leo", status: "running" },
        ]),
        { agents: [COCO, LEO] }
      );
      expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
        "Launch video plan",
        "Release notes",
      ]);
      const tab = screen.getByRole("tab", { name: /Launch video plan/ });
      expect(tab.className).toContain("tw-w-32");
      expect(tab.querySelector("img")?.className).toContain("tw-size-4");

      fireEvent.pointerDown(screen.getByRole("button", { name: "Show 1 more chat" }), {
        button: 0,
        ctrlKey: false,
      });

      const row = screen.getByRole("menuitem", { name: /October books/ });
      expect(iconOf(row)).toEqual({ face: "face:leo", ring: true, spinner: false });
      expect(row.querySelector("img")?.className).toContain("tw-size-5");
    });

    it(`dots a chat while an agent it asked waits on the user and once it finished while the user was elsewhere, and none on a chat that doesn't want the user (${DOTS_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
      renderStrip(
        makeManagerWithChats([
          { label: "School pickup", agentSlug: "nora" },
          {
            label: "October books",
            agentSlug: "coco",
            needsAttention: true,
            messages: LEO_WAITS,
          },
          { label: "Release notes", needsAttention: true },
        ]),
        { agents: [COCO, LEO] }
      );

      expect(hasDot(screen.getByRole("tab", { name: /School pickup/ }))).toBe(false);
      expect(hasDot(screen.getByRole("tab", { name: /October books/ }))).toBe(true);
      expect(hasDot(screen.getByRole("tab", { name: /Release notes/ }))).toBe(true);
    });

    it(`puts a dot on the "…" button when a chat with a dot sits in its menu (${DOTS_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
      renderStrip(
        makeManagerWithChats([
          { label: "School pickup" },
          { label: "Launch plan" },
          { label: "October books", needsAttention: true, messages: LEO_WAITS },
          { label: "Release notes", needsAttention: true },
        ])
      );

      expect(hasDot(screen.getByRole("button", { name: "Show 2 more chats" }))).toBe(true);
    });

    it(`dots a background chat's tab and "…" as soon as an agent it asked waits for the user's OK, though no turn ran in that chat (${DOTS_ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
      const manager = makeManagerWithChats([
        { label: "School pickup" },
        { label: "October books" },
        { label: "Release notes" },
      ]);
      renderStrip(manager);
      const permission: AgentChatMessage[] = [
        {
          ...LEO_WAITS[0],
          agentMentions: [{ ...LEO_WAITS[0].agentMentions![0], status: "permission" }],
        },
      ];
      const waitFor = (label: string) =>
        act(() =>
          manager
            .getSessionsForScope()
            .find((session) => session.internalId === label)
            ?.setMessages(permission)
        );
      waitFor("October books");
      waitFor("Release notes");

      expect(hasDot(screen.getByRole("tab", { name: /School pickup/ }))).toBe(false);
      expect(hasDot(screen.getByRole("tab", { name: /October books/ }))).toBe(true);
      expect(hasDot(screen.getByRole("button", { name: "Show 1 more chat" }))).toBe(true);
    });
  });
  describe("useAnyChatDot()", () => {
    it(`returns no dot while no chat needs the user (${NAVIGATOR_ISSUE})`, () => {
      const sessions = [attentionChat("idle").session];

      const { result } = renderHook(() => useAnyChatDot(sessions));

      expect(result.current).toBe(false);
    });

    it(`returns a dot while any chat needs the user (${NAVIGATOR_ISSUE})`, () => {
      const sessions = [
        attentionChat("idle").session,
        attentionChat("awaiting_permission", true).session,
      ];

      const { result } = renderHook(() => useAnyChatDot(sessions));

      expect(result.current).toBe(true);
    });

    it(`updates when a chat starts or stops needing the user (${NAVIGATOR_ISSUE})`, () => {
      const chat = attentionChat("idle");
      const sessions = [chat.session];
      const { result } = renderHook(() => useAnyChatDot(sessions));

      act(() => chat.setNeedsAttention(true));
      expect(result.current).toBe(true);

      act(() => chat.setNeedsAttention(false));
      expect(result.current).toBe(false);
    });
  });

  describe("useNavigatorDot()", () => {
    it(`lights no dot while no chat is unread and no open chat has a tab dot (${ACTIVITY_ISSUE})`, async () => {
      const { result } = await renderNavigatorDot(makeManagerWithSavedChats([savedChat("read")]));

      expect(result.current).toBe(false);
    });

    it(`lights the dot for a Supporter's chat unread in the saved chat index with no open tab, as after a restart (${ACTIVITY_ISSUE})`, async () => {
      const { result } = await renderNavigatorDot(
        makeManagerWithSavedChats([savedChat("read"), savedChat("replied", { unread: true })])
      );

      expect(result.current).toBe(true);
    });

    it(`lights nothing for a saved unread chat without the Navigator, keeping to open tabs as before it (${ACTIVITY_ISSUE})`, async () => {
      const { result } = await renderNavigatorDot(
        makeManagerWithSavedChats([savedChat("replied", { unread: true })]),
        { navigatorEnabled: false }
      );

      expect(result.current).toBe(false);
    });

    it(`keeps an open chat's tab dot without the Navigator (${ACTIVITY_ISSUE})`, async () => {
      const waiting = attentionChat("awaiting_permission", true).session;

      const { result } = await renderNavigatorDot(makeManagerWithSavedChats([], [waiting]), {
        navigatorEnabled: false,
      });

      expect(result.current).toBe(true);
    });

    it(`ignores an unread chat that is archived, as the bell does (${ACTIVITY_ISSUE})`, async () => {
      const { result } = await renderNavigatorDot(
        makeManagerWithSavedChats([savedChat("archived", { unread: true, archivedAt: 3_000 })])
      );

      expect(result.current).toBe(false);
    });

    it(`clears once the saved chat index no longer lists an unread chat (${ACTIVITY_ISSUE})`, async () => {
      const fake = makeManagerWithSavedChats([savedChat("replied", { unread: true })]);
      const { result } = await renderNavigatorDot(fake);
      expect(result.current).toBe(true);

      act(() => fake.saveAndNotify([savedChat("replied")]));
      await act(async () => {
        await fake.loaded();
      });

      expect(result.current).toBe(false);
    });
  });
});
