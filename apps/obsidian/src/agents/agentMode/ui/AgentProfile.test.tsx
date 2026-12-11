import type { AgentSetupProblem } from "@/agents/agentMode/agentChats";
import type { HiddenAgentChats } from "@/agents/agentMode/hiddenAgentChats";
import {
  AgentProfile,
  agentDeleteNotice,
  toggleAgentPin,
  useAgentHomeProfile,
  type AgentHomeProfile,
  type AgentHomeProfileOptions,
} from "@/agents/agentMode/ui/AgentProfile";
import { CustomAgentStore, type CustomAgent } from "@/agents/CustomAgentStore";
import { PRESET_FACES_URL } from "@/agents/presetFaces";
import { setCustomAgentsAccess } from "@/agents/testing/customAgentsAccess";
import { createFakeAgentVault, type FakeAgentVault } from "@/agents/testing/fakeAgentVault";
import { webpBytes } from "@/agents/testing/webpBytes";
import type { AgentModelChoices } from "@/agents/ui/CreateAgentForm";
import { useCustomAgents } from "@/agents/ui/useCustomAgents";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { AgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { AppContext } from "@/context";
import { ChatInputProvider } from "@/context/ChatInputContext";
import type { BackendId } from "@/agentMode/session/types";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AgentDeleteModal } from "@/agents/ui/AgentDeleteModal";
import { useHermeticHome } from "@/agentMode/backends/opencode/testing/hermeticHome";
import { resetSettings } from "@/settings/model";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as obsidian from "obsidian";
import type { App } from "obsidian";
import React from "react";

jest.mock("@/entitlement");
jest.mock("@/agents/ui/AgentDeleteModal", () => ({
  AgentDeleteModal: jest.fn(() => ({ open: jest.fn() })),
}));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/940";
const LOCKED_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/950";
const SETUP_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/962";
const ARCHIVED_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";

const setRequestUrlImpl = (
  obsidian as unknown as { __setRequestUrlImpl: (impl: jest.Mock) => void }
).__setRequestUrlImpl;

const FOLDER = "copilot/teammates/coco";
const LEO_URL = "https://images.brevilabs.com/agent-faces/leo.webp";
const KAI_URL = "https://images.brevilabs.com/agent-faces/kai.webp";

const MODELS: AgentModelChoices = {
  models: [
    {
      name: "opus",
      displayName: "Opus 5.5",
      provider: "agent",
      enabled: true,
      _group: "Claude",
      _backendId: "claude",
    },
    {
      name: "sonnet",
      displayName: "Sonnet 5.5",
      provider: "agent",
      enabled: true,
      _group: "Claude",
      _backendId: "claude",
    },
  ],
  effortOptionsByModelKey: {},
  initial: { baseModelId: "opus", effort: null },
};

function seed(vault: FakeAgentVault, slug: string, name: string, title = "") {
  vault.writeByHand(
    `copilot/teammates/${slug}/instructions.md`,
    `---\nname: ${name}\ntitle: ${title}\nface: face.webp\nmodel: ''\n---\nYou keep the whole vault in view. Answer briefly.`
  );
}

interface ProfileHarnessProps {
  store: CustomAgentStore;
  app: App;
  handlers: {
    onBack: () => void;
    onNewChat: (agent: CustomAgent) => void;
    onSetUp: (backendId: BackendId) => void;
  };
  setupProblem?: AgentSetupProblem;
}

const archivedChats = jest.fn(async (id: string, _archived: boolean) => ({ id, archivedAt: 10 }));
const hiddenChats = {
  workingIn: jest.fn((_slug: string): string | null => "Maya"),
  stopAgent: jest.fn((_slug: string) => {}),
} as unknown as HiddenAgentChats;

function ProfileHarness({ store, app, handlers, setupProblem }: ProfileHarnessProps) {
  const coco = useCustomAgents(store).find((agent) => agent.slug === "coco");
  const manager = {
    getChatHistoryItems: async () => [
      { id: "a.md", agent: "coco" },
      { id: "old.md", agent: "coco", archivedAt: 5 },
      { id: "maya.md", agent: "maya" },
    ],
    getSession: () => undefined,
    closeChatSession: async () => {},
    setChatArchived: archivedChats,
  } as unknown as AgentSessionManager;
  if (!coco) return null;
  return (
    <AgentProfile
      agent={coco}
      app={app}
      manager={manager}
      store={store}
      hiddenChats={hiddenChats}
      hostSessionId="host"
      getModels={() => MODELS}
      setupProblem={setupProblem}
      {...handlers}
    />
  );
}

async function setup(setupProblem?: AgentSetupProblem) {
  await setCustomAgentsAccess("team");
  const vault = createFakeAgentVault();
  seed(vault, "coco", "Coco", "Keeps the whole vault in view");
  seed(vault, "maya", "Maya");
  vault.writeByHand(`${FOLDER}/MEMORY.md`, "## How to work\n\nLead with user value.\n");
  vault.writeByHand(`${FOLDER}/face.webp`, webpBytes(1));
  const newLeaf = { openFile: jest.fn().mockResolvedValue(undefined) };
  const app = {
    ...vault.app,
    metadataCache: { getCache: () => null },
    workspace: { getLeavesOfType: () => [], getLeaf: jest.fn(() => newLeaf) },
  } as unknown as App;
  const store = new CustomAgentStore(app);
  await store.start();
  const handlers = { onBack: jest.fn(), onNewChat: jest.fn(), onSetUp: jest.fn() };
  render(
    <TooltipProvider>
      <ProfileHarness store={store} app={app} handlers={handlers} setupProblem={setupProblem} />
    </TooltipProvider>
  );
  await waitFor(() => expect(screen.getByText(/^2 chats · since /)).not.toBeNull());
  return { vault, app, store, newLeaf, handlers };
}

function startEditing(button: string): HTMLInputElement {
  fireEvent.click(screen.getByRole("button", { name: button }));
  return screen.getByRole<HTMLInputElement>("textbox");
}

describe("AgentProfile", () => {
  beforeAll(() => {
    window.ResizeObserver = jest.fn(() => ({
      observe: jest.fn(),
      unobserve: jest.fn(),
      disconnect: jest.fn(),
    }));
  });

  beforeEach(() => resetSettings());

  describe("AgentProfile()", () => {
    useHermeticHome();

    it("shows the agent's chats and its saved rules from the vault", async () => {
      await setup();

      expect(screen.getByRole("button", { name: /Rules Coco remembers/ }).textContent).toContain(
        "1 rule"
      );
    });

    it("opens the agent's instructions.md in a new tab of the main editor area from its row", async () => {
      const { app, newLeaf } = await setup();

      fireEvent.click(screen.getByRole("button", { name: /What Coco handles/ }));

      await waitFor(() =>
        expect(newLeaf.openFile).toHaveBeenCalledWith(
          app.vault.getAbstractFileByPath(`${FOLDER}/instructions.md`),
          { active: true, eState: undefined }
        )
      );
    });

    it("starts a new chat with this agent and goes back", async () => {
      const { handlers } = await setup();

      fireEvent.click(screen.getByRole("button", { name: "New chat with Coco" }));
      fireEvent.click(screen.getByRole("button", { name: "Back to chat" }));

      expect(handlers.onNewChat).toHaveBeenCalledWith(expect.objectContaining({ slug: "coco" }));
      expect(handlers.onBack).toHaveBeenCalledTimes(1);
    });

    it(`renames the agent in its instructions.md and keeps its folder (${ISSUE})`, async () => {
      const { vault } = await setup();
      const pathsBefore = vault.listPaths();

      const input = startEditing("Rename Coco");
      fireEvent.change(input, { target: { value: "Cocoa" } });
      fireEvent.keyDown(input, { key: "Enter" });

      expect(await screen.findByRole("button", { name: "Rename Cocoa" })).not.toBeNull();
      expect(vault.readText(`${FOLDER}/instructions.md`)).toContain("name: Cocoa");
      expect(vault.listPaths()).toEqual(pathsBefore);
    });

    it(`refuses another agent's name and writes nothing (${ISSUE})`, async () => {
      const { vault } = await setup();
      const before = vault.readText(`${FOLDER}/instructions.md`);

      const input = startEditing("Rename Coco");
      fireEvent.change(input, { target: { value: "MAYA" } });
      fireEvent.keyDown(input, { key: "Enter" });

      expect(
        await screen.findByText("Maya is already on your team. Pick another name.")
      ).not.toBeNull();
      expect(vault.readText(`${FOLDER}/instructions.md`)).toBe(before);
    });

    it(`shows the instruction's first sentence once the title is emptied (${ISSUE})`, async () => {
      const { vault } = await setup();

      const input = startEditing("Change Coco's title");
      fireEvent.change(input, { target: { value: "" } });
      fireEvent.keyDown(input, { key: "Enter" });

      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Change Coco's title" }).textContent).toBe(
          "You keep the whole vault in view."
        )
      );
      expect(vault.readText(`${FOLDER}/instructions.md`)).not.toContain("Keeps the whole vault");
    });

    it(`sets the model future chats start on in the agent's instructions.md (${ISSUE})`, async () => {
      const { vault } = await setup();

      fireEvent.click(screen.getByRole("button", { name: /Opus 5\.5/ }));
      fireEvent.click(await screen.findByRole("option", { name: /Sonnet 5\.5/ }));
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

      await waitFor(() =>
        expect(vault.readText(`${FOLDER}/instructions.md`)).toContain(
          '{"baseModelId":"sonnet","effort":null}'
        )
      );
    });

    it(`pins the agent from Pin, writing the pin time to its instructions.md, and unpins it from Unpin (https://github.com/Brevilabs/obsidian-copilot-private/issues/1041)`, async () => {
      const { vault, store } = await setup();

      fireEvent.click(screen.getByRole("button", { name: "Pin" }));

      const unpin = await screen.findByRole("button", { name: "Unpin" });
      expect(vault.readText(`${FOLDER}/instructions.md`)).toMatch(/\npinnedAt: \d+/);
      expect(store.getAgents().find((agent) => agent.slug === "coco")?.pinnedAt).toEqual(
        expect.any(Number)
      );

      fireEvent.click(unpin);

      expect(await screen.findByRole("button", { name: "Pin" })).not.toBeNull();
      expect(vault.readText(`${FOLDER}/instructions.md`)).not.toContain("pinnedAt:");
    });

    it(`downloads the preset faces only once the face picker opens, shows the face worn as chosen, and saves a picked preset byte for byte (${ISSUE})`, async () => {
      const requestUrl = jest.fn(async ({ url }: { url: string }) =>
        url === PRESET_FACES_URL
          ? {
              json: {
                faces: [
                  { id: "leo", alt: "Leo", url: LEO_URL },
                  { id: "kai", alt: "Kai", url: KAI_URL },
                ],
              },
            }
          : { arrayBuffer: url === LEO_URL ? webpBytes(1) : webpBytes(2) }
      );
      setRequestUrlImpl(requestUrl);
      const { vault } = await setup();
      expect(requestUrl).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "Change Coco's face" }));
      const picker = within(await screen.findByRole("dialog"));
      const worn = await picker.findByRole("button", { name: "Leo" });
      await waitFor(() => expect(worn.getAttribute("aria-pressed")).toBe("true"));
      fireEvent.click(picker.getByRole("button", { name: "Kai" }));

      await waitFor(() =>
        expect(Array.from(new Uint8Array(vault.readBytes(`${FOLDER}/face.webp`) ?? []))).toEqual(
          Array.from(new Uint8Array(webpBytes(2)))
        )
      );
      expect(requestUrl.mock.calls.map(([{ url }]) => url)).toEqual([
        PRESET_FACES_URL,
        LEO_URL,
        KAI_URL,
      ]);
    });

    it(`asks before deleting, counting the chats it will archive, then deletes the agent's folder and archives only its unarchived chats (${ISSUE})`, async () => {
      const { vault } = await setup();

      fireEvent.click(screen.getByRole("button", { name: "Delete Coco…" }));
      await waitFor(() => expect(AgentDeleteModal).toHaveBeenCalledTimes(1));
      const [, details, confirm] = jest.mocked(AgentDeleteModal).mock.calls[0] as unknown as [
        unknown,
        { chatCount: number; memoryRules: number | null },
        () => void,
      ];
      expect(details).toMatchObject({ chatCount: 1, memoryRules: 1 });
      expect(vault.trashedPaths).toEqual([]);
      confirm();

      await waitFor(() =>
        expect(obsidian.Notice).toHaveBeenCalledWith("Deleted Coco and archived 1 chat.")
      );
      expect(hiddenChats.stopAgent).toHaveBeenCalledWith("coco");
      expect(archivedChats.mock.calls.map(([id]) => id)).toEqual(["a.md"]);
      expect(vault.trashedPaths).toEqual([FOLDER]);
    });

    it.each([
      { license: "a stored license key that is not valid", access: "free" },
      { license: "no license key", access: "keyless" },
      {
        license: "a paid plan without custom agents",
        access: "plus-without-custom-agents",
      },
    ] as const)(
      `shows the same locked profile for $license: the valid Supporter license banner with Enter license key, a model that can't change and Delete but no New chat, and still deletes the agent and archives its chats (${LOCKED_ISSUE})`,
      async ({ access }) => {
        jest.mocked(AgentDeleteModal).mockClear();
        archivedChats.mockClear();
        const { vault } = await setup();

        await act(() => setCustomAgentsAccess(access));

        expect(
          screen.getByText("Coco can't chat without a valid Supporter license.")
        ).not.toBeNull();
        expect(
          screen.getByText("Locked until you enter a valid Supporter license key")
        ).not.toBeNull();
        expect(screen.getByRole("button", { name: "Enter license key" })).not.toBeNull();
        expect(screen.queryByRole("button", { name: "New chat with Coco" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Rename Coco" })).toBeNull();
        expect(screen.getByRole("button", { name: /Opus 5\.5/ }).hasAttribute("disabled")).toBe(
          true
        );
        fireEvent.click(screen.getByRole("button", { name: "Delete Coco…" }));
        await waitFor(() => expect(AgentDeleteModal).toHaveBeenCalledTimes(1));
        const [, , confirm] = jest.mocked(AgentDeleteModal).mock.calls[0] as unknown as [
          unknown,
          unknown,
          () => void,
        ];
        confirm();

        await waitFor(() => expect(vault.trashedPaths).toEqual([FOLDER]));
        expect(archivedChats.mock.calls.map(([id]) => id)).toEqual(["a.md"]);
      }
    );

    it(`says why an agent whose coding agent isn't set up here can't chat, offers that coding agent's setup, and keeps New chat unavailable (${SETUP_ISSUE})`, async () => {
      const { handlers } = await setup({ kind: "coding_agent", backendId: "opencode" });

      expect(
        screen.getByText("Coco runs on OpenCode, which isn't set up on this device.")
      ).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Set up OpenCode" }));
      fireEvent.click(screen.getByRole("button", { name: "New chat with Coco" }));

      expect(handlers.onSetUp).toHaveBeenCalledWith("opencode");
      expect(handlers.onNewChat).not.toHaveBeenCalled();
      expect(screen.getByRole("alert").textContent).toBe("Pick a model that runs on this device.");
    });

    it(`lets a setup-locked agent change its model, rename and change its face like any agent (${SETUP_ISSUE})`, async () => {
      const { vault } = await setup({ kind: "model", modelName: "gpt-6" });

      expect(
        screen.getByText("Coco's model, gpt-6, isn't available on this device.")
      ).not.toBeNull();
      expect(screen.queryByRole("button", { name: /^Set up/ })).toBeNull();
      expect(screen.getByRole("button", { name: "Rename Coco" })).not.toBeNull();
      expect(screen.getByRole("button", { name: "Change Coco's face" })).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /Opus 5\.5/ }));
      fireEvent.click(await screen.findByRole("option", { name: /Sonnet 5\.5/ }));
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

      await waitFor(() =>
        expect(vault.readText(`${FOLDER}/instructions.md`)).toContain(
          '{"baseModelId":"sonnet","effort":null}'
        )
      );
    });

    it(`tells the delete dialog which chat the agent is working in when an @ runs it (https://github.com/Brevilabs/obsidian-copilot-private/issues/945)`, async () => {
      await setup();

      fireEvent.click(screen.getByRole("button", { name: "Delete Coco…" }));
      await waitFor(() => expect(AgentDeleteModal).toHaveBeenCalledTimes(1));

      expect(hiddenChats.workingIn).toHaveBeenCalledWith("coco");
      expect(jest.mocked(AgentDeleteModal).mock.calls[0][1]).toMatchObject({ workingIn: "Maya" });
    });
  });

  describe("useAgentHomeProfile()", () => {
    useHermeticHome();

    interface HomeProfileHarnessProps {
      store: CustomAgentStore;
      options: Omit<AgentHomeProfileOptions, "store" | "teammates">;
      teammates: Omit<AgentHomeTeammates, "agents">;
      onProfile: (profile: AgentHomeProfile) => void;
    }

    function HomeProfileHarness({ store, options, teammates, onProfile }: HomeProfileHarnessProps) {
      const agents = useCustomAgents(store);
      const profile = useAgentHomeProfile({
        ...options,
        store,
        teammates: { ...teammates, agents },
      });
      onProfile(profile);
      return (
        <>
          {profile.cover(<div data-testid="chat">The chat</div>)}
          {profile.lockedRoster?.note}
        </>
      );
    }

    async function setupHome({
      isLanding = true,
      gate = "full",
      needsSetup = new Map(),
      chatHistoryItems = [],
      archivedChatItems = [],
      archivedPlace,
    }: {
      archivedPlace?: string;
      isLanding?: boolean;
      gate?: AgentHomeTeammates["gate"];
      needsSetup?: AgentHomeTeammates["needsSetup"];
      chatHistoryItems?: ChatHistoryItem[];
      archivedChatItems?: ChatHistoryItem[];
    } = {}) {
      await setCustomAgentsAccess("team");
      const vault = createFakeAgentVault();
      seed(vault, "coco", "Coco", "Keeps the whole vault in view");
      const app = {
        ...vault.app,
        metadataCache: { getCache: () => null },
        workspace: { getLeavesOfType: () => [], getLeaf: jest.fn() },
      } as unknown as App;
      const store = new CustomAgentStore(app);
      await store.start();
      const manager = {
        getChatHistoryItems: async () => [],
        getSession: () => undefined,
        createSession: jest.fn(async () => ({})),
      } as unknown as AgentSessionManager & { createSession: jest.Mock };
      const teammates = {
        selected: null,
        select: jest.fn(async () => {}),
        switching: false,
        loaded: true,
        defaultSlug: null,
        needsSetup,
        gate,
        newAgent: undefined,
        openCreateDialog: jest.fn(),
        getModels: () => MODELS,
      };
      const loadChat = jest.fn(async () => {});
      let latest: AgentHomeProfile | null = null;
      render(
        <AppContext.Provider value={app}>
          <ChatInputProvider>
            <TooltipProvider>
              <HomeProfileHarness
                store={store}
                teammates={teammates}
                onProfile={(profile) => (latest = profile)}
                options={{
                  manager,
                  hiddenChats,
                  manifest: { id: "copilot" } as obsidian.PluginManifest,
                  sessionId: "session-1",
                  chatInputId: "input-1",
                  isLanding,
                  history: { chatHistoryItems, archivedChatItems, loadChat },
                  archivedPlace,
                }}
              />
            </TooltipProvider>
          </ChatInputProvider>
        </AppContext.Provider>
      );
      await waitFor(() => expect(latest?.agent).toBeNull());
      const profile = () => latest as unknown as AgentHomeProfile;
      return { manager, teammates, loadChat, profile };
    }

    async function openCocoProfile(profile: () => AgentHomeProfile) {
      act(() => profile().open("coco"));
      await screen.findByText(/^0 chats · since /);
      return screen.getByRole("button", { name: "New chat with Coco" });
    }

    it(`covers the chat with a teammate's profile and keeps the chat mounted underneath (${ISSUE})`, async () => {
      const { profile } = await setupHome();

      expect(screen.getByTestId("chat")).not.toBeNull();
      expect(screen.queryByRole("button", { name: "New chat with Coco" })).toBeNull();

      await openCocoProfile(profile);

      expect(profile().agent?.slug).toBe("coco");
      expect(screen.getByTestId("chat")).not.toBeNull();
    });

    it(`tells the delete dialog where the teammate's archived chats will be found (${ARCHIVED_ISSUE})`, async () => {
      const { profile } = await setupHome({ archivedPlace: "History" });
      await openCocoProfile(profile);
      jest.mocked(AgentDeleteModal).mockClear();

      fireEvent.click(screen.getByRole("button", { name: "Delete Coco…" }));
      await waitFor(() => expect(AgentDeleteModal).toHaveBeenCalledTimes(1));

      expect(jest.mocked(AgentDeleteModal).mock.calls[0][1]).toMatchObject({
        archivedPlace: "History",
      });
    });

    it(`closes the profile and goes back to the chat on leave (${ISSUE})`, async () => {
      const { profile } = await setupHome();
      await openCocoProfile(profile);

      act(() => profile().leave());

      expect(profile().agent).toBeNull();
      expect(screen.queryByRole("button", { name: "New chat with Coco" })).toBeNull();
    });

    it("opens a saved chat whose teammate needs no setup", async () => {
      const chat = { id: "a.md", agent: "coco", backendId: "claude" } as ChatHistoryItem;
      const { profile, loadChat } = await setupHome({ chatHistoryItems: [chat] });

      await act(async () => {
        await profile().openChat("a.md");
      });

      expect(loadChat).toHaveBeenCalledWith("a.md");
      expect(profile().agent).toBeNull();
    });

    it(`opens the teammate's profile instead of a saved chat whose coding agent must be set up first (${SETUP_ISSUE})`, async () => {
      const chat = { id: "a.md", agent: "coco", backendId: "claude" } as ChatHistoryItem;
      const { profile, loadChat } = await setupHome({
        chatHistoryItems: [chat],
        needsSetup: new Map([["coco", { kind: "coding_agent", backendId: "claude" }]]),
      });

      await act(async () => {
        await profile().openChat("a.md");
      });

      expect(loadChat).not.toHaveBeenCalled();
      expect(profile().agent?.slug).toBe("coco");
    });

    it(`opens the teammate's profile instead of an archived chat whose coding agent must be set up first, as the new home's History view opens it (${ARCHIVED_ISSUE})`, async () => {
      const chat = { id: "a.md", agent: "coco", backendId: "claude" } as ChatHistoryItem;
      const { profile, loadChat } = await setupHome({
        archivedChatItems: [chat],
        needsSetup: new Map([["coco", { kind: "coding_agent", backendId: "claude" }]]),
      });

      await act(async () => {
        await profile().openChat("a.md");
      });

      expect(loadChat).not.toHaveBeenCalled();
      expect(profile().agent?.slug).toBe("coco");
    });

    it(`picks the teammate and closes its profile when New chat is clicked over a start screen (${SETUP_ISSUE})`, async () => {
      const { profile, teammates, manager } = await setupHome({ isLanding: true });
      const newChat = await openCocoProfile(profile);

      fireEvent.click(newChat);

      expect(teammates.select).toHaveBeenCalledWith("coco");
      expect(manager.createSession).not.toHaveBeenCalled();
      expect(profile().agent).toBeNull();
    });

    it(`tries a separate chat with the teammate, and says so when it cannot start, when New chat is clicked over a chat under way (${ISSUE})`, async () => {
      const { profile, teammates } = await setupHome({ isLanding: false });
      const newChat = await openCocoProfile(profile);
      jest.mocked(obsidian.Notice).mockClear();

      fireEvent.click(newChat);

      await waitFor(() =>
        expect(obsidian.Notice).toHaveBeenCalledWith(
          "Couldn't start a chat with Coco. Please try again."
        )
      );
      expect(teammates.select).not.toHaveBeenCalled();
      expect(profile().agent?.slug).toBe("coco");
    });

    it(`gives the roster a locked note and locked face handler only while teammates are locked (${LOCKED_ISSUE})`, async () => {
      const { profile } = await setupHome({ gate: "locked" });

      expect(typeof profile().lockedRoster?.onOpen).toBe("function");
      expect(screen.getByRole("button", { name: "Enter license key" })).not.toBeNull();
    });

    it("gives the roster no locked handlers when teammates are unlocked", async () => {
      const { profile } = await setupHome({ gate: "full" });

      expect(profile().lockedRoster).toBeUndefined();
    });
  });

  describe("toggleAgentPin()", () => {
    const PIN_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1041";

    function fakeStore(updateAgent: jest.Mock): CustomAgentStore {
      return { updateAgent } as unknown as CustomAgentStore;
    }

    it(`pins an unpinned agent at the current time and unpins a pinned one (${PIN_ISSUE})`, async () => {
      const now = jest.spyOn(Date, "now").mockReturnValue(1_700);
      const updateAgent = jest.fn().mockResolvedValue(undefined);

      await toggleAgentPin(fakeStore(updateAgent), { slug: "coco", name: "Coco", pinnedAt: null });
      await toggleAgentPin(fakeStore(updateAgent), { slug: "maya", name: "Maya", pinnedAt: 900 });

      now.mockRestore();

      expect(updateAgent.mock.calls).toEqual([
        ["coco", { pinnedAt: 1_700 }],
        ["maya", { pinnedAt: null }],
      ]);
    });

    it(`says the agent couldn't be pinned or unpinned when its instructions.md can't be written (${PIN_ISSUE})`, async () => {
      const updateAgent = jest.fn().mockRejectedValue(new Error("No agent at coco."));

      await toggleAgentPin(fakeStore(updateAgent), { slug: "coco", name: "Coco", pinnedAt: null });
      await toggleAgentPin(fakeStore(updateAgent), { slug: "coco", name: "Coco", pinnedAt: 900 });

      expect(jest.mocked(obsidian.Notice).mock.calls.slice(-2)).toEqual([
        ["Couldn't pin Coco."],
        ["Couldn't unpin Coco."],
      ]);
    });
  });

  describe("agentDeleteNotice()", () => {
    it(`names the deleted agent and how many of its chats were archived (${ISSUE})`, () => {
      expect([
        agentDeleteNotice("Coco", { archivedChats: 3, agentDeleted: true }),
        agentDeleteNotice("Coco", { archivedChats: 1, agentDeleted: true }),
        agentDeleteNotice("Coco", { archivedChats: 0, agentDeleted: true }),
      ]).toEqual([
        "Deleted Coco and archived 3 chats.",
        "Deleted Coco and archived 1 chat.",
        "Deleted Coco.",
      ]);
    });

    it(`says the agent couldn't be deleted when its folder stayed (${ISSUE})`, () => {
      expect(agentDeleteNotice("Coco", { archivedChats: 0, agentDeleted: false })).toBe(
        "Couldn't delete Coco."
      );
    });
  });
});
