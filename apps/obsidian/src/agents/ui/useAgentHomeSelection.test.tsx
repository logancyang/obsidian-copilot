import type { CustomAgent, CustomAgentStore } from "@/agents/CustomAgentStore";
import { setCustomAgentsAccess } from "@/agents/testing/customAgentsAccess";
import { fakeAgentStore } from "@/agents/ui/testing/fakeAgentStore";
import {
  agentComposerHint,
  defaultTeammate,
  saveDefaultTeammate,
  useAgentHomeSelection,
  useAgentHomeTeammates,
  type AgentHomeChat,
} from "@/agents/ui/useAgentHomeSelection";
import type { AgentSetupProblems } from "@/agents/agentMode/useAgentSetupProblems";
import type { AgentModelChoices } from "@/agents/ui/CreateAgentForm";
import { CreateAgentModal } from "@/agents/ui/CreateAgentModal";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { AppContext } from "@/context";
import { logError } from "@/logger";
import { getSettings, resetSettings, setSettings } from "@/settings/model";
import { act, renderHook } from "@testing-library/react";
import { Notice, type App } from "obsidian";
import React from "react";

jest.mock("@/entitlement");
/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const mockChatInput = { focusInput: jest.fn(), insertTextWithPills: jest.fn() };
jest.mock("@/context/ChatInputContext", () => ({ useChatInput: () => mockChatInput }));
let mockSetupProblems: AgentSetupProblems = new Map();
jest.mock("@/agents/agentMode/useAgentSetupProblems", () => ({
  useAgentSetupProblems: () => mockSetupProblems,
}));
/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const MOCK_MODELS = { models: [], effortOptionsByModelKey: {}, initial: null };
jest.mock("@/agentMode/ui/agentModelPickerHelpers", () => ({
  buildAgentModelChoices: () => MOCK_MODELS,
}));
jest.mock("@/agents/ui/CreateAgentModal", () => ({
  CreateAgentModal: jest.fn(() => ({ open: jest.fn() })),
}));
jest.mock("@/agents/agentMode/agentChats", () => ({ agentBackend: () => ({}) }));
jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/588";
const LOCKED_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/950";
const PROFILE_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/940";
const SETUP_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/962";
const HOME_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";
const DEFAULT_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1141";

function agent(slug: string, name: string): CustomAgent {
  return {
    slug,
    name,
    title: `${name}'s job`,
    faceSrc: `face:${slug}`,
    model: { baseModelId: "haiku", effort: "low" },
  } as CustomAgent;
}

const COCO = agent("coco", "Coco");
const MAYA = agent("maya", "Maya");
const LEO = agent("leo", "Leo");
const PINNED_LEO = { ...LEO, pinnedAt: 1 };
const DEFAULT_ROW = [PINNED_LEO, COCO, MAYA];

const NEW_CHAT: AgentHomeChat = {
  sessionId: "session-1",
  chatInputId: "input-1",
  agentSlug: null,
  isLanding: true,
};

const ALL_RUN_HERE: ReadonlySet<string> = new Set();

function renderSelection(
  store: CustomAgentStore,
  chat: AgentHomeChat = NEW_CHAT,
  switchAgent: (agent: CustomAgent | null) => Promise<void> = jest.fn(() => new Promise(() => {})),
  needsSetup: ReadonlySet<string> = ALL_RUN_HERE,
  keepTeammatePicked = false
) {
  const hook = renderHook(
    (props: { current: AgentHomeChat; needsSetup?: ReadonlySet<string> }) =>
      useAgentHomeSelection(
        store,
        props.current,
        switchAgent,
        props.needsSetup ?? needsSetup,
        keepTeammatePicked
      ),
    { initialProps: { current: chat } }
  );
  return { ...hook, switchAgent };
}

function renderTeammatePickedSelection(
  store: CustomAgentStore,
  chat: AgentHomeChat = NEW_CHAT,
  switchAgent?: (agent: CustomAgent | null) => Promise<void>,
  needsSetup: ReadonlySet<string> = ALL_RUN_HERE
) {
  return renderSelection(store, chat, switchAgent, needsSetup, true);
}

function renderLandingSelection(
  agents: readonly CustomAgent[],
  needsSetup: ReadonlySet<string> = ALL_RUN_HERE
) {
  const chat = { current: NEW_CHAT };
  const switchAgent = jest.fn(async (picked: CustomAgent | null) => {
    chat.current = { ...chat.current, agentSlug: picked?.slug ?? null };
  });
  const hook = renderHook(
    (props: { needsSetup: ReadonlySet<string> }) =>
      useAgentHomeSelection(
        fakeAgentStore(agents).store,
        chat.current,
        switchAgent,
        props.needsSetup,
        true
      ),
    { initialProps: { needsSetup } }
  );
  const started = () =>
    act(async () => {
      await (switchAgent.mock.results.at(-1)?.value as Promise<void>);
    });
  return { ...hook, switchAgent, started };
}

function rememberLastAgent(slug: string | undefined) {
  setSettings((cur) => ({ agentMode: { ...cur.agentMode, lastTeammate: slug } }));
}

function saveDefault(slug: string) {
  setSettings((cur) => ({ agentMode: { ...cur.agentMode, defaultTeammate: slug } }));
}

describe("useAgentHomeSelection", () => {
  beforeEach(async () => {
    resetSettings();
    await setCustomAgentsAccess("team");
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("useAgentHomeSelection()", () => {
    it("lists the agents and selects Copilot on a new chat when the last chat started was a Copilot chat", () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderSelection(store);

      expect(result.current.agents).toEqual([COCO, MAYA]);
      expect(result.current.selected).toBeNull();
      expect(switchAgent).not.toHaveBeenCalled();
    });

    it(`selects the agent of the last chat started and switches the new chat to it (${ISSUE})`, () => {
      rememberLastAgent("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderSelection(store);

      expect(switchAgent).toHaveBeenCalledWith(MAYA);
      expect(result.current.selected).toBe(MAYA);
    });

    it(`keeps Copilot when the agent of the last chat started no longer exists (${ISSUE})`, () => {
      rememberLastAgent("gone");
      const { store } = fakeAgentStore([COCO]);
      const { result, switchAgent } = renderSelection(store);

      expect(result.current.selected).toBeNull();
      expect(switchAgent).not.toHaveBeenCalled();
    });

    it(`keeps the agent a new chat was started with, as by the start-a-chat command, over the last chat's agent (${ISSUE})`, () => {
      rememberLastAgent("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderSelection(store, { ...NEW_CHAT, agentSlug: "coco" });

      expect(switchAgent).not.toHaveBeenCalled();
      expect(result.current.selected).toBe(COCO);
    });

    it(`switches to the last chat's agent once the agents load after the home opened (${ISSUE})`, () => {
      rememberLastAgent("maya");
      const { store, publish } = fakeAgentStore([]);
      const { result, switchAgent } = renderSelection(store);
      expect(switchAgent).not.toHaveBeenCalled();

      publish([COCO, MAYA]);

      expect(switchAgent).toHaveBeenCalledWith(MAYA);
      expect(result.current.selected).toBe(MAYA);
    });

    it(`keeps the user's pick on that new chat when the agents change later (${ISSUE})`, () => {
      rememberLastAgent("maya");
      const { store, publish } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderSelection(store);

      act(() => void result.current.select(null));
      publish([COCO, MAYA, agent("leo", "Leo")]);

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[MAYA], [null]]);
      expect(result.current.selected).toBeNull();
    });

    it(`moves a new chat back to Copilot once when its agent's folder is deleted before the first message (${ISSUE})`, () => {
      rememberLastAgent("maya");
      const { store, publish } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderSelection(store, { ...NEW_CHAT, agentSlug: "maya" });
      expect(switchAgent).not.toHaveBeenCalled();

      publish([COCO]);
      publish([COCO, agent("leo", "Leo")]);

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[null]]);
      expect(result.current.selected).toBeNull();
    });

    it(`moves a new chat on an agent back to Copilot once the license check locks custom agents (${LOCKED_ISSUE})`, async () => {
      rememberLastAgent("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { rerender, switchAgent } = renderSelection(store);
      expect(switchAgent).toHaveBeenLastCalledWith(MAYA);

      await act(() => setCustomAgentsAccess("free"));
      rerender({ current: { ...NEW_CHAT, agentSlug: "maya" } });

      expect(switchAgent).toHaveBeenLastCalledWith(null);
    });

    it(`keeps Copilot on a new chat instead of the last chat's agent when that agent's model can't run on this device (${SETUP_ISSUE})`, () => {
      rememberLastAgent("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderSelection(
        store,
        NEW_CHAT,
        undefined,
        new Set(["maya"])
      );

      expect(switchAgent).not.toHaveBeenCalled();
      expect(result.current.selected).toBeNull();
    });

    it(`moves a new chat on an agent back to Copilot once that agent's model can't run on this device (${SETUP_ISSUE})`, () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const chat = { ...NEW_CHAT, agentSlug: "maya" };
      const { rerender, switchAgent } = renderSelection(store, chat);
      expect(switchAgent).not.toHaveBeenCalled();

      rerender({ current: chat, needsSetup: new Set(["maya"]) });

      expect(switchAgent).toHaveBeenLastCalledWith(null);
    });

    it("switches the new chat to a picked agent and shows it as selected right away", () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderSelection(store);

      act(() => void result.current.select("coco"));

      expect(switchAgent).toHaveBeenCalledWith(COCO);
      expect(result.current.selected).toBe(COCO);
    });

    it("switches the new chat to an agent the store lists before the home re-renders, such as one just created, for https://github.com/Brevilabs/obsidian-copilot-private/issues/939", () => {
      const KAI = agent("kai", "Kai");
      let listed: readonly CustomAgent[] = [COCO];
      const store = {
        subscribe: () => () => {},
        getAgents: () => listed,
      } as unknown as CustomAgentStore;
      const { result, switchAgent } = renderSelection(store);
      const selectFromLastRender = result.current.select;

      listed = [COCO, KAI];
      act(() => void selectFromLastRender("kai"));

      expect(switchAgent).toHaveBeenCalledWith(KAI);
    });

    it("shows the chat's own agent once the switch has landed", async () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, rerender } = renderSelection(store, NEW_CHAT, () => Promise.resolve());

      await act(() => result.current.select("coco"));
      rerender({ current: { ...NEW_CHAT, sessionId: "session-2", agentSlug: "coco" } });

      expect(result.current.selected).toBe(COCO);
    });

    it.each([
      ["model", { model: { baseModelId: "sonnet", effort: "low" } }],
      ["effort", { model: { baseModelId: "haiku", effort: "medium" } }],
      ["name", { name: "Cocoa" }],
    ] as const)(
      `rebuilds a new chat on its picked agent when that agent's %s changes before the first message, so the chat starts as the agent now is (${PROFILE_ISSUE})`,
      async (_, change) => {
        const { store, publish } = fakeAgentStore([COCO, MAYA]);
        const switchAgent = jest.fn(() => Promise.resolve());
        const { result, rerender } = renderSelection(store, NEW_CHAT, switchAgent);
        await act(() => result.current.select("coco"));
        rerender({ current: { ...NEW_CHAT, sessionId: "session-2", agentSlug: "coco" } });

        const changed = { ...COCO, ...change } as CustomAgent;
        publish([changed, MAYA]);

        expect(switchAgent.mock.calls).toEqual([[COCO], [changed]]);
      }
    );

    it(`rebuilds a new chat started on an agent, as by the start-a-chat command, when that agent changes (${PROFILE_ISSUE})`, () => {
      const { store, publish } = fakeAgentStore([COCO, MAYA]);
      const { switchAgent } = renderSelection(store, { ...NEW_CHAT, agentSlug: "coco" });

      const changed = { ...COCO, model: { baseModelId: "sonnet", effort: null } } as CustomAgent;
      publish([changed, MAYA]);

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[changed]]);
    });

    it(`rebuilds a new chat in another tab when the user comes back to it after its agent changed (${PROFILE_ISSUE})`, () => {
      const { store, publish } = fakeAgentStore([COCO, MAYA]);
      const newCoco = { ...NEW_CHAT, agentSlug: "coco" };
      const { rerender, switchAgent } = renderSelection(store, newCoco);
      rerender({
        current: { sessionId: "other", chatInputId: "input-2", agentSlug: null, isLanding: false },
      });

      const changed = { ...COCO, model: { baseModelId: "sonnet", effort: null } } as CustomAgent;
      publish([changed, MAYA]);
      expect(switchAgent).not.toHaveBeenCalled();
      rerender({ current: newCoco });

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[changed]]);
    });

    it(`moves a new chat to Copilot and says why, without trying again, when its agent changes to a model whose chat cannot start (${PROFILE_ISSUE})`, async () => {
      const { store, publish } = fakeAgentStore([COCO, MAYA]);
      let fellBack!: () => void;
      const fallback = new Promise<void>((resolve) => (fellBack = resolve));
      const switchAgent = jest.fn((agent: CustomAgent | null) => {
        if (agent) return Promise.reject(new Error("OpenCode isn't set up."));
        fellBack();
        return Promise.resolve();
      });
      const { rerender } = renderSelection(store, { ...NEW_CHAT, agentSlug: "coco" }, switchAgent);

      const changed = { ...COCO, model: { baseModelId: "opencode/beam-free", effort: null } };
      publish([changed, MAYA]);
      await act(() => fallback);
      rerender({ current: { ...NEW_CHAT, sessionId: "session-2", agentSlug: null } });
      publish([{ ...changed, name: "Cocoa" }, MAYA]);

      expect(switchAgent.mock.calls).toEqual([[changed], [null]]);
      expect(Notice).toHaveBeenCalledWith(
        "Couldn't start a chat with Coco. OpenCode isn't set up."
      );
    });

    it(`leaves a new chat as it is when only its agent's face changes, so a model picked for that chat stays (${PROFILE_ISSUE})`, () => {
      const { store, publish } = fakeAgentStore([COCO, MAYA]);
      const { switchAgent } = renderSelection(store, { ...NEW_CHAT, agentSlug: "coco" });

      publish([{ ...COCO, faceSrc: "face:coco?2" }, MAYA]);

      expect(switchAgent).not.toHaveBeenCalled();
    });

    it("leaves a new chat as it is when only another agent changes", () => {
      const { store, publish } = fakeAgentStore([COCO, MAYA]);
      const { switchAgent } = renderSelection(store, { ...NEW_CHAT, agentSlug: "coco" });

      publish([COCO, { ...MAYA, name: "Maia" }]);

      expect(switchAgent).not.toHaveBeenCalled();
    });

    it("keeps a chat under way on the agent as it started when that agent changes", () => {
      const { store, publish } = fakeAgentStore([COCO, MAYA]);
      const { switchAgent } = renderSelection(store, {
        ...NEW_CHAT,
        agentSlug: "coco",
        isLanding: false,
      });

      publish([{ ...COCO, model: { baseModelId: "sonnet", effort: null } }, MAYA]);

      expect(switchAgent).not.toHaveBeenCalled();
    });

    it(`reports the new chat as switching from the pick until the picked agent's chat has started, so a message sent meanwhile waits for that agent (${ISSUE})`, async () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      let started!: () => void;
      const switchAgent = jest.fn(() => new Promise<void>((resolve) => (started = resolve)));
      const { result } = renderSelection(store, NEW_CHAT, switchAgent);
      expect(result.current.switching).toBe(false);

      let pick!: Promise<void>;
      act(() => {
        pick = result.current.select("coco");
      });
      expect(result.current.switching).toBe(true);

      await act(async () => {
        started();
        await pick;
      });
      expect(result.current.switching).toBe(false);
    });

    it(`moves the new chat to Copilot and says why when the picked agent's chat cannot start (${ISSUE})`, async () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const switchAgent = jest.fn((agent: CustomAgent | null) =>
        agent
          ? Promise.reject(new Error("Codex needs an update to run Copilot Teammates."))
          : Promise.resolve()
      );
      const { result } = renderSelection(store, NEW_CHAT, switchAgent);

      await act(() => result.current.select("coco"));

      expect(switchAgent.mock.calls).toEqual([[COCO], [null]]);
      expect(result.current.selected).toBeNull();
      expect(logError).toHaveBeenCalled();
      expect(Notice).toHaveBeenCalledWith(
        "Couldn't start a chat with Coco. Codex needs an update to run Copilot Teammates."
      );
    });

    it(`keeps a later pick when an earlier pick's chat fails to start (${ISSUE})`, async () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      let failCoco!: (error: Error) => void;
      const switchAgent = jest.fn((agent: CustomAgent | null) =>
        agent === COCO ? new Promise<void>((_, reject) => (failCoco = reject)) : Promise.resolve()
      );
      const { result, rerender } = renderSelection(store, NEW_CHAT, switchAgent);

      let coco!: Promise<void>;
      act(() => {
        coco = result.current.select("coco");
      });
      await act(() => result.current.select("maya"));
      rerender({ current: { ...NEW_CHAT, sessionId: "session-2", agentSlug: "maya" } });
      await act(async () => {
        failCoco(new Error("backend down"));
        await coco;
      });

      expect(switchAgent.mock.calls).toEqual([[COCO], [MAYA]]);
      expect(result.current.selected).toBe(MAYA);
    });

    it("says why when a chat cannot start on Copilot either, without trying again", async () => {
      const { store } = fakeAgentStore([COCO]);
      const failing = jest.fn(() => Promise.reject(new Error("Codex isn't set up.")));
      const { result } = renderSelection(store, { ...NEW_CHAT, agentSlug: "coco" }, failing);

      await act(() => result.current.select(null));

      expect(failing).toHaveBeenCalledTimes(1);
      expect(Notice).toHaveBeenCalledWith(
        "Couldn't start a chat with Copilot. Codex isn't set up."
      );
      expect(result.current.selected).toBe(COCO);
    });

    it(`remembers the chat's agent when its first message starts the chat (${ISSUE})`, () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const coco = { ...NEW_CHAT, agentSlug: "coco" };
      const { rerender } = renderSelection(store, coco);

      rerender({ current: { ...coco, isLanding: false } });

      expect(getSettings().agentMode.lastTeammate).toBe("coco");
    });

    it("remembers Copilot when a Copilot chat is started", () => {
      rememberLastAgent("gone");
      const { store } = fakeAgentStore([COCO]);
      const { rerender } = renderSelection(store);

      rerender({ current: { ...NEW_CHAT, isLanding: false } });

      expect(getSettings().agentMode.lastTeammate).toBeUndefined();
    });

    it("remembers nothing when the home opens a saved chat", () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { rerender } = renderSelection(store);

      rerender({
        current: {
          sessionId: "saved",
          chatInputId: "input-2",
          agentSlug: "maya",
          isLanding: false,
        },
      });

      expect(getSettings().agentMode.lastTeammate).toBeUndefined();
    });

    it("selects the agent of a chat already under way", () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderSelection(store, {
        ...NEW_CHAT,
        agentSlug: "coco",
        isLanding: false,
      });

      expect(result.current.selected).toBe(COCO);
      expect(switchAgent).not.toHaveBeenCalled();
    });

    it("shows the chat's own agent, not a pick still starting, once a message sent on the new chat has started it, for https://github.com/Brevilabs/obsidian-copilot-private/issues/938", () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, rerender } = renderSelection(store);
      act(() => void result.current.select("maya"));
      expect(result.current.selected).toBe(MAYA);

      rerender({ current: { ...NEW_CHAT, isLanding: false } });

      expect(result.current.selected).toBeNull();
    });

    it("shows no agent, and leaves the chat as it is, for a chat under way whose agent's folder is gone, for https://github.com/Brevilabs/obsidian-copilot-private/issues/938", () => {
      const { store } = fakeAgentStore([MAYA]);
      const { result, switchAgent } = renderSelection(store, {
        ...NEW_CHAT,
        agentSlug: "coco",
        isLanding: false,
      });

      expect(result.current.selected).toBeNull();
      expect(switchAgent).not.toHaveBeenCalled();
    });

    it(`lists no agents, switches nothing and remembers nothing while the stored license token awaits verification (${ISSUE})`, async () => {
      await setCustomAgentsAccess("unverified");
      rememberLastAgent("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, rerender, switchAgent } = renderSelection(store, {
        ...NEW_CHAT,
        agentSlug: "coco",
      });

      rerender({ current: { ...NEW_CHAT, agentSlug: "coco", isLanding: false } });

      expect(result.current.agents).toEqual([]);
      expect(result.current.selected).toBeNull();
      expect(switchAgent).not.toHaveBeenCalled();
      expect(getSettings().agentMode.lastTeammate).toBe("maya");
    });

    it(`starts the new chat once when the same agent is picked again while its chat is still starting (${HOME_ISSUE})`, () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderSelection(store);

      act(() => void result.current.select("maya"));
      act(() => void result.current.select("maya"));

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[MAYA]]);
    });

    it(`starts the new chat again when its agent changes a second time while the rebuild for the first change is still starting (${PROFILE_ISSUE})`, () => {
      const { store, publish } = fakeAgentStore([COCO, MAYA]);
      const { switchAgent } = renderSelection(store, { ...NEW_CHAT, agentSlug: "coco" });

      const onSonnet = { ...COCO, model: { baseModelId: "sonnet", effort: null } } as CustomAgent;
      const onHighEffort = { ...onSonnet, model: { baseModelId: "sonnet", effort: "high" } };
      publish([onSonnet, MAYA]);
      publish([onHighEffort, MAYA]);

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[onSonnet], [onHighEffort]]);
    });

    it(`names the teammate it is about to pick from the first render, so the home never shows no pick before the chat moves, while a teammate must stay picked (${HOME_ISSUE})`, () => {
      rememberLastAgent("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const switchAgent = jest.fn(() => new Promise<void>(() => {}));
      const shown: (string | null)[] = [];

      renderHook(() => {
        const selection = useAgentHomeSelection(store, NEW_CHAT, switchAgent, ALL_RUN_HERE, true);
        shown.push(selection.selected?.slug ?? null);
        return selection;
      });

      expect(shown[0]).toBe("maya");
      expect(shown).not.toContain(null);
      expect(switchAgent.mock.calls).toEqual([[MAYA]]);
    });

    it(`tries Copilot once and stops when no teammate can chat and Copilot's chat cannot start either, while a teammate must stay picked (${HOME_ISSUE})`, async () => {
      const { store } = fakeAgentStore([MAYA]);
      const switchAgent = jest.fn(
        (): Promise<void> =>
          switchAgent.mock.calls.length === 1
            ? Promise.reject(new Error("Claude isn't set up."))
            : new Promise(() => {})
      );
      const { result } = renderTeammatePickedSelection(
        store,
        { ...NEW_CHAT, agentSlug: "maya" },
        switchAgent,
        new Set(["maya"])
      );

      await act(() => result.current.select(null));

      expect(switchAgent.mock.calls).toEqual([[null]]);
      expect(Notice).toHaveBeenCalledWith(
        "Couldn't start a chat with Copilot. Claude isn't set up."
      );
    });

    it(`picks the last chat's teammate for a new chat while a teammate must stay picked, as on the Copilot home (${HOME_ISSUE})`, () => {
      rememberLastAgent("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderTeammatePickedSelection(store);

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[MAYA]]);
      expect(result.current.selected).toBe(MAYA);
    });

    it.each([
      ["no last chat's teammate is recorded", undefined],
      ["the last chat's teammate is gone", "gone"],
    ])(
      `picks the first teammate in the row's order while a teammate must stay picked and %s (${HOME_ISSUE})`,
      (_, last) => {
        rememberLastAgent(last);
        const { store } = fakeAgentStore([COCO, MAYA]);
        const { result, switchAgent } = renderTeammatePickedSelection(store);

        expect(jest.mocked(switchAgent).mock.calls).toEqual([[COCO]]);
        expect(result.current.selected).toBe(COCO);
      }
    );

    it(`skips teammates that can't chat on this device, the last chat's teammate included, while a teammate must stay picked (${HOME_ISSUE})`, () => {
      rememberLastAgent("coco");
      const { store } = fakeAgentStore([COCO, MAYA, LEO]);
      const { switchAgent } = renderTeammatePickedSelection(
        store,
        NEW_CHAT,
        undefined,
        new Set(["coco", "maya"])
      );

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[LEO]]);
    });

    it(`keeps Copilot while a teammate must stay picked but there are no teammates (${HOME_ISSUE})`, () => {
      const { store } = fakeAgentStore([]);
      const { result, switchAgent } = renderTeammatePickedSelection(store);

      expect(switchAgent).not.toHaveBeenCalled();
      expect(result.current.selected).toBeNull();
    });

    it(`picks the first teammate as soon as it exists while a teammate must stay picked (${HOME_ISSUE})`, () => {
      const { store, publish } = fakeAgentStore([]);
      const { switchAgent } = renderTeammatePickedSelection(store);

      publish([COCO]);

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[COCO]]);
    });

    it(`keeps the user's pick, and moves a new chat whose teammate is deleted to the next teammate, while a teammate must stay picked (${HOME_ISSUE})`, () => {
      const { store, publish } = fakeAgentStore([COCO, MAYA]);
      const { switchAgent } = renderTeammatePickedSelection(store, {
        ...NEW_CHAT,
        agentSlug: "maya",
      });
      expect(switchAgent).not.toHaveBeenCalled();

      publish([COCO]);

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[COCO]]);
    });

    it(`moves a new chat whose teammate's model stops running here to the next teammate, or to Copilot when none can chat, while a teammate must stay picked (${HOME_ISSUE})`, () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const chat = { ...NEW_CHAT, agentSlug: "maya" };
      const { rerender, switchAgent } = renderTeammatePickedSelection(store, chat);

      rerender({ current: chat, needsSetup: new Set(["maya"]) });
      expect(switchAgent).toHaveBeenLastCalledWith(COCO);
      rerender({
        current: { ...chat, chatInputId: "input-2" },
        needsSetup: new Set(["maya", "coco"]),
      });
      expect(switchAgent).toHaveBeenLastCalledWith(null);
    });

    it(`picks the next teammate, without trying the same one again or Copilot in between, when the picked one's chat cannot start while a teammate must stay picked (${HOME_ISSUE})`, async () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const switchAgent = jest.fn((picked: CustomAgent | null) =>
        picked === COCO
          ? Promise.reject(new Error("Codex isn't set up."))
          : picked === null
            ? Promise.resolve()
            : new Promise<void>(() => {})
      );
      const { result } = renderTeammatePickedSelection(store, NEW_CHAT, switchAgent);

      await act(() => result.current.select("coco"));

      expect(switchAgent.mock.calls).toEqual([[COCO], [MAYA]]);
      expect(result.current.selected).toBe(MAYA);
    });

    it(`leaves a Copilot chat under way on Copilot while a teammate must stay picked (${HOME_ISSUE})`, () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderTeammatePickedSelection(store, {
        ...NEW_CHAT,
        isLanding: false,
      });

      expect(switchAgent).not.toHaveBeenCalled();
      expect(result.current.selected).toBeNull();
    });

    it(`moves a new chat to Copilot once the license check locks teammates while a teammate must stay picked (${HOME_ISSUE})`, async () => {
      const { store } = fakeAgentStore([COCO, MAYA]);
      const chat = { ...NEW_CHAT, agentSlug: "maya" };
      const { rerender, switchAgent } = renderTeammatePickedSelection(store, chat);

      await act(() => setCustomAgentsAccess("free"));
      rerender({ current: chat });

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[null]]);
    });

    it(`picks the default teammate for a new chat over the last chat's teammate (${DEFAULT_ISSUE})`, () => {
      saveDefault("coco");
      rememberLastAgent("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderTeammatePickedSelection(store);

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[COCO]]);
      expect(result.current.selected).toBe(COCO);
      expect(result.current.defaultSlug).toBe("coco");
    });

    it(`makes the first teammate the default as soon as it exists, and keeps it when more teammates come (${DEFAULT_ISSUE})`, () => {
      const { store, publish } = fakeAgentStore([]);
      renderTeammatePickedSelection(store);
      expect(getSettings().agentMode.defaultTeammate).toBeUndefined();

      publish([COCO]);
      expect(getSettings().agentMode.defaultTeammate).toBe("coco");

      publish([PINNED_LEO, COCO, MAYA]);
      expect(getSettings().agentMode.defaultTeammate).toBe("coco");
    });

    it.each([
      ["the last chat's teammate", "maya", "maya"],
      [
        "the first teammate in the row, pinned first, with no last chat's teammate",
        undefined,
        "leo",
      ],
    ])(
      `saves %s as the default once in a vault with teammates and no default, and keeps it when the row and the last chat's teammate change (${DEFAULT_ISSUE})`,
      (_, last, expected) => {
        rememberLastAgent(last);
        const { store, publish } = fakeAgentStore([PINNED_LEO, COCO, MAYA]);
        renderTeammatePickedSelection(store);
        expect(getSettings().agentMode.defaultTeammate).toBe(expected);

        rememberLastAgent("coco");
        publish([{ ...COCO, pinnedAt: 1 }, PINNED_LEO, MAYA, agent("ada", "Ada")]);

        expect(getSettings().agentMode.defaultTeammate).toBe(expected);
      }
    );

    it(`saves over no default while a deleted default is still saved, and saves the last chat's teammate once the deleted one is cleared (${DEFAULT_ISSUE})`, () => {
      saveDefault("coco");
      rememberLastAgent("maya");
      const { store, publish } = fakeAgentStore([COCO, MAYA, LEO]);
      renderTeammatePickedSelection(store);

      publish([MAYA, LEO]);
      expect(getSettings().agentMode.defaultTeammate).toBe("coco");
      act(() =>
        setSettings((cur) => ({ agentMode: { ...cur.agentMode, defaultTeammate: undefined } }))
      );

      expect(getSettings().agentMode.defaultTeammate).toBe("maya");
    });

    it(`picks the default teammate again for the next new chat after a chat with another teammate (${DEFAULT_ISSUE})`, () => {
      saveDefault("coco");
      rememberLastAgent("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const chatWithMaya = { ...NEW_CHAT, agentSlug: "maya", isLanding: false };
      const { rerender, switchAgent } = renderTeammatePickedSelection(store, chatWithMaya);
      expect(switchAgent).not.toHaveBeenCalled();

      rerender({ current: { ...NEW_CHAT, sessionId: "session-2", chatInputId: "input-2" } });

      expect(jest.mocked(switchAgent).mock.calls).toEqual([[COCO]]);
    });

    it(`moves a new chat it picked to a default set meanwhile, but keeps a teammate the user picked for that chat (${DEFAULT_ISSUE})`, async () => {
      saveDefault("coco");
      const { result, switchAgent, started } = renderLandingSelection([COCO, MAYA, LEO]);
      await started();

      act(() => saveDefault("maya"));
      await started();
      expect(result.current.selected).toBe(MAYA);

      await act(() => result.current.select("leo"));
      act(() => saveDefault("coco"));

      expect(switchAgent.mock.calls).toEqual([[COCO], [MAYA], [LEO]]);
    });

    it(`keeps a teammate the user picks again after picking another, though the home had picked it first, when the default changes (${DEFAULT_ISSUE})`, async () => {
      saveDefault("coco");
      const { result, switchAgent, started } = renderLandingSelection([COCO, MAYA, LEO]);
      await started();

      await act(() => result.current.select("maya"));
      await act(() => result.current.select("coco"));
      act(() => saveDefault("leo"));

      expect(switchAgent.mock.calls).toEqual([[COCO], [MAYA], [COCO]]);
      expect(result.current.selected).toBe(COCO);
    });

    it(`picks the default teammate when asked while the user's pick of another teammate is still starting, so the new chat ends on the default (${DEFAULT_ISSUE})`, async () => {
      saveDefault("coco");
      const chat = { current: NEW_CHAT };
      let mayaStarts = () => {};
      const mayaStarted = new Promise<void>((resolve) => (mayaStarts = resolve));
      let landed = Promise.resolve();
      const switchAgent = jest.fn((picked: CustomAgent | null) => {
        landed = landed.then(async () => {
          if (picked === MAYA) await mayaStarted;
          chat.current = { ...chat.current, agentSlug: picked?.slug ?? null };
        });
        return landed;
      });
      const { result } = renderHook(() =>
        useAgentHomeSelection(
          fakeAgentStore([COCO, MAYA]).store,
          chat.current,
          switchAgent,
          ALL_RUN_HERE,
          true
        )
      );
      await act(() => landed);

      act(() => void result.current.select("maya"));
      let pickedDefault = Promise.resolve();
      act(() => void (pickedDefault = result.current.pickDefault()));
      mayaStarts();
      await act(() => pickedDefault);
      await act(() => landed);

      expect(switchAgent.mock.calls).toEqual([[COCO], [MAYA], [COCO]]);
      expect(chat.current.agentSlug).toBe("coco");
    });

    it(`picks another teammate while the default needs setup, keeps the default saved, and moves to the default once it can chat (${DEFAULT_ISSUE})`, async () => {
      saveDefault("coco");
      const { result, rerender, started } = renderLandingSelection([COCO, MAYA], new Set(["coco"]));
      await started();
      expect(result.current.selected).toBe(MAYA);
      expect(getSettings().agentMode.defaultTeammate).toBe("coco");

      rerender({ needsSetup: ALL_RUN_HERE });
      await started();

      expect(result.current.selected).toBe(COCO);
      expect(getSettings().agentMode.defaultTeammate).toBe("coco");
    });

    it(`keeps Copilot picked when no teammate can chat, whatever the default (${DEFAULT_ISSUE})`, () => {
      saveDefault("coco");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result, switchAgent } = renderTeammatePickedSelection(
        store,
        NEW_CHAT,
        undefined,
        new Set(["coco", "maya"])
      );

      expect(switchAgent).not.toHaveBeenCalled();
      expect(result.current.selected).toBeNull();
      expect(getSettings().agentMode.defaultTeammate).toBe("coco");
    });

    it.each([
      ["in today's layout", "team", false],
      ["while the stored license token awaits verification", "unverified", true],
      ["while the license locks teammates", "plus-without-custom-agents", true],
    ] as const)(
      `names and saves no default %s (${DEFAULT_ISSUE})`,
      async (_, access, keepTeammatePicked) => {
        await setCustomAgentsAccess(access);
        const { store } = fakeAgentStore([COCO, MAYA]);
        const { result } = renderSelection(
          store,
          NEW_CHAT,
          undefined,
          ALL_RUN_HERE,
          keepTeammatePicked
        );

        expect(result.current.defaultSlug).toBeNull();
        expect(getSettings().agentMode.defaultTeammate).toBeUndefined();
      }
    );
  });

  describe("useAgentHomeTeammates()", () => {
    const APP = {} as App;

    function teammatesManager(agentSlug: string | null) {
      return {
        getActiveSession: jest.fn(() => ({ internalId: "landing-1" })),
        getSession: jest.fn(() => ({ agentSlug })),
        replaceSessionInPlace: jest.fn(async () => ({ ready: Promise.resolve() })),
      } as unknown as AgentSessionManager & {
        getSession: jest.Mock;
        replaceSessionInPlace: jest.Mock;
      };
    }

    function renderTeammates(
      manager: AgentSessionManager,
      store: CustomAgentStore | undefined,
      isLanding = true,
      options?: { keepTeammatePicked: boolean }
    ) {
      return renderHook(
        () =>
          useAgentHomeTeammates(
            manager,
            store,
            { sessionId: "session-1", chatInputId: "input-1", isLanding },
            options
          ),
        {
          wrapper: ({ children }: { children: React.ReactNode }) => (
            <AppContext.Provider value={APP}>{children}</AppContext.Provider>
          ),
        }
      );
    }

    function createDialogOptions() {
      return jest.mocked(CreateAgentModal).mock.calls[0][1] as unknown as {
        store: CustomAgentStore;
        models: AgentModelChoices;
        onAskCopilot: (message: string) => void;
      };
    }

    afterEach(() => {
      mockSetupProblems = new Map();
    });

    it(`reports whether the store has read the teammates folder yet (https://github.com/Brevilabs/obsidian-copilot-private/issues/1138)`, () => {
      const { store, publish } = fakeAgentStore([], { loaded: false });
      const { result } = renderTeammates(teammatesManager(null), store);
      expect(result.current.loaded).toBe(false);

      publish([COCO]);

      expect(result.current.loaded).toBe(true);
    });

    it("selects the teammate of the chat under way, read from the manager's session", () => {
      const manager = teammatesManager("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);

      const { result } = renderTeammates(manager, store, false);

      expect(manager.getSession).toHaveBeenCalledWith("session-1");
      expect(result.current.agents).toEqual([COCO, MAYA]);
      expect(result.current.selected).toBe(MAYA);
    });

    it("rebuilds the start-screen chat in place when the user picks Copilot over its teammate", async () => {
      const manager = teammatesManager("coco");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result } = renderTeammates(manager, store);

      await act(async () => {
        await result.current.select(null);
      });

      expect(manager.replaceSessionInPlace).toHaveBeenCalledWith("landing-1", undefined, {
        seedSelection: undefined,
        agentSlug: null,
      });
    });

    it(`rebuilds a new Copilot chat in place on the first teammate when asked to keep a teammate picked (${HOME_ISSUE})`, () => {
      const manager = teammatesManager(null);
      const { store } = fakeAgentStore([COCO, MAYA]);

      renderTeammates(manager, store, true, { keepTeammatePicked: true });

      expect(manager.replaceSessionInPlace).toHaveBeenCalledWith("landing-1", undefined, {
        seedSelection: undefined,
        agentSlug: "coco",
      });
    });

    it(`reports the teammates whose setup is missing and the license gate (${SETUP_ISSUE})`, () => {
      mockSetupProblems = new Map([["coco", { kind: "coding_agent", backendId: "claude" }]]);
      const { store } = fakeAgentStore([COCO]);

      const { result } = renderTeammates(teammatesManager(null), store);

      expect(result.current.needsSetup).toBe(mockSetupProblems);
      expect(result.current.gate).toBe("full");
    });

    it("offers an emphasized New button that opens the new-teammate dialog with the manager's models when there are no teammates yet", () => {
      const { store } = fakeAgentStore([]);
      const { result } = renderTeammates(teammatesManager(null), store);

      expect(result.current.newAgent).toMatchObject({ emphasized: true });
      act(() => result.current.newAgent?.onClick());

      expect(CreateAgentModal).toHaveBeenCalledWith(APP, expect.anything());
      expect(createDialogOptions()).toMatchObject({ store, models: MOCK_MODELS });
      expect(result.current.getModels()).toBe(MOCK_MODELS);
    });

    it("hands a request from the new-teammate dialog to Copilot's chat input", async () => {
      const { store } = fakeAgentStore([COCO]);
      const { result } = renderTeammates(teammatesManager(null), store);
      act(() => result.current.openCreateDialog());

      await act(async () => {
        createDialogOptions().onAskCopilot("Make me a research teammate");
      });

      expect(mockChatInput.focusInput).toHaveBeenCalled();
      expect(mockChatInput.insertTextWithPills).toHaveBeenCalledWith("Make me a research teammate");
    });

    it(`hands a request from the new-teammate dialog to the picked teammate's chat input, starting no Copilot chat, when a teammate must stay picked (${HOME_ISSUE})`, async () => {
      const manager = teammatesManager("coco");
      const { store } = fakeAgentStore([COCO]);
      const { result } = renderTeammates(manager, store, true, { keepTeammatePicked: true });
      act(() => result.current.openCreateDialog());

      await act(async () => createDialogOptions().onAskCopilot("Make me a research teammate"));

      expect(manager.replaceSessionInPlace).not.toHaveBeenCalled();
      expect(mockChatInput.focusInput).toHaveBeenCalled();
      expect(mockChatInput.insertTextWithPills).toHaveBeenCalledWith("Make me a research teammate");
    });

    it(`picks the default teammate before handing it a request from the new-teammate dialog, starting no Copilot chat, when a teammate must stay picked (${DEFAULT_ISSUE})`, async () => {
      saveDefault("coco");
      const manager = teammatesManager("maya");
      const { store } = fakeAgentStore([COCO, MAYA]);
      const { result } = renderTeammates(manager, store, true, { keepTeammatePicked: true });
      act(() => result.current.openCreateDialog());

      await act(async () => createDialogOptions().onAskCopilot("Make me a research teammate"));

      expect(manager.replaceSessionInPlace.mock.calls).toEqual([
        ["landing-1", undefined, { seedSelection: undefined, agentSlug: "coco" }],
      ]);
      expect(mockChatInput.insertTextWithPills).toHaveBeenCalledWith("Make me a research teammate");
      expect(manager.replaceSessionInPlace.mock.invocationCallOrder[0]).toBeLessThan(
        mockChatInput.insertTextWithPills.mock.invocationCallOrder[0]
      );
    });

    it(`locks the New button when the license does not include teammates (${LOCKED_ISSUE})`, async () => {
      await setCustomAgentsAccess("plus-without-custom-agents");
      const { store } = fakeAgentStore([COCO]);

      const { result } = renderTeammates(teammatesManager(null), store);

      expect(result.current.gate).toBe("locked");
      expect(result.current.newAgent).toMatchObject({ emphasized: false, locked: true });
    });

    it("opens no new-teammate dialog when there is no teammate store", () => {
      const { result } = renderTeammates(teammatesManager(null), undefined);

      act(() => result.current.openCreateDialog());

      expect(CreateAgentModal).not.toHaveBeenCalled();
    });
  });

  describe("defaultTeammate()", () => {
    it(`names the saved default teammate (${DEFAULT_ISSUE})`, () => {
      expect(defaultTeammate({ defaultTeammate: "maya", lastTeammate: "coco" }, DEFAULT_ROW)).toBe(
        "maya"
      );
    });

    it(`names the last chat's teammate when no default is saved, as in a vault from before defaults (${DEFAULT_ISSUE})`, () => {
      expect(defaultTeammate({ lastTeammate: "coco" }, DEFAULT_ROW)).toBe("coco");
    });

    it.each([
      ["no default and no last chat's teammate are recorded", {}],
      [
        "the saved default and the last chat's teammate are both gone",
        { defaultTeammate: "gone", lastTeammate: "left" },
      ],
    ])(
      `names the first teammate in the row's order, pinned first, when %s (${DEFAULT_ISSUE})`,
      (_, recorded) => {
        expect(defaultTeammate(recorded, DEFAULT_ROW)).toBe("leo");
      }
    );

    it(`names the last chat's teammate when the saved default is gone (${DEFAULT_ISSUE})`, () => {
      expect(defaultTeammate({ defaultTeammate: "gone", lastTeammate: "maya" }, DEFAULT_ROW)).toBe(
        "maya"
      );
    });

    it(`names no teammate when there are none (${DEFAULT_ISSUE})`, () => {
      expect(defaultTeammate({ defaultTeammate: "maya", lastTeammate: "coco" }, [])).toBeNull();
    });
  });

  describe("saveDefaultTeammate()", () => {
    it(`saves the default teammate in Copilot's settings, and removes it when there is none (${DEFAULT_ISSUE})`, () => {
      saveDefaultTeammate("maya");
      expect(getSettings().agentMode.defaultTeammate).toBe("maya");

      saveDefaultTeammate(null);
      expect(getSettings().agentMode.defaultTeammate).toBeUndefined();
    });

    it(`leaves the settings untouched when the default does not change (${DEFAULT_ISSUE})`, () => {
      setSettings((cur) => ({ agentMode: { ...cur.agentMode, defaultTeammate: "maya" } }));
      const before = getSettings();

      saveDefaultTeammate("maya");

      expect(getSettings()).toBe(before);
    });
  });
  describe("agentComposerHint()", () => {
    it("asks the user to ask the agent by name", () => {
      expect(agentComposerHint(COCO)).toBe("Ask Coco anything • @ to add context • / for commands");
    });

    it("leaves the composer's own hint for Copilot", () => {
      expect(agentComposerHint(null)).toBeUndefined();
    });

    it("names the project the next chat starts in, with or without a teammate (https://github.com/Brevilabs/obsidian-copilot-private/issues/1137)", () => {
      expect(agentComposerHint(COCO, "Fall launch")).toBe(
        "Ask Coco anything in Fall launch • @ to add context • / for commands"
      );
      expect(agentComposerHint(null, "Fall launch")).toBe(
        "Ask anything in Fall launch • @ to add context • / for commands"
      );
    });
  });
});
