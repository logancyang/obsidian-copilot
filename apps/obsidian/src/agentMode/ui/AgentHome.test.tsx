import { AgentHome } from "@/agentMode/ui/AgentHome";
import type { AgentChatBackend } from "@/agentMode/session/AgentChatBackend";
import { AgentInputDraftStore } from "@/agentMode/session/AgentInputDraftStore";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import { GLOBAL_SCOPE } from "@/agentMode/session/scope";
import { AppContext } from "@/context";
import type CopilotPlugin from "@/main";
import { act, render } from "@testing-library/react";
import type { App } from "obsidian";
import React from "react";

jest.mock("@/agentMode/ui/hooks/useAgentChatRuntimeState", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix
  useAgentChatRuntimeState: () => ({
    messages: [],
    isStarting: false,
    isTurnInFlight: false,
    isReplyRunning: false,
    hasPendingPlanPermission: false,
    currentPlan: null,
    pendingToolPermissions: [],
    pendingAskUserQuestions: [],
    chatStates: [],
    queuedPrompts: [],
    tasks: [],
  }),
}));

class FakeManager {
  private readonly listeners = new Set<() => void>();
  historyRevision = 0;
  getChatHistoryItems = jest.fn(async () => []);
  getHistoryRevision = () => this.historyRevision;
  getActiveProjectId = () => GLOBAL_SCOPE;
  getActiveSession = () => null;
  getSession = () => undefined;
  getSessions = () => [];
  getSessionsForScope = () => [];
  getIsStarting = () => false;
  saveActiveSession = jest.fn(async () => null);
  drafts: AgentInputDraftStore;
  subscribeModelCache = () => () => {};
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  constructor(app: App) {
    this.drafts = new AgentInputDraftStore(app, () => true);
  }
  markHistoryChanged(): void {
    this.historyRevision++;
    for (const listener of this.listeners) listener();
  }
}

function stub<T extends object>(known: T): T {
  return new Proxy(known, {
    get: (target, key) => (key in target ? Reflect.get(target, key) : () => undefined),
  });
}

const noopEvents = { on: () => ({}), offref: () => {} };

function renderHome() {
  const app = {
    vault: stub({ ...noopEvents, getMarkdownFiles: () => [] }),
    metadataCache: stub(noopEvents),
    workspace: stub({ ...noopEvents, getLeavesOfType: () => [] }),
  } as unknown as App;
  const fake = new FakeManager(app);
  const manager = stub(fake);
  const plugin = { app, manifest: { version: "1.0.0" } } as unknown as CopilotPlugin;
  const backend = stub({
    subscribe: () => () => {},
    takeWithdrawnPrompts: () => [],
  }) as unknown as AgentChatBackend;
  render(
    <AppContext.Provider value={app}>
      <AgentHome
        backend={backend}
        sessionId="s1"
        chatInputId="s1"
        manager={manager as unknown as AgentSessionManager}
        plugin={plugin}
        customAgents={undefined}
        hiddenAgentChats={undefined}
        onSaveChat={() => {}}
        updateUserMessageHistory={() => {}}
        navigator={{ open: false, toggle: () => {}, replacesRecentChats: false }}
      />
    </AppContext.Provider>
  );
  return fake;
}

describe("AgentHome", () => {
  beforeAll(() => {
    window.ResizeObserver = jest.fn(() => ({
      observe: jest.fn(),
      unobserve: jest.fn(),
      disconnect: jest.fn(),
    }));
  });

  describe("AgentHome()", () => {
    it("reloads Recent chats when the chat history changes, as a tab rename of a chat with no note does (https://github.com/Brevilabs/obsidian-copilot-private/issues/1119)", async () => {
      const manager = renderHome();
      const loadsOnOpen = manager.getChatHistoryItems.mock.calls.length;

      await act(async () => manager.markHistoryChanged());

      expect(manager.getChatHistoryItems).toHaveBeenCalledTimes(loadsOnOpen + 1);
    });
  });
});
