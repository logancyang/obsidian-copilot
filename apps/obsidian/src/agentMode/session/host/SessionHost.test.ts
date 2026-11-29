import { mockTFile } from "@/__tests__/mockObsidian";
import {
  AgentSession,
  type AgentSessionListener,
  type AgentTask,
} from "@/agentMode/session/AgentSession";
import {
  defineChatExtension,
  INVALID_CARD_ARGS,
  type ChatExtension,
  type ChatStateKey,
} from "@/agentMode/session/chatExtension";
import { chatTabs, type HostViews } from "@/agentMode/session/host/chatTabs";
import { SessionHost } from "@/agentMode/session/host/SessionHost";
import { NO_COMMAND_HOST } from "@/agentMode/session/host/chatCommands";
import {
  FakeTabChat,
  FakeTabsManager,
  NO_HOST_TABS,
} from "@/agentMode/session/host/testing/fakeTabsManager";
import {
  FakeHostChat,
  FakeHostChats,
  FakeHostSlice,
} from "@/agentMode/session/host/testing/fakeHostChats";
import { writePermissionRequest } from "@/agentMode/session/testing/permissionPrompts";
import { driveRecordedChat, reopenRecordedChat } from "@/agentMode/session/testing/recordedChat";
import type {
  AgentChatMessage,
  BackendProcess,
  BackendState,
  CurrentPlan,
  LiveChatCommand,
  LiveChatMessage,
  SessionUpdateHandler,
} from "@/agentMode/session/types";
import type { MessageContext } from "@/types/message";
import type { TFile } from "obsidian";
import {
  EMPTY_PICKER_CATALOG,
  type PickerAgent,
  type PickerCatalog,
} from "@copilot/protocol/pickerCatalog";
import { SessionClient } from "@copilot/protocol/client";
import type { ClientFrame, HostFrame } from "@copilot/protocol/frames";
import { EMPTY_HOST_STATE } from "@copilot/protocol/host";
import { findNonPlainField } from "@copilot/protocol/plainData";
import type { PlanUsage } from "@copilot/protocol/planUsage";
import { EMPTY_SESSION_STATE } from "@copilot/protocol/session";
import type { SessionUsage } from "@copilot/protocol/sessionUsage";

jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));
jest.mock("@/settings/model", () => ({
  getSettings: jest.fn().mockReturnValue({ agentMode: {} }),
}));

function usage(usedTokens: number): SessionUsage {
  return { usedTokens, contextWindow: 200_000, updatedAt: usedTokens };
}

function catalogNamed(displayName: string): PickerCatalog {
  return { defaultAgent: "claude", agents: [{ id: "claude", displayName } as PickerAgent] };
}

const PLAN_USAGE: PlanUsage = {
  windows: [{ id: "seven_day", label: "Weekly", percent: 17, resetsAt: 9_000 }],
  updatedAt: 1,
};

function aiMessage(id: string): AgentChatMessage {
  return { id, message: "", sender: "AI", timestamp: null, isVisible: true, parts: [] };
}

function userMessage(id: string): AgentChatMessage {
  return { id, message: "Look at [[Plan]]", sender: "user", timestamp: null, isVisible: true };
}

function contextWith(note: TFile): MessageContext {
  return { notes: [note], urls: [], folders: ["Projects"] };
}

interface Wired {
  client: SessionClient<LiveChatMessage>;
  received: HostFrame<LiveChatMessage>[];
}

function wire(
  host: SessionHost,
  deliver: (frame: HostFrame<LiveChatMessage>) => boolean = () => true
): Wired {
  const received: HostFrame<LiveChatMessage>[] = [];
  const client = new SessionClient<LiveChatMessage>(
    (frame) => connection.receive(frame),
    () => connection.close()
  );
  const connection = host.connect((frame) => {
    received.push(frame);
    if (deliver(frame)) client.receive(frame);
  });
  return { client, received };
}

function rawConnection(host: SessionHost): {
  send: (frame: ClientFrame) => void;
  close: () => void;
  view: string;
  received: HostFrame[];
} {
  const received: HostFrame[] = [];
  const { receive: send, close, view } = host.connect((frame) => received.push(frame));
  return { send, close, view, received };
}

function recordingViews(): HostViews & { opened: string[]; closed: string[] } {
  const opened: string[] = [];
  const closed: string[] = [];
  return {
    opened,
    closed,
    open: () => {
      opened.push(`view-${opened.length + 1}`);
      return opened[opened.length - 1];
    },
    close: (view) => void closed.push(view),
    read: (view) => ({ shown: `${view}-chat`, scopeId: "__global__" }),
    subscribe: () => () => {},
  };
}

const EMPTY_PICKER_AGENT: PickerAgent = {
  id: "",
  displayName: "",
  routesCopilotModels: false,
  installKind: "ready",
  preload: "ready",
  selfHostWarning: false,
  enabledModels: null,
  modelCatalog: null,
  blockedModels: null,
  effortCatalog: null,
  defaultSelection: null,
  lockedPreview: [],
};

const FAKE_CHAT_STATE = { ...EMPTY_SESSION_STATE, backendId: "claude", canSwitchAgent: true };

const WRITE_REQUEST = writePermissionRequest();

const PENDING_PLAN: CurrentPlan = {
  id: "plan-1",
  revision: 1,
  body: "# Plan",
  title: "Plan",
  permissionGated: true,
  pendingToolCallId: "plan-call",
  decision: "pending",
};

const PLAN_WAITING = { currentPlan: PENDING_PLAN, pendingPlanPermission: true };

const REJECT_PLAN: LiveChatCommand = {
  name: "resolvePlan",
  proposalId: "plan-1",
  decision: "reject",
};

const COUNTER: ChatStateKey<number> = Object.freeze({ id: "counter", initial: 0 });

const COUNTER_CARD = defineChatExtension({
  key: COUNTER,
  actions: {
    add: (count, args) => {
      const by = (args as { by?: unknown } | null)?.by;
      return typeof by === "number" ? count + by : INVALID_CARD_ARGS;
    },
  },
});

function permissionChat(chatExtensions: readonly ChatExtension<unknown>[] = []): AgentSession {
  const session = new AgentSession({
    backend: {
      registerSessionHandler: () => () => {},
      isSetSessionModelSupported: () => true,
    } as unknown as BackendProcess,
    backendSessionId: "acp-1",
    internalId: "chat-1",
    backendId: "claude",
    chatExtensions,
  });
  session.completeResume(null);
  return session;
}

function hostFor(
  session: AgentSession,
  cardKinds: readonly ChatExtension<unknown>[] = []
): SessionHost {
  return new SessionHost(
    new FakeHostChats({ "chat-1": session }),
    { ...NO_COMMAND_HOST, cardKinds },
    new FakeHostSlice(EMPTY_PICKER_CATALOG),
    NO_HOST_TABS
  );
}

describe("SessionHost", () => {
  describe("SessionHost", () => {
    describe("connect()", () => {
      it("answers a subscribe with a snapshot of the chat's usage and plan usage", () => {
        const chat = new FakeHostChat(usage(1_000), PLAN_USAGE);
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );

        client.watch("chat-1");

        expect(client.getState("chat-1")).toEqual({
          ...FAKE_CHAT_STATE,
          usage: usage(1_000),
          planUsage: PLAN_USAGE,
        });
      });

      it("sends each usage and plan usage change of a subscribed chat as numbered ops", () => {
        const chat = new FakeHostChat();
        const { client, received } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");

        chat.change({ usage: usage(1_000) });
        chat.change({ usage: usage(2_000), planUsage: PLAN_USAGE });

        expect(received.slice(1)).toEqual([
          {
            type: "ops",
            feed: "chat",
            liveChatId: "chat-1",
            from: 1,
            ops: [{ type: "slice", key: "usage", value: usage(1_000) }],
          },
          {
            type: "ops",
            feed: "chat",
            liveChatId: "chat-1",
            from: 2,
            ops: [
              { type: "slice", key: "usage", value: usage(2_000) },
              { type: "slice", key: "planUsage", value: PLAN_USAGE },
            ],
          },
        ]);
      });

      it("keeps a client's replica equal to the host state through a run of changes", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const { client } = wire(host);
        client.watch("chat-1");

        for (let used = 1; used <= 20; used++) {
          chat.change({ usage: usage(used * 1_000), planUsage: used % 5 ? PLAN_USAGE : null });
        }
        const late = wire(host);
        late.client.watch("chat-1");

        expect(client.getState("chat-1")).toEqual(late.client.getState("chat-1"));
        expect(client.getState("chat-1")).toEqual({
          ...FAKE_CHAT_STATE,
          usage: usage(20_000),
          planUsage: null,
        });
      });

      it("keeps a replica fed through JSON equal to one fed directly, reading a field set to undefined as a missing one", () => {
        const chat = new FakeHostChat(usage(1_000), PLAN_USAGE);
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const direct = wire(host).client;
        const overJson = new SessionClient((frame) => toHost(JSON.parse(JSON.stringify(frame))));
        const toHost = host.connect((frame) =>
          overJson.receive(JSON.parse(JSON.stringify(frame)))
        ).receive;
        direct.watch("chat-1");
        overJson.watch("chat-1");

        chat.change({ usage: { ...usage(2_000), contextWindow: undefined } });

        expect(direct.getState("chat-1")?.usage).toHaveProperty("contextWindow", undefined);
        expect(overJson.getState("chat-1")?.usage).not.toHaveProperty("contextWindow");
        expect(overJson.getState("chat-1")).toEqual(direct.getState("chat-1"));
      });

      it("gives a late subscriber a snapshot numbered at the host's latest op", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        wire(host).client.watch("chat-1");
        chat.change({ usage: usage(1_000) });
        chat.change({ planUsage: PLAN_USAGE });

        const late = rawConnection(host);
        late.send({ type: "subscribe", feed: "chat", liveChatId: "chat-1" });

        expect(late.received).toEqual([
          {
            type: "snapshot",
            feed: "chat",
            liveChatId: "chat-1",
            seq: 2,
            state: { ...FAKE_CHAT_STATE, usage: usage(1_000), planUsage: PLAN_USAGE },
          },
        ]);
      });

      it("sends nothing for a chat change that left both usage slices as they were", () => {
        const chat = new FakeHostChat(usage(1_000));
        const { client, received } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");

        chat.change({});

        expect(received.map((frame) => frame.type)).toEqual(["snapshot"]);
      });

      it("brings a client that missed an ops frame back in step with a fresh snapshot", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        let dropNextOps = false;
        const { client, received } = wire(host, (frame) => {
          if (frame.type !== "ops" || !dropNextOps) return true;
          dropNextOps = false;
          return false;
        });
        client.watch("chat-1");
        chat.change({ usage: usage(1_000) });

        dropNextOps = true;
        chat.change({ usage: usage(2_000) });
        chat.change({ planUsage: PLAN_USAGE });

        expect(received.at(-1)).toEqual({
          type: "snapshot",
          feed: "chat",
          liveChatId: "chat-1",
          seq: 3,
          state: { ...FAKE_CHAT_STATE, usage: usage(2_000), planUsage: PLAN_USAGE },
        });
        expect(client.getState("chat-1")).toEqual({
          ...FAKE_CHAT_STATE,
          usage: usage(2_000),
          planUsage: PLAN_USAGE,
        });
        chat.change({ usage: usage(4_000) });
        expect(client.getState("chat-1")).toEqual({
          ...FAKE_CHAT_STATE,
          usage: usage(4_000),
          planUsage: PLAN_USAGE,
        });
      });

      it("stops sending a chat's ops to a client once it unsubscribes", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const connection = rawConnection(host);
        connection.send({ type: "subscribe", feed: "chat", liveChatId: "chat-1" });

        connection.send({ type: "unsubscribe", feed: "chat", liveChatId: "chat-1" });
        chat.change({ usage: usage(1_000) });

        expect(connection.received.map((frame) => frame.type)).toEqual(["snapshot"]);
      });

      it("listens to a chat once however many clients subscribe to it", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );

        wire(host).client.watch("chat-1");
        wire(host).client.watch("chat-1");

        expect(chat.listeners.size).toBe(1);
      });

      it("keeps each chat's state and sequence apart", () => {
        const first = new FakeHostChat(usage(1_000));
        const second = new FakeHostChat(usage(50_000), PLAN_USAGE);
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": first, "chat-2": second }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");
        client.watch("chat-2");

        second.change({ usage: usage(60_000) });

        expect(client.getState("chat-1")).toEqual({
          ...FAKE_CHAT_STATE,
          usage: usage(1_000),
          planUsage: null,
        });
        expect(client.getState("chat-2")).toEqual({
          ...FAKE_CHAT_STATE,
          usage: usage(60_000),
          planUsage: PLAN_USAGE,
        });
      });

      it("gives a subscribe to a chat it cannot find an empty snapshot", () => {
        const connection = rawConnection(
          new SessionHost(
            new FakeHostChats(),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );

        connection.send({ type: "subscribe", feed: "chat", liveChatId: "missing" });

        expect(connection.received).toEqual([
          {
            type: "snapshot",
            feed: "chat",
            liveChatId: "missing",
            seq: 0,
            state: { ...EMPTY_SESSION_STATE, usage: null, planUsage: null },
          },
        ]);
      });

      it("keeps listening to a chat while another client still subscribes to it", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const leaving = rawConnection(host);
        const staying = rawConnection(host);
        leaving.send({ type: "subscribe", feed: "chat", liveChatId: "chat-1" });
        staying.send({ type: "subscribe", feed: "chat", liveChatId: "chat-1" });

        leaving.send({ type: "unsubscribe", feed: "chat", liveChatId: "chat-1" });
        chat.change({ usage: usage(1_000) });

        expect(chat.listeners.size).toBe(1);
        expect(staying.received.map((frame) => frame.type)).toEqual(["snapshot", "ops"]);
      });

      it("stops listening to a chat once its last client leaves, and starts it fresh on the next subscribe", () => {
        const chat = new FakeHostChat(usage(1_000));
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const connection = rawConnection(host);
        connection.send({ type: "subscribe", feed: "chat", liveChatId: "chat-1" });
        chat.change({ usage: usage(2_000) });

        connection.send({ type: "unsubscribe", feed: "chat", liveChatId: "chat-1" });
        expect(chat.listeners.size).toBe(0);

        connection.send({ type: "subscribe", feed: "chat", liveChatId: "chat-1" });
        expect(connection.received.at(-1)).toEqual({
          type: "snapshot",
          feed: "chat",
          liveChatId: "chat-1",
          seq: 0,
          state: { ...FAKE_CHAT_STATE, usage: usage(2_000), planUsage: null },
        });
      });

      it("turns a usage update an agent reports for a real chat into an op the replica applies", () => {
        let handler: SessionUpdateHandler | null = null;
        const backend = {
          registerSessionHandler: (_id: string, h: SessionUpdateHandler) => {
            handler = h;
            return () => {};
          },
        } as unknown as BackendProcess;
        const session = new AgentSession({
          backend,
          backendSessionId: "acp-1",
          internalId: "chat-1",
          backendId: "claude",
        });
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": session }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");

        handler!({
          sessionId: "acp-1",
          update: { sessionUpdate: "usage_update", usage: usage(42_000) },
        });
        handler!({
          sessionId: "acp-1",
          update: { sessionUpdate: "plan_usage_update", planUsage: PLAN_USAGE },
        });

        expect(client.getState("chat-1")).toMatchObject({
          usage: usage(42_000),
          planUsage: PLAN_USAGE,
        });
      });

      it("sends the transcript changes a chat committed as ops on its next notification, and nothing before it", () => {
        const chat = new FakeHostChat();
        const { client, received } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");
        const reply = chat.store.addMessage(aiMessage("reply-1"));
        const added = chat.store.getMessage(reply);

        chat.store.appendAgentText(reply, "Hel");
        chat.store.appendAgentText(reply, "lo");
        expect(received).toHaveLength(1);

        chat.notify();

        expect(received.slice(1).map((frame) => frame.type === "ops" && frame.ops)).toEqual([
          [
            { type: "transcript", op: { type: "add", message: added } },
            {
              type: "transcript",
              op: expect.objectContaining({ type: "appendText", text: "Hel" }),
            },
            { type: "transcript", op: expect.objectContaining({ type: "appendText", text: "lo" }) },
          ],
        ]);
        expect(client.getState("chat-1")?.transcript).toEqual(chat.store.getMessages());
      });

      it("keeps a client's transcript equal to the chat's through a recorded chat and its reopen", () => {
        const chat = new FakeHostChat();
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");

        driveRecordedChat(chat.store);
        chat.notify();
        const saved = chat.store.getMessages();
        reopenRecordedChat(chat.store, saved);
        chat.notify();

        expect(client.getState("chat-1")?.transcript).toEqual(chat.store.getMessages());
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/611 turns each note a message or queued prompt carries into a plain path and basename before it leaves the host, leaving the chat's own message holding the file", () => {
        const note = mockTFile({ path: "Projects/Plan.md", basename: "Plan", extension: "md" });
        const chat = new FakeHostChat();
        const { client, received } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");

        const id = chat.store.addMessage({
          ...userMessage("prompt-1"),
          context: contextWith(note),
        });
        chat.store.loadMessages([...chat.store.getMessages()]);
        chat.store.adoptNoteRows([{ ...userMessage("prompt-1"), context: contextWith(note) }]);
        chat.change({
          queuedPrompts: [{ id: "queued-1", text: "next", context: contextWith(note) }],
        });

        const plainNote = { path: "Projects/Plan.md", basename: "Plan" };
        expect(chat.store.getMessage(id)?.context?.notes[0]).toBe(note);
        expect(client.getState("chat-1")?.transcript[0].context?.notes).toEqual([plainNote]);
        expect(client.getState("chat-1")?.queuedPrompts[0].context?.notes).toEqual([plainNote]);
        for (const frame of received) expect(findNonPlainField(frame)).toBeNull();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/611 turns the notes of messages a chat already holds into plain paths and basenames in a newcomer's snapshot", () => {
        const note = mockTFile({ path: "Projects/Plan.md", basename: "Plan", extension: "md" });
        const chat = new FakeHostChat();
        chat.store.addMessage({ ...userMessage("prompt-1"), context: contextWith(note) });
        const { client, received } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );

        client.watch("chat-1");

        expect(client.getState("chat-1")?.transcript[0].context?.notes).toEqual([
          { path: "Projects/Plan.md", basename: "Plan" },
        ]);
        expect(findNonPlainField(received[0])).toBeNull();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/611 sends a pending question without its abort signal", () => {
        const question = {
          sessionId: "acp-1",
          requestId: "ask-1",
          questions: [{ question: "Which file?", options: [{ label: "Plan.md" }] }],
          signal: new AbortController().signal,
        };
        const chat = new FakeHostChat();
        const { client, received } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");

        chat.change({ questions: [question], status: "awaiting_permission" });

        expect(client.getState("chat-1")?.pendingQuestions).toEqual([
          { sessionId: "acp-1", requestId: "ask-1", questions: question.questions },
        ]);
        expect(client.getState("chat-1")?.isTurnInFlight).toBe(true);
        for (const frame of received) expect(findNonPlainField(frame)).toBeNull();
      });

      it.each([
        ["status", (l: AgentSessionListener) => l.onStatusChanged("idle")],
        ["plan", (l: AgentSessionListener) => l.onCurrentPlanChanged?.()],
        ["task", (l: AgentSessionListener) => l.onTasksChanged?.()],
        ["queued prompt", (l: AgentSessionListener) => l.onQueuedPromptsChanged?.()],
      ])(
        "sends what changed when the chat reports it through its %s notification",
        (_kind, notify) => {
          const task: AgentTask = {
            toolCallId: "call-1",
            kind: "command",
            description: "ls",
            status: "running",
          };
          const chat = new FakeHostChat();
          const { client } = wire(
            new SessionHost(
              new FakeHostChats({ "chat-1": chat }),
              NO_COMMAND_HOST,
              new FakeHostSlice(EMPTY_PICKER_CATALOG),
              NO_HOST_TABS
            )
          );
          client.watch("chat-1");
          const reply = chat.store.addMessage(aiMessage("reply-1"));

          Object.assign(chat, { getTasks: () => [task] });
          for (const listener of chat.listeners) notify(listener);

          expect(client.getState("chat-1")?.tasks).toEqual([task]);
          expect(client.getState("chat-1")?.transcript.map((m) => m.id)).toEqual([reply]);
        }
      );

      it("sends whether a chat takes messages mid-turn and whether it can switch model, effort and mode, and sends a change to them when the chat's model changes", () => {
        const chat = new FakeHostChat(null, null, {
          acceptsMidTurnPrompts: true,
          canSwitchModel: true,
          canSwitchEffort: null,
          canSwitchMode: false,
        });
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");
        const before = client.getState("chat-1");

        chat.changeModel({ canSwitchModel: false, canSwitchEffort: true });

        expect(before).toMatchObject({
          acceptsMidTurnMessages: true,
          canSwitchModel: true,
          canSwitchEffort: null,
          canSwitchMode: false,
        });
        expect(client.getState("chat-1")).toMatchObject({
          canSwitchModel: false,
          canSwitchEffort: true,
          canSwitchMode: false,
        });
      });

      it("sends a chat's agent, its current model with that model's display fields only and not the agent's model list, its modes without the steps that reach them and whether it can switch agent, and sends a change when the model changes or the chat ties to its agent", () => {
        const state: BackendState = {
          model: {
            current: { baseModelId: "haiku", effort: "low" },
            availableModels: [
              {
                baseModelId: "haiku",
                name: "Haiku",
                description: "Fast",
                provider: "anthropic",
                effortOptions: [{ value: "low", label: "Low" }],
              },
              { baseModelId: "sonnet", name: "Sonnet", provider: "anthropic", effortOptions: [] },
            ],
            apply: { kind: "setConfigOption", configId: "model", effortConfigId: "effort" },
          },
          mode: {
            current: "default",
            options: [{ value: "default", label: "Safe" }],
            apply: { default: { kind: "setMode", nativeId: "acceptEdits" } },
          },
        };
        const chat = new FakeHostChat(null, null, { backendId: "claude", backendState: state });
        const chats = new FakeHostChats({ "chat-1": chat });
        const host = new SessionHost(
          chats,
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const { client, received } = wire(host);
        client.watch("chat-1");
        const before = client.getState("chat-1");
        chat.notify();
        const framesAfterQuietNotify = received.length;

        chats.tiedToAgent.add("chat-1");
        chat.changeModel({
          backendState: {
            ...state,
            model: { ...state.model!, current: { baseModelId: "haiku", effort: "high" } },
          },
        });

        expect(before).toMatchObject({
          backendId: "claude",
          canSwitchAgent: true,
          model: {
            current: { baseModelId: "haiku", effort: "low" },
            currentEntry: {
              baseModelId: "haiku",
              name: "Haiku",
              description: "Fast",
              effortOptions: [{ value: "low", label: "Low" }],
            },
          },
          mode: { current: "default", options: [{ value: "default", label: "Safe" }] },
        });
        expect(JSON.stringify(before)).not.toMatch(/anthropic|acceptEdits|configId|apply|sonnet/i);
        expect(framesAfterQuietNotify).toBe(1);
        expect(client.getState("chat-1")).toMatchObject({
          canSwitchAgent: false,
          model: { current: { baseModelId: "haiku", effort: "high" } },
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/612 hands the messages a chat withdrew back with each note as a plain path and basename, leaving the chat's own copy holding the file", async () => {
        const note = mockTFile({ path: "Projects/Plan.md", basename: "Plan", extension: "md" });
        const withdrawn = { id: "p-1", text: "Also this", context: { notes: [note], urls: [] } };
        const chat = new FakeHostChat();
        chat.takeWithdrawnPrompts.mockReturnValue([withdrawn]);
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );

        const result = await client.command("chat-1", { name: "takeWithdrawnPrompts" });

        expect(result).toEqual({
          ok: true,
          withdrawnPrompts: [
            {
              id: "p-1",
              text: "Also this",
              context: { notes: [{ path: "Projects/Plan.md", basename: "Plan" }], urls: [] },
            },
          ],
        });
        expect(withdrawn.context.notes[0]).toBe(note);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/612 sends a message to a real chat with its notes found in the vault, shows it with plain notes and the turn in flight before the command settles, and settles once the turn ends", async () => {
        let handler: SessionUpdateHandler | null = null;
        let prompted: (promptId: string) => void = () => {};
        const promptStarted = new Promise<string>((resolve) => (prompted = resolve));
        const emit = (update: unknown) => handler!({ sessionId: "acp-1", update: update as never });
        const backend = {
          isRunning: () => true,
          onExit: () => () => {},
          registerSessionHandler: (_id: string, h: SessionUpdateHandler) => {
            handler = h;
            return () => {};
          },
          isSetSessionModelSupported: () => true,
          prompt: async ({ promptId }: { promptId: string }) => {
            emit({ sessionUpdate: "message_delivered", promptId });
            emit({ sessionUpdate: "turn_started", turnId: promptId });
            prompted(promptId);
          },
        } as unknown as BackendProcess;
        const session = new AgentSession({
          backend,
          backendSessionId: "acp-1",
          internalId: "chat-1",
          backendId: "claude",
        });
        session.completeResume(null);
        const note = mockTFile({ path: "Projects/Plan.md", basename: "Plan", extension: "md" });
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": session }),
            { ...NO_COMMAND_HOST, findNote: (path) => (path === note.path ? note : null) },
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");
        const settled = jest.fn();

        const sent = client
          .command("chat-1", {
            name: "send",
            text: "Read this",
            context: { notes: [{ path: "Projects/Plan.md", basename: "Plan" }], urls: [] },
          })
          .then(settled);
        const shown = client.getState("chat-1");
        const turnId = await promptStarted;
        expect(settled).not.toHaveBeenCalled();
        emit({ sessionUpdate: "turn_ended", turnId, stopReason: "end_turn" });
        await sent;

        expect(shown?.isTurnInFlight).toBe(true);
        expect(shown?.transcript[0]).toMatchObject({
          message: "Read this",
          context: { notes: [{ path: "Projects/Plan.md", basename: "Plan" }] },
        });
        expect(session.store.getMessages()[0].context?.notes[0]).toBe(note);
        expect(settled).toHaveBeenCalledWith({ ok: true });
        expect(client.getState("chat-1")?.isTurnInFlight).toBe(false);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/612 tells the agent about a note deleted since it was attached under the path it was attached with, beside a note the vault still has", async () => {
        const prompts: string[] = [];
        let handler: SessionUpdateHandler | null = null;
        const emit = (update: unknown) => handler!({ sessionId: "acp-1", update: update as never });
        const backend = {
          isRunning: () => true,
          onExit: () => () => {},
          registerSessionHandler: (_id: string, h: SessionUpdateHandler) => {
            handler = h;
            return () => {};
          },
          prompt: async (input: { promptId: string; prompt: { text?: string }[] }) => {
            prompts.push(input.prompt[0].text ?? "");
            emit({ sessionUpdate: "message_delivered", promptId: input.promptId });
            emit({ sessionUpdate: "turn_started", turnId: input.promptId });
            emit({ sessionUpdate: "turn_ended", turnId: input.promptId, stopReason: "end_turn" });
          },
        } as unknown as BackendProcess;
        const session = new AgentSession({
          backend,
          backendSessionId: "acp-1",
          internalId: "chat-1",
          backendId: "claude",
        });
        session.completeResume(null);
        const note = mockTFile({ path: "Projects/Plan.md", basename: "Plan", extension: "md" });
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": session }),
            { ...NO_COMMAND_HOST, findNote: (path) => (path === note.path ? note : null) },
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );

        await client.command("chat-1", {
          name: "send",
          text: "Compare these",
          context: {
            notes: [
              { path: "Projects/Plan.md", basename: "Plan" },
              { path: "Projects/Doomed.md", basename: "Doomed" },
            ],
            urls: [],
          },
        });

        expect(prompts).toHaveLength(1);
        expect(prompts[0]).toContain("Projects/Plan.md");
        expect(prompts[0]).toContain("Projects/Doomed.md");
      });

      it("sends a chat's card states as a plain record", () => {
        const chat = new FakeHostChat();
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");

        chat.change({ chatStates: new Map([["feedback-offer", { status: "open" }]]) });

        expect(client.getState("chat-1")?.chatStates).toEqual({
          "feedback-offer": { status: "open" },
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/611 sends nothing when a chat hands out a fresh list of the same pending permissions, questions and queued prompts with notes, or a fresh record of the same card states", () => {
        const permission = {
          sessionId: "acp-1",
          toolCall: { toolCallId: "call-1", title: "Run ls" },
          options: [{ optionId: "allow", name: "Allow", kind: "allow_once" as const }],
        };
        const question = {
          sessionId: "acp-1",
          requestId: "ask-1",
          questions: [{ question: "Which file?", options: [{ label: "Plan.md" }] }],
          signal: new AbortController().signal,
        };
        const note = mockTFile({ path: "Projects/Plan.md", basename: "Plan", extension: "md" });
        const chat = new FakeHostChat(null, null, {
          toolPermissions: [permission],
          questions: [question],
          queuedPrompts: [{ id: "queued-1", text: "next", context: contextWith(note) }],
        });
        const { client, received } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");

        chat.change({ chatStates: new Map() });
        chat.notify();

        expect(received.map((frame) => frame.type)).toEqual(["snapshot"]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/611 gives a client that subscribes before a chat's next notification its waiting changes once, in the snapshot", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const first = wire(host);
        first.client.watch("chat-1");
        const reply = chat.store.addMessage(aiMessage("reply-1"));
        chat.store.appendAgentText(reply, "Hello");

        const late = wire(host);
        late.client.watch("chat-1");
        chat.notify();

        expect(late.client.getState("chat-1")?.transcript).toEqual(chat.store.getMessages());
        expect(first.client.getState("chat-1")?.transcript).toEqual(chat.store.getMessages());
      });

      it("gives a chat shown again everything it streamed while no client watched it", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const { client } = wire(host);
        const release = client.watch("chat-1");
        const reply = chat.store.addMessage(aiMessage("reply-1"));
        chat.store.appendAgentText(reply, "Counting: 1");
        chat.notify();
        release();

        chat.store.appendAgentText(reply, ", 2, 3");
        chat.store.markTurnComplete(reply, "end_turn", 900);
        chat.notify();
        expect(chat.listeners.size).toBe(0);

        client.watch("chat-1");

        expect(client.getState("chat-1")?.transcript).toEqual(chat.store.getMessages());
        expect(client.getState("chat-1")?.transcript[0].message).toBe("Counting: 1, 2, 3");
      });

      it("sends only plain data, unchanged by a JSON round trip, for a real chat's streamed reply, tool call, plan and question", () => {
        let handler: SessionUpdateHandler | null = null;
        const backend = {
          registerSessionHandler: (_id: string, h: SessionUpdateHandler) => {
            handler = h;
            return () => {};
          },
        } as unknown as BackendProcess;
        const session = new AgentSession({
          backend,
          backendSessionId: "acp-1",
          internalId: "chat-1",
          backendId: "claude",
        });
        const { client, received } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": session }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");
        driveRecordedChat(session.store);
        session.store.addMessage(aiMessage("reply-live"));
        for (const update of [
          { sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "Thinking" } },
          { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Done." } },
          {
            sessionUpdate: "tool_call",
            toolCallId: "call-9",
            title: "Read a.md",
            kind: "read",
            status: "pending",
            rawInput: { path: "a.md" },
          },
          {
            sessionUpdate: "plan",
            entries: [{ content: "Read", priority: "high", status: "pending" }],
          },
          { sessionUpdate: "usage_update", usage: usage(42_000) },
        ]) {
          handler!({ sessionId: "acp-1", update: update as never });
        }
        void session.handleAskUserQuestion({
          sessionId: "acp-1",
          requestId: "ask-1",
          questions: [{ question: "Which?", options: [{ label: "a" }] }],
          signal: new AbortController().signal,
        });

        expect(received.length).toBeGreaterThan(1);
        for (const frame of received) {
          expect(findNonPlainField(frame)).toBeNull();
          expect(JSON.parse(JSON.stringify(frame))).toEqual(frame);
        }
        expect(client.getState("chat-1")?.transcript).toEqual(session.store.getMessages());
      });

      it("sends a permission request after the tool call it asks about, in the same frame, so its card never shows without the call", () => {
        let handler: SessionUpdateHandler | null = null;
        const backend = {
          registerSessionHandler: (_id: string, h: SessionUpdateHandler) => {
            handler = h;
            return () => {};
          },
        } as unknown as BackendProcess;
        const session = new AgentSession({
          backend,
          backendSessionId: "acp-1",
          internalId: "chat-1",
          backendId: "claude",
        });
        const reply = session.store.addMessage(aiMessage("reply-1"));
        const { client, received } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": session }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");
        const toolCall = { toolCallId: "call-1", title: "Run ls", kind: "execute" as const };

        handler!({
          sessionId: "acp-1",
          update: { sessionUpdate: "tool_call", ...toolCall, status: "pending" },
          messageId: reply,
        } as never);
        void session.handleToolPermission({
          sessionId: "acp-1",
          toolCall,
          options: [{ optionId: "deny", name: "Deny", kind: "reject_once" }],
        });

        const ops = received.flatMap((frame) =>
          frame.type === "ops" && frame.feed === "chat" ? frame.ops : []
        );
        const callAt = ops.findIndex(
          (op) => op.type === "transcript" && op.op.type === "upsertPart"
        );
        const cardAt = ops.findIndex(
          (op) => op.type === "slice" && op.key === "pendingToolPermissions"
        );
        expect(received.filter((frame) => frame.type === "ops")).toHaveLength(1);
        expect(callAt).toBeGreaterThanOrEqual(0);
        expect(cardAt).toBeGreaterThan(callAt);
      });

      it("keeps delivering a frame to the other clients when one unsubscribes as it receives it", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const leaving = rawConnection(host);
        const { receive: send } = host.connect((frame) => {
          if (frame.type === "ops")
            send({ type: "unsubscribe", feed: "chat", liveChatId: "chat-1" });
        });
        send({ type: "subscribe", feed: "chat", liveChatId: "chat-1" });
        leaving.send({ type: "subscribe", feed: "chat", liveChatId: "chat-1" });

        chat.change({ usage: usage(5_000) });
        chat.change({ usage: usage(6_000) });

        expect(leaving.received.map((frame) => frame.type)).toEqual(["snapshot", "ops", "ops"]);
        expect(chat.listeners.size).toBe(1);
      });

      it("answers a host subscribe with a snapshot of the picker catalog, and sends each new catalog as a numbered op", () => {
        const catalog = new FakeHostSlice(catalogNamed("first"));
        const connection = rawConnection(
          new SessionHost(new FakeHostChats(), NO_COMMAND_HOST, catalog, NO_HOST_TABS)
        );

        connection.send({ type: "subscribe", feed: "host" });
        catalog.change(catalogNamed("second"));

        expect(connection.received).toEqual([
          {
            type: "snapshot",
            feed: "host",
            seq: 0,
            state: { ...EMPTY_HOST_STATE, pickerCatalog: catalogNamed("first") },
          },
          {
            type: "ops",
            feed: "host",
            from: 1,
            ops: [{ type: "slice", key: "pickerCatalog", value: catalogNamed("second") }],
          },
        ]);
      });

      it("sends nothing when the catalog source signals but hands back the catalog it already had", () => {
        const catalog = new FakeHostSlice(catalogNamed("first"));
        const connection = rawConnection(
          new SessionHost(new FakeHostChats(), NO_COMMAND_HOST, catalog, NO_HOST_TABS)
        );
        connection.send({ type: "subscribe", feed: "host" });

        catalog.change(catalog.read());

        expect(connection.received.map((frame) => frame.type)).toEqual(["snapshot"]);
      });

      it("listens to the catalog source once for every host subscriber, and stops once the last one leaves", () => {
        const catalog = new FakeHostSlice(catalogNamed("first"));
        const host = new SessionHost(new FakeHostChats(), NO_COMMAND_HOST, catalog, NO_HOST_TABS);
        const leaving = rawConnection(host);
        const staying = rawConnection(host);
        leaving.send({ type: "subscribe", feed: "host" });
        staying.send({ type: "subscribe", feed: "host" });

        leaving.send({ type: "unsubscribe", feed: "host" });
        catalog.change(catalogNamed("second"));
        expect(catalog.listeners.size).toBe(1);
        expect(staying.received.map((frame) => frame.type)).toEqual(["snapshot", "ops"]);
        expect(leaving.received.map((frame) => frame.type)).toEqual(["snapshot"]);

        staying.send({ type: "unsubscribe", feed: "host" });
        expect(catalog.listeners.size).toBe(0);
      });

      it("answers a host subscribe with the tab set and whether a chat is starting, and sends a tab change as a numbered op of the tabs slice alone", () => {
        const chat = new FakeTabChat("chat-1", { label: "Plan" });
        const manager = new FakeTabsManager([chat]);
        manager.starting = true;
        const catalog = new FakeHostSlice(catalogNamed("first"));
        const tabs = chatTabs(manager, ({ agentSlug }) => ({ agentSlug, askedAgentWaitsOn: null }));
        const connection = rawConnection(
          new SessionHost(new FakeHostChats(), NO_COMMAND_HOST, catalog, tabs)
        );

        connection.send({ type: "subscribe", feed: "host" });
        chat.setNeedsAttention(true);

        const tab = {
          liveChatId: "chat-1",
          backendId: "claude",
          projectId: "__global__",
          status: "idle",
          label: "Plan",
          needsAttention: false,
          agentSlug: null,
          askedAgentWaitsOn: null,
        };
        expect(connection.received).toEqual([
          {
            type: "snapshot",
            feed: "host",
            seq: 0,
            state: { pickerCatalog: catalogNamed("first"), tabs: [tab], isCreatingChat: true },
          },
          {
            type: "ops",
            feed: "host",
            from: 1,
            ops: [{ type: "slice", key: "tabs", value: [{ ...tab, needsAttention: true }] }],
          },
        ]);
        expect(catalog.listeners.size).toBe(1);
      });

      it("answers a view subscribe with the shown chat and project, and sends each change of either as a numbered op of that view", () => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1"), new FakeTabChat("chat-2")]);
        const connection = rawConnection(
          new SessionHost(
            new FakeHostChats(),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            chatTabs(manager, ({ agentSlug }) => ({ agentSlug, askedAgentWaitsOn: null }))
          )
        );

        manager.showChat(connection.view, "chat-1");
        connection.send({ type: "subscribe", feed: "view" });
        manager.showChat(connection.view, "chat-2");
        manager.change({ chats: manager.chats });
        manager.setView(connection.view, { shown: null, scopeId: "garden" });

        expect(connection.received).toEqual([
          {
            type: "snapshot",
            feed: "view",
            seq: 0,
            state: { shown: "chat-1", scopeId: "__global__" },
          },
          {
            type: "ops",
            feed: "view",
            from: 1,
            ops: [{ type: "slice", key: "shown", value: "chat-2" }],
          },
          {
            type: "ops",
            feed: "view",
            from: 2,
            ops: [
              { type: "slice", key: "shown", value: null },
              { type: "slice", key: "scopeId", value: "garden" },
            ],
          },
        ]);
      });

      it("stops sending a connection's view once it unsubscribes, and answers a fresh subscribe with the view as it is now", () => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1")]);
        const connection = rawConnection(
          new SessionHost(
            new FakeHostChats(),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            chatTabs(manager, ({ agentSlug }) => ({ agentSlug, askedAgentWaitsOn: null }))
          )
        );
        connection.send({ type: "subscribe", feed: "view" });

        connection.send({ type: "unsubscribe", feed: "view" });
        manager.showChat(connection.view, "chat-1");
        expect(manager.listeners.size).toBe(0);
        connection.send({ type: "subscribe", feed: "view" });

        expect(connection.received).toEqual([
          { type: "snapshot", feed: "view", seq: 0, state: { shown: null, scopeId: "__global__" } },
          {
            type: "snapshot",
            feed: "view",
            seq: 0,
            state: { shown: "chat-1", scopeId: "__global__" },
          },
        ]);
      });

      it("opens a view of its own for each connection and sends each connection only its own view", () => {
        const views = recordingViews();
        const host = new SessionHost(
          new FakeHostChats(),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          { ...NO_HOST_TABS, views }
        );
        const desktop = wire(host).client;
        const phone = wire(host).client;

        desktop.watchView();
        phone.watchView();

        expect(views.opened).toEqual(["view-1", "view-2"]);
        expect(desktop.getView()?.shown).toBe("view-1-chat");
        expect(phone.getView()?.shown).toBe("view-2-chat");
      });

      it("releases every chat, host and view subscription of a client that is disposed without unsubscribing, and closes its view", () => {
        const views = recordingViews();
        const chat = new FakeHostChat();
        const catalog = new FakeHostSlice(EMPTY_PICKER_CATALOG);
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          catalog,
          { ...NO_HOST_TABS, views }
        );
        const staying = wire(host).client;
        const leaving = wire(host);
        staying.watch("chat-1");
        leaving.client.watch("chat-1");
        leaving.client.watchHost();
        leaving.client.watchView();

        leaving.client.dispose();
        chat.change({ usage: usage(3_000) });

        expect(views.closed).toEqual(["view-2"]);
        expect(catalog.listeners.size).toBe(0);
        expect(chat.listeners.size).toBe(1);
        expect(leaving.received.map((frame) => frame.feed)).toEqual(["chat", "host", "view"]);
        expect(staying.getState("chat-1")?.usage).toEqual(usage(3_000));
      });

      it("stops listening to a chat whose last subscriber's client is disposed", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const { client } = wire(host);
        client.watch("chat-1");

        client.dispose();

        expect(chat.listeners.size).toBe(0);
      });

      it("sends a closed connection nothing, not even the answer to a command it sent before it closed, and ignores what it still sends", async () => {
        let finish: () => void = () => {};
        const started = new Promise<void>((resolve) => (finish = resolve));
        const manager = new FakeTabsManager();
        manager.createSession = () => started;
        const host = new SessionHost(
          new FakeHostChats(),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          chatTabs(manager, ({ agentSlug }) => ({ agentSlug, askedAgentWaitsOn: null }))
        );
        const closing = rawConnection(host);
        const staying = wire(host).client;
        closing.send({ type: "command", feed: "host", id: 1, command: { name: "createChat" } });
        const answeredLater = staying.hostCommand({ name: "createChat" });

        closing.close();
        finish();
        await answeredLater;
        closing.send({ type: "subscribe", feed: "host" });
        closing.send({ type: "subscribe", feed: "view" });

        expect(closing.received).toEqual([]);
        expect(manager.listeners.size).toBe(0);
      });

      it("lets two clients each show their own chat and project through view commands, sends neither a frame of the other's view, and closes a client's view when it is disposed", async () => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1"), new FakeTabChat("chat-2")]);
        const host = new SessionHost(
          new FakeHostChats(),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          chatTabs(manager, ({ agentSlug }) => ({ agentSlug, askedAgentWaitsOn: null }))
        );
        const { client: desktop, received: desktopFrames } = wire(host);
        const phone = wire(host).client;
        desktop.watchView();
        phone.watchView();

        await desktop.hostCommand({ name: "showChat", liveChatId: "chat-1" });
        const desktopViewFrames = desktopFrames.filter((frame) => frame.feed === "view").length;
        await phone.hostCommand({ name: "enterScope", scopeId: "garden" });
        await phone.hostCommand({ name: "showChat", liveChatId: "chat-2" });

        expect(desktopFrames.filter((frame) => frame.feed === "view")).toHaveLength(
          desktopViewFrames
        );
        expect(desktop.getView()).toEqual({ shown: "chat-1", scopeId: "__global__" });
        expect(phone.getView()).toEqual({ shown: "chat-2", scopeId: "garden" });
        phone.dispose();
        expect(manager.closedViews).toEqual(["connection-2"]);
        expect(desktop.getView()).toEqual({ shown: "chat-1", scopeId: "__global__" });
      });

      it("answers each host command to the client that sent it, under its id, and runs it on that client's own view", async () => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1")]);
        const host = new SessionHost(
          new FakeHostChats(),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          chatTabs(manager, ({ agentSlug }) => ({ agentSlug, askedAgentWaitsOn: null }))
        );
        const desktop = wire(host).client;
        const phone = wire(host).client;

        const renamed = desktop.hostCommand({
          name: "renameChat",
          liveChatId: "chat-1",
          label: 7 as unknown as string,
        });
        const closed = phone.hostCommand({ name: "closeTab", liveChatId: "chat-1" });

        await expect(renamed).resolves.toMatchObject({ ok: false, code: "invalid" });
        await expect(closed).resolves.toEqual({ ok: true });
        expect(manager.detached).toEqual([["connection-2", "chat-1"]]);
      });

      it("runs a default model save through the host's pickers, and a tab command through its tabs", async () => {
        const manager = new FakeTabsManager([new FakeTabChat("chat-1")]);
        const persistDefaultSelection = jest.fn(async () => {});
        const catalog = {
          defaultAgent: "claude",
          agents: [
            {
              ...EMPTY_PICKER_AGENT,
              id: "codex",
              enabledModels: [
                { baseModelId: "gpt-5", name: "GPT-5", credentialState: "ok" as const },
              ],
            },
          ],
        };
        const host = new SessionHost(
          new FakeHostChats(),
          {
            ...NO_COMMAND_HOST,
            pickers: {
              catalog: { read: () => catalog },
              manager: {
                ...NO_COMMAND_HOST.pickers.manager,
                persistDefaultSelection,
              },
            },
          },
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          chatTabs(manager, ({ agentSlug }) => ({ agentSlug, askedAgentWaitsOn: null }))
        );
        const { client } = wire(host);
        const selection = { baseModelId: "gpt-5", effort: null };

        const results = await Promise.all([
          client.hostCommand({ name: "setDefaultModel", backendId: "codex", selection }),
          client.hostCommand({ name: "closeTab", liveChatId: "chat-1" }),
        ]);

        expect(results).toEqual([{ ok: true }, { ok: true }]);
        expect(persistDefaultSelection).toHaveBeenCalledWith("codex", selection);
        expect(manager.detached).toEqual([["connection-1", "chat-1"]]);
      });

      it("keeps the host feed's sequence apart from every chat's", () => {
        const chat = new FakeHostChat();
        const catalog = new FakeHostSlice(catalogNamed("first"));
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            catalog,
            NO_HOST_TABS
          )
        );
        client.watch("chat-1");
        client.watchHost();

        chat.change({ usage: usage(1_000) });
        chat.change({ usage: usage(2_000) });
        catalog.change(catalogNamed("second"));

        expect(client.getHostState()).toEqual({
          ...EMPTY_HOST_STATE,
          pickerCatalog: catalogNamed("second"),
        });
        expect(client.getState("chat-1")?.usage).toEqual(usage(2_000));
      });

      it("answers a command with one result under its id, after the ops that carry its effect, so a card is gone before its command settles", async () => {
        const session = permissionChat();
        let pendingWhenAnswered: unknown;
        const { client } = wire(hostFor(session), (frame) => {
          if (frame.type === "result") {
            pendingWhenAnswered = client.getState("chat-1")?.pendingToolPermissions;
          }
          return true;
        });
        client.watch("chat-1");
        void session.handleToolPermission(WRITE_REQUEST);

        const result = await client.command("chat-1", {
          name: "resolvePermission",
          toolCallId: "tc-write",
          optionId: "allow_once",
        });

        expect(result).toEqual({ ok: true });
        expect(pendingWhenAnswered).toEqual([]);
      });

      it("lets the first of two clients to answer a permission win; the second gets not_pending and changes nothing", async () => {
        const session = permissionChat();
        const host = hostFor(session);
        const phone = wire(host);
        const desktop = wire(host);
        desktop.client.watch("chat-1");
        const decision = session.handleToolPermission(WRITE_REQUEST);

        const [first, second] = await Promise.all([
          phone.client.command("chat-1", {
            name: "resolvePermission",
            toolCallId: "tc-write",
            optionId: "reject_once",
          }),
          desktop.client.command("chat-1", {
            name: "resolvePermission",
            toolCallId: "tc-write",
            optionId: "allow_once",
          }),
        ]);

        expect(first).toEqual({ ok: true });
        expect(second).toMatchObject({ ok: false, code: "not_pending" });
        await expect(decision).resolves.toEqual({
          outcome: { outcome: "selected", optionId: "reject_once" },
        });
      });

      it("lets the first answer to a question win and refuses the second as not_pending", async () => {
        const session = permissionChat();
        const host = hostFor(session);
        const answered = session.handleAskUserQuestion({
          sessionId: "acp-1",
          requestId: "ask-1",
          questions: [{ question: "Which?", options: [{ label: "a" }, { label: "b" }] }],
          signal: new AbortController().signal,
        });

        const first = await wire(host).client.command("chat-1", {
          name: "answerQuestion",
          requestId: "ask-1",
          answers: { "Which?": "a" },
        });
        const second = await wire(host).client.command("chat-1", {
          name: "answerQuestion",
          requestId: "ask-1",
          answers: { "Which?": "b" },
        });

        expect([first.ok, second]).toEqual([
          true,
          expect.objectContaining({ ok: false, code: "not_pending" }),
        ]);
        await expect(answered).resolves.toEqual({ "Which?": "a" });
      });

      it("refuses a command for a chat that closed as unknown_chat, and answers commands for chats still open", async () => {
        const open = new FakeHostChat(null, null, PLAN_WAITING);
        const { client } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-open": open }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );

        const closed = await client.command("chat-closed", REJECT_PLAN);
        const stillOpen = await client.command("chat-open", REJECT_PLAN);

        expect(closed).toMatchObject({ ok: false, code: "unknown_chat" });
        expect(stillOpen).toEqual({ ok: true });
      });

      it("matches each result to its command when a later command finishes first", async () => {
        const chat = new FakeHostChat(null, null, PLAN_WAITING);
        let finishDecision = () => {};
        chat.resolvePlanProposal.mockImplementation(
          () => new Promise<void>((resolve) => (finishDecision = resolve))
        );
        const { client, received } = wire(
          new SessionHost(
            new FakeHostChats({ "chat-1": chat }),
            NO_COMMAND_HOST,
            new FakeHostSlice(EMPTY_PICKER_CATALOG),
            NO_HOST_TABS
          )
        );

        const decided = client.command("chat-1", REJECT_PLAN);
        const missing = await client.command("chat-1", {
          name: "resolvePermission",
          toolCallId: "tc-write",
          optionId: "allow_once",
        });
        finishDecision();

        await expect(decided).resolves.toEqual({ ok: true });
        expect(missing).toMatchObject({ ok: false, code: "not_pending" });
        expect(received.map((frame) => frame.type === "result" && frame.id)).toEqual([2, 1]);
      });

      it("settles a command still in flight as disconnected when its client is disposed, and the host sends that client no later result", async () => {
        const chat = new FakeHostChat(null, null, PLAN_WAITING);
        let finishDecision = () => {};
        const decision = new Promise<void>((resolve) => (finishDecision = resolve));
        chat.resolvePlanProposal.mockImplementation(() => decision);
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const leaving = wire(host);
        const staying = wire(host).client;

        const decided = leaving.client.command("chat-1", REJECT_PLAN);
        const answeredLater = staying.command("chat-1", REJECT_PLAN);
        leaving.client.dispose();
        finishDecision();
        await answeredLater;

        await expect(decided).resolves.toMatchObject({ ok: false, code: "disconnected" });
        expect(leaving.received).toEqual([]);
      });

      it("runs a card kind's action registered with the host, and the card's new state reaches the client's replica", async () => {
        const session = permissionChat([COUNTER_CARD]);
        const { client } = wire(hostFor(session, [COUNTER_CARD]));
        client.watch("chat-1");

        const result = await client.command("chat-1", {
          name: "actOnChatCard",
          cardKey: "counter",
          action: "add",
          args: { by: 2 },
        });

        expect(result).toEqual({ ok: true });
        expect(client.getState("chat-1")?.chatStates).toEqual({ counter: 2 });
      });

      it.each([
        ["an unknown card key", { cardKey: "poll", action: "add", args: { by: 2 } }],
        ["an unknown action", { cardKey: "counter", action: "reset" }],
        ["arguments the card refuses", { cardKey: "counter", action: "add", args: { by: "2" } }],
      ])("refuses a card command with %s as invalid and sends no change", async (_case, fields) => {
        const session = permissionChat([COUNTER_CARD]);
        const { client, received } = wire(hostFor(session, [COUNTER_CARD]));
        client.watch("chat-1");

        const result = await client.command("chat-1", { name: "actOnChatCard", ...fields });

        expect(result).toMatchObject({ ok: false, code: "invalid" });
        expect(received.map((frame) => frame.type)).toEqual(["snapshot", "result"]);
        expect(client.getState("chat-1")?.chatStates).toEqual({});
      });
    });

    describe("dispose()", () => {
      it("stops listening to every chat a client still subscribes to", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        wire(host).client.watch("chat-1");

        host.dispose();

        expect(chat.listeners.size).toBe(0);
      });

      it("sends nothing for what a chat streams after the plugin unloads mid-reply", () => {
        const chat = new FakeHostChat();
        const host = new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        );
        const { client, received } = wire(host);
        client.watch("chat-1");
        const reply = chat.store.addMessage(aiMessage("reply-1"));
        chat.store.appendAgentText(reply, "Half a");

        host.dispose();
        chat.store.appendAgentText(reply, " reply");
        chat.notify();

        expect(received.map((frame) => frame.type)).toEqual(["snapshot"]);
      });

      it("stops sending each connection's view and ends every connection, so a client disposed afterwards closes no view", () => {
        const views = recordingViews();
        const listening = new Set<() => void>();
        views.subscribe = (onChange) => {
          listening.add(onChange);
          return () => listening.delete(onChange);
        };
        const host = new SessionHost(
          new FakeHostChats(),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          { ...NO_HOST_TABS, views }
        );
        const { client } = wire(host);
        client.watchView();

        host.dispose();
        client.dispose();

        expect(listening.size).toBe(0);
        expect(views.closed).toEqual([]);
      });

      it("stops listening to the catalog source, the manager and every tabbed chat while a client still subscribes to the host feed", () => {
        const catalog = new FakeHostSlice(catalogNamed("first"));
        const chat = new FakeTabChat("chat-1");
        const manager = new FakeTabsManager([chat]);
        const tabs = chatTabs(manager, ({ agentSlug }) => ({ agentSlug, askedAgentWaitsOn: null }));
        const host = new SessionHost(new FakeHostChats(), NO_COMMAND_HOST, catalog, tabs);
        wire(host).client.watchHost();

        host.dispose();

        expect([catalog.listeners.size, manager.listeners.size, chat.listeners.size]).toEqual([
          0, 0, 0,
        ]);
      });
    });
  });
});
