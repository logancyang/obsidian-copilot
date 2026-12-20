import * as path from "node:path";
import { FileSystemAdapter, App, Notice, TFile } from "obsidian";
import { mockTFile } from "@/__tests__/mockObsidian";
import { waitFor } from "@testing-library/react";
import { AgentSession, type AgentTask } from "./AgentSession";
import { buildNativeChatId } from "@/utils/nativeChatId";
import { AI_SENDER, CHAT_AGENT_VIEWTYPE, USER_SENDER } from "@/constants";
import { formatDateTime } from "@/utils";
import { RecentUsageManager } from "@/utils/recentUsageManager";
import { playNotificationSound } from "@/utils/notificationSound";
import { refreshLatestVersion } from "@/hooks/useLatestVersion";
import { AgentSessionIndex } from "./AgentSessionIndex";
import { listAgentChats } from "@/agents/agentMode/agentChats";
import {
  AgentSessionManager,
  IDLE_SESSION_SHUTDOWN_MS,
  MAX_LOADED_SESSIONS,
} from "./AgentSessionManager";
import { fakeBackendStartServices } from "./testing/fakeBackendStartServices";
import type { FindCallingChat } from "./copilotMcpServer";
import { FEEDBACK_OFFER_EXTENSION } from "./feedback/feedbackOffer";
import {
  defineChatExtension,
  EMPTY_CHAT_STATES,
  NO_SAVED_CHAT_STATES,
  type ChatStateKey,
} from "./chatExtension";
import { GLOBAL_SCOPE } from "./scope";
import { MAX_SIDECAR_CHARS, type PersistedTaskState } from "./taskPersistence";
import { EVERY_CHAT_SCOPE } from "./types";
import {
  getSettings as mockedGetSettings,
  setSettings as mockedSetSettings,
} from "@/settings/model";
import * as projectsState from "@/projects/state";
import { buildProjectContext } from "@/projects/projectContextBlock";
import { ProjectFileManager } from "@/projects/ProjectFileManager";
import { type ProjectConfig } from "@/aiParams";
import type { ProjectFileRecord } from "@/projects/type";
import { MethodUnsupportedError } from "@/agentMode/session/errors";
import { buildCodexModeMapping } from "@/agentMode/backends/codex/codexModeMapping";
import type {
  AgentChatMessage,
  BackendProcess,
  BackendDescriptor,
  BackendId,
  BackendModelCatalog,
  BackendState,
  ChatReply,
  InstallState,
  ModelSelection,
  SessionEvent,
  TurnFileChange,
} from "./types";

const mockBuildProjectContext = buildProjectContext as jest.Mock;
const getSettingsMock = mockedGetSettings as jest.Mock;
const setSettingsMock = mockedSetSettings as jest.Mock;
const noticeMock = Notice as unknown as jest.Mock;

jest.mock("@/logger", () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
}));

const mockValidateLicenseKey = jest.fn(async (..._args: unknown[]) => ({ isValid: undefined }));
jest.mock("@/LLMProviders/brevilabsClient", () => ({
  BrevilabsClient: {
    getInstance: () => ({
      validateLicenseKey: (...args: unknown[]) => mockValidateLicenseKey(...args),
    }),
  },
}));

const USAGE_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/594";

const settingsChangeCallbacks = new Set<
  (prev: { agentMode: unknown }, next: { agentMode: unknown }) => void
>();

const ensureAgentsFileForDiscoverySpy = jest.fn<Promise<void>, unknown[]>(async () => undefined);
jest.mock("@/instructions/agentsFile", () => ({
  ...jest.requireActual("@/instructions/agentsFile"),
  ensureAgentsFileForDiscovery: (...a: unknown[]): Promise<void> =>
    ensureAgentsFileForDiscoverySpy(...a),
}));

const mockTouchProjectLastUsed = jest.fn(async () => undefined);
const mockSetProjectArchived = jest.fn(async () => undefined);
jest.mock("@/projects/ProjectFileManager", () => ({
  ProjectFileManager: {
    getInstance: jest.fn(() => ({
      touchProjectLastUsed: mockTouchProjectLastUsed,
      setProjectArchived: mockSetProjectArchived,
    })),
  },
}));

jest.mock("@/projects/projectContextBlock", () => ({
  buildProjectContext: jest.fn(() => "<project_context>\n</project_context>"),
}));

let mockNotificationSound = true;

jest.mock("@/utils/notificationSound", () => ({
  playNotificationSound: jest.fn(),
}));

jest.mock("@/hooks/useLatestVersion", () => ({ refreshLatestVersion: jest.fn() }));

function mockDefaultSettings() {
  return {
    agentMode: {
      activeBackend: "opencode",
      backends: {},
      notificationSound: mockNotificationSound,
      notificationSoundId: "piano",
    },
  };
}

jest.mock("@/settings/model", () => ({
  getSettings: jest.fn(mockDefaultSettings),
  setSettings: jest.fn(),
  subscribeToSettingsChange: jest.fn(
    (cb: (prev: { agentMode: unknown }, next: { agentMode: unknown }) => void) => {
      settingsChangeCallbacks.add(cb);
      return () => settingsChangeCallbacks.delete(cb);
    }
  ),
  settingsStore: { get: jest.fn(() => ({})), set: jest.fn() },
}));

function emitSettingsChange(prev: { agentMode: unknown }, next: { agentMode: unknown }): void {
  for (const cb of settingsChangeCallbacks) cb(prev, next);
}

function mockSavedDefault(saved: { baseModelId: string; effort: string | null } | null): void {
  getSettingsMock.mockReturnValue({
    agentMode: {
      activeBackend: "opencode",
      backends: { opencode: { defaultModel: saved } },
      notificationSound: false,
      notificationSoundId: "piano",
    },
  });
}

function changeSavedDefault(
  from: { baseModelId: string; effort: string | null } | null,
  to: { baseModelId: string; effort: string | null } | null
): void {
  mockSavedDefault(to);
  emitSettingsChange(
    { agentMode: { backends: { opencode: { defaultModel: from } } } },
    { agentMode: { backends: { opencode: { defaultModel: to } } } }
  );
}

let mockBackendIsRunning = true;
const mockBackendShutdown = jest.fn(async () => undefined);
const mockBackendStart = jest.fn(async () => undefined);
const mockBackendExitListeners = new Set<() => void>();
const mockSetPermissionPrompter = jest.fn();
let mockUnhealthyHandler: (() => void) | null = null;

function makeMockBackendProcess() {
  return {
    start: mockBackendStart,
    setPermissionPrompter: mockSetPermissionPrompter,
    setUnhealthyHandler: (handler: () => void) => {
      mockUnhealthyHandler = handler;
    },
    onExit: (fn: () => void) => {
      mockBackendExitListeners.add(fn);
      return () => mockBackendExitListeners.delete(fn);
    },
    isRunning: () => mockBackendIsRunning,
    shutdown: mockBackendShutdown,
    closeSession: jest.fn(async (_params: { sessionId: string }) => undefined),
    registerSessionHandler: jest.fn(() => () => {}),
  };
}

const mockSessionDispose = jest.fn(async () => undefined);
const mockSessionCancel = jest.fn(async () => undefined);
let nextBackendSessionId = 1;

type MockSessionStatus =
  | "starting"
  | "idle"
  | "running"
  | "awaiting_permission"
  | "error"
  | "closed";

interface MockDisplayMessage {
  sender?: string;
  message: string;
  timestamp?: { epoch: number } | null;
  fileChanges?: TurnFileChange[];
}

interface MockSessionTestHandle {
  setStatus(status: MockSessionStatus): void;
  setMessages(messages: MockDisplayMessage[], notify?: boolean): void;
  setHasUserVisibleMessages(value: boolean): void;
  setTaskStatuses(statuses: AgentTask["status"][], kinds?: AgentTask["kind"][]): void;
  setTaskMessages(toolCallId: string, messages: MockDisplayMessage[]): void;
  setTaskState(state: PersistedTaskState): void;
  setPendingPermissionCount(count: number): void;
  setQueuedPromptCount(count: number): void;
  holdReplyClose(): () => void;
  holdTaskFileCaptures(): () => void;
  whenTaskFileCapturesDrainEntered(): Promise<void>;
  setModel(current: { baseModelId: string; effort: string | null }): void;
  sendPrompt(): void;
  disconnect(): void;
}

const sessionTestHandles = new Map<string, MockSessionTestHandle>();

function getSessionTestHandle(session: AgentSession): MockSessionTestHandle {
  const handle = sessionTestHandles.get(session.internalId);
  if (!handle) throw new Error(`No test handle for ${session.internalId}`);
  return handle;
}

function makeMockSession(overrides: {
  internalId: string;
  chatInputId?: string;
  backendSessionId?: string;
  backendId: string;
  backend?: BackendProcess;
  projectId?: string;
  cwd?: string;
  ready?: Promise<void>;
  label?: string;
  agentSlug?: string;
}): AgentSession {
  const sessionId = overrides.backendSessionId ?? `backend-${nextBackendSessionId++}`;
  let label: string | null = overrides.label ?? null;
  let labelSource: "user" | "agent" | null = overrides.label ? "agent" : null;
  let status: MockSessionStatus = "idle";
  let needsAttention = false;
  let displayMessages: MockDisplayMessage[] = [];
  let hasUserVisibleMessages = false;
  let tasks: AgentTask[] = [];
  const taskMessages = new Map<string, MockDisplayMessage[]>();
  let pendingPermissions: unknown[] = [];
  let queuedPrompts: unknown[] = [];
  let modelState: unknown = null;
  let replyClosed = Promise.resolve();
  // Controllable in-flight task-file-capture drain for the close-ordering tests.
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  let taskFileCaptureDrain: Promise<void> = Promise.resolve();
  // Entered signal for the close-ordering test: fires when production code consults the
  // drain, so the test can wait for the consultation itself instead of running the close
  // chain to exhaustion by tick count (STYLE_GUIDE Async ordering).
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  let markDrainEntered!: () => void;
  const drainEntered = new Promise<void>((resolve) => (markDrainEntered = resolve));
  // Controllable task-store snapshot for the persistence wiring tests.
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  let taskState: PersistedTaskState = { version: 1, tasks: [], taskContent: {} };
  let taskRevision = 0;
  const listeners = new Set<{
    onMessagesChanged?: () => void;
    onStatusChanged?: (s: typeof status) => void;
    onNeedsAttentionChanged?: (v: boolean) => void;
    onTasksChanged?: () => void;
    onPromptSent?: () => void;
    onDisconnected?: () => void;
    onModelChanged?: () => void;
  }>();
  const session = {
    internalId: overrides.internalId,
    chatInputId: overrides.chatInputId ?? overrides.internalId,
    backendId: overrides.backendId,
    projectId: overrides.projectId ?? GLOBAL_SCOPE,
    agentSlug: overrides.agentSlug ?? null,
    cwd: overrides.cwd ?? null,
    ready: overrides.ready ?? Promise.resolve(),
    getBackendSessionId: () => sessionId,
    getStatus: () => status,
    sendPrompt: () => ({ userMessageId: "accepted", turn: Promise.resolve("end_turn") }),
    whenReplyClosed: () => replyClosed,
    whenTaskFileCapturesDrain: () => {
      markDrainEntered();
      return taskFileCaptureDrain;
    },
    store: { getDisplayMessages: () => displayMessages },
    cancel: mockSessionCancel,
    backend: overrides.backend,
    backendSessionId: sessionId,
    releaseBackendSession: AgentSession.prototype.releaseBackendSession,
    dropHeldPrompts: jest.fn(),
    dispose: mockSessionDispose,
    setModel: jest.fn(),
    setMode: jest.fn(),
    setConfigOption: jest.fn(),
    getLabel: () => label,
    getLabelSource: () => labelSource,
    restoreLabel: (next: string, source: "user" | "agent") => {
      label = next;
      labelSource = source;
    },
    setLabel: jest.fn((next: string | null) => {
      label = next;
      labelSource = next ? "user" : null;
    }),
    loadDisplayMessages: jest.fn((messages) => {
      displayMessages = messages;
      hasUserVisibleMessages = messages.length > 0;
    }),
    seedSessionUsage: jest.fn(),
    resendSavedHistoryOnNextTurn: jest.fn(),
    setContinuedFrom: jest.fn(),
    getReloadableChatStates: jest.fn(() => EMPTY_CHAT_STATES),
    restoreChatStates: jest.fn(),
    getNoteChatStates: jest.fn(() => NO_SAVED_CHAT_STATES),
    restoreNoteChatStates: jest.fn(),
    getSessionUsage: () => null,
    subscribe: (l: Parameters<typeof listeners.add>[0]) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    hasUserVisibleMessages: () => hasUserVisibleMessages,
    getState: () => modelState,
    getRawSnapshot: () => ({ models: null, modes: null, configOptions: null }),
    getTasks: () => tasks,
    getTaskMessages: (toolCallId: string) => taskMessages.get(toolCallId) ?? [],
    // Empty by default: these fixtures run no subagents, so writeSession sees an empty task
    // store and the sidecar stubs absorb the removal.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    getTaskPersistence: () => taskState,
    getTaskRevision: () => taskRevision,
    restoreTaskPersistence: jest.fn(),
    getPendingToolPermissions: () => pendingPermissions,
    getPendingAskUserQuestions: () => [],
    hasPendingPlanPermission: () => false,
    getCurrentPlan: () => null,
    getLastTurnError: () => null,
    getQueuedPrompts: () => queuedPrompts,
    getNeedsAttention: () => needsAttention,
    markNeedsAttention: () => {
      if (needsAttention) return;
      needsAttention = true;
      for (const l of listeners) l.onNeedsAttentionChanged?.(true);
    },
    clearNeedsAttention: () => {
      if (!needsAttention) return;
      needsAttention = false;
      for (const l of listeners) l.onNeedsAttentionChanged?.(false);
    },
  } as unknown as AgentSession;
  sessionTestHandles.set(overrides.internalId, {
    setStatus: (next) => {
      if (status === next) return;
      status = next;
      for (const l of listeners) l.onStatusChanged?.(next);
    },
    setMessages: (messages, notify = false) => {
      displayMessages = messages;
      if (notify) for (const l of listeners) l.onMessagesChanged?.();
    },
    setHasUserVisibleMessages: (value) => {
      hasUserVisibleMessages = value;
    },
    holdReplyClose: () => {
      let close!: () => void;
      replyClosed = new Promise((resolve) => (close = resolve));
      return close;
    },
    holdTaskFileCaptures: () => {
      let release!: () => void;
      taskFileCaptureDrain = new Promise<void>((resolve) => (release = resolve));
      return () => {
        taskFileCaptureDrain = Promise.resolve();
        release();
      };
    },
    whenTaskFileCapturesDrainEntered: () => drainEntered,
    setTaskStatuses: (statuses, kinds = []) => {
      tasks = statuses.map((taskStatus, i) => ({
        taskId: `task-${i}`,
        toolCallId: `tool-${i}`,
        kind: kinds[i] ?? "subagent",
        description: `Task ${i}`,
        status: taskStatus,
      }));
      for (const l of listeners) l.onTasksChanged?.();
    },
    setTaskMessages: (toolCallId, messages) => {
      taskMessages.set(toolCallId, messages);
    },
    setTaskState: (next: PersistedTaskState) => {
      taskState = next;
      // Mirrors AgentSession: a task-store change bumps the revision and notifies, so a
      // task-only change schedules the save that persists the sidecar.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      taskRevision++;
      for (const l of listeners) l.onTasksChanged?.();
    },
    setPendingPermissionCount: (count) => {
      pendingPermissions = Array.from({ length: count }, (_, i) => ({
        id: i,
        toolCall: { toolCallId: `tool-${i}`, title: `Run step ${i}` },
      }));
    },
    setQueuedPromptCount: (count) => {
      queuedPrompts = Array.from({ length: count }, (_, i) => ({ id: `prompt-${i}` }));
    },
    setModel: (current) => {
      modelState = { model: { current, availableModels: [] } };
      for (const l of listeners) l.onModelChanged?.();
    },
    sendPrompt: () => {
      for (const l of listeners) l.onPromptSent?.();
    },
    disconnect: () => {
      for (const l of listeners) l.onDisconnected?.();
    },
  });
  return session;
}

const sessionCreateSpy = jest.spyOn(AgentSession, "start").mockImplementation((opts) =>
  makeMockSession({
    internalId: opts.internalId,
    chatInputId: opts.chatInputId,
    backendId: opts.backendId,
    backend: opts.backend,
    projectId: opts.projectId,
    cwd: opts.cwd ?? undefined,
    agentSlug: opts.agentSlug,
  })
);

const COCO_AGENT = Object.freeze({ slug: "coco", prompt: "In this chat you are Coco." });
const mockResolveAgent = jest.fn(async (slug: string) => (slug === "coco" ? COCO_AGENT : null));

type MockAgentChatFocus =
  | "none"
  | "inside"
  | "inside-sidebar"
  | "outside"
  | "other-leaf"
  | "unfocused-window";
let mockAgentChatFocus: MockAgentChatFocus = "none";

function buildWorkspace(): unknown {
  const inside = {} as Element;
  const outside = {} as Element;
  const ownerDocument = {
    hasFocus: () => mockAgentChatFocus !== "unfocused-window",
    get activeElement() {
      return ["inside", "inside-sidebar", "unfocused-window"].includes(mockAgentChatFocus)
        ? inside
        : outside;
    },
  } as Document;
  const containerEl = {
    doc: ownerDocument,
    ownerDocument,
    contains: (element: Element | null) => element === inside,
  } as HTMLElement;
  const chatLeaf = {
    view: {
      containerEl,
      getViewType: () => CHAT_AGENT_VIEWTYPE,
    },
  };
  const otherLeaf = {
    view: {
      containerEl: { ownerDocument } as HTMLElement,
      getViewType: () => "markdown",
    },
  };
  return {
    getMostRecentLeaf: jest.fn(() => {
      if (mockAgentChatFocus === "none") return null;
      if (["inside-sidebar", "other-leaf"].includes(mockAgentChatFocus)) return otherLeaf;
      return chatLeaf;
    }),
    getLeavesOfType: jest.fn((viewType: string) =>
      viewType === CHAT_AGENT_VIEWTYPE ? [chatLeaf] : []
    ),
    getActiveFile: jest.fn(() => null),
  };
}

function buildApp(basePath = "/vault"): App {
  const adapter = new (FileSystemAdapter as unknown as new (basePath: string) => unknown)(basePath);
  const events = {
    on: jest.fn(() => ({}) as never),
    offref: jest.fn(),
  };
  const vaultFiles = {
    getAbstractFileByPath: jest.fn(() => null),
    getFiles: jest.fn(() => []),
    create: jest.fn(),
    read: jest.fn(async () => ""),
    modify: jest.fn(),
  };
  return {
    vault: { adapter, ...events, ...vaultFiles },
    metadataCache: { ...events, getFileCache: jest.fn(() => null) },
    workspace: buildWorkspace(),
  } as unknown as App;
}

function buildDescriptor(overrides: Record<string, unknown> = {}): BackendDescriptor {
  return {
    id: "opencode",
    displayName: "opencode",
    listsSummarizedSessionTitles: true,
    getInstallState: jest.fn(() => ({ kind: "ready" })),
    subscribeInstallState: jest.fn(),
    openInstallUI: jest.fn(),
    createBackendProcess: jest.fn(() => makeMockBackendProcess()),
    ...overrides,
  } as unknown as BackendDescriptor;
}

function buildApplySelectionDescriptor(applySelection: jest.Mock): BackendDescriptor {
  return buildDescriptor({
    getInstallState: jest.fn(() => ({ kind: "ready", source: "custom" })),
    wire: {
      encode: ({ baseModelId, effort }: { baseModelId: string; effort: string | null }) =>
        effort ? `${baseModelId}/${effort}` : baseModelId,
      decode: (id: string) => ({ selection: { baseModelId: id, effort: null }, provider: null }),
    },
    applySelection,
  });
}

function modelCatalog(baseModelId: string): BackendModelCatalog {
  return {
    availableModels: [{ baseModelId, name: baseModelId, provider: null, effortOptions: [] }],
  };
}

type ManagerDeps = ConstructorParameters<typeof AgentSessionManager>[1];

interface ManagerOptions {
  app?: App;
  chatHistoryLastAccessedAt?: ManagerDeps["chatHistoryLastAccessedAt"];
  descriptor?: BackendDescriptor;
  otherDescriptors?: BackendDescriptor[];
  preloader?: Record<string, unknown>;
  persistence?: unknown;
  sessionIndex?: AgentSessionIndex;
  beforeBackendStart?: ManagerDeps["beforeBackendStart"];
  backendStartServices?: ManagerDeps["backendStartServices"];
  copilotMcpServer?: ManagerDeps["copilotMcpServer"];
  chatExtensions?: ManagerDeps["chatExtensions"];
  resolveAgent?: ManagerDeps["resolveAgent"];
  onChatReopened?: ManagerDeps["onChatReopened"];
}

const builtManagers: AgentSessionManager[] = [];
const teammateAccess = { isEnabled: jest.fn(() => true), refresh: jest.fn() };

function withTaskSidecarStubs(persistence: unknown): unknown {
  if (!persistence || typeof persistence !== "object") return persistence;
  const target = persistence as Record<string, unknown>;
  // Promise-returning stubs: writeSession chains .catch onto the sidecar write without awaiting it.
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  if (typeof target.deleteTaskSidecar !== "function")
    target.deleteTaskSidecar = jest.fn(async () => undefined);
  if (typeof target.trashTaskSidecar !== "function")
    target.trashTaskSidecar = jest.fn(async () => undefined);
  if (typeof target.writeTaskSidecar !== "function")
    target.writeTaskSidecar = jest.fn(async () => undefined);
  return persistence;
}

function buildManager(options: ManagerOptions = {}): AgentSessionManager {
  const descriptors = [
    options.descriptor ?? buildDescriptor(),
    ...(options.otherDescriptors ?? []),
  ];
  const manager = new AgentSessionManager(options.app ?? buildApp(), {
    permissionPrompter: jest.fn(),
    resolveDescriptor: (id) => descriptors.find((descriptor) => descriptor.id === id),
    modelPreloader: {
      getCachedModelCatalog: jest.fn(() => null),
      getEffortCatalog: jest.fn(() => null),
      preload: jest.fn(async () => undefined),
      refresh: jest.fn(() => null),
      subscribe: jest.fn(() => () => {}),
      shutdown: jest.fn(),
      clearCached: jest.fn(),
      takeWarm: jest.fn(() => null),
      ...options.preloader,
    } as unknown as ManagerDeps["modelPreloader"],
    // Sidecar stubs stand in for the task-card persistence methods the real manager owns, so
    // partial persistence mocks in these tests keep working. They are added in place, not copied:
    // fixtures keep Object.assign-ing methods such as loadFile onto the same object after
    // buildManager runs, and a copy would never see them.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    persistenceManager: withTaskSidecarStubs(
      options.persistence
    ) as ManagerDeps["persistenceManager"],
    sessionIndex: options.sessionIndex,
    beforeBackendStart: options.beforeBackendStart,
    backendStartServices: options.backendStartServices ?? fakeBackendStartServices(),
    chatHistoryLastAccessedAt:
      options.chatHistoryLastAccessedAt ?? new RecentUsageManager<string>(),
    copilotMcpServer: options.copilotMcpServer,
    chatExtensions: options.chatExtensions,
    teammateAccess,
    resolveAgent: options.resolveAgent ?? mockResolveAgent,
    onChatReopened: options.onChatReopened,
  });
  builtManagers.push(manager);
  return manager;
}

const FEEDBACK_CHANNEL = Object.freeze({
  name: "obsidian-copilot",
  url: "http://127.0.0.1:4100/mcp",
  headers: Object.freeze({ Authorization: "Bearer t0k3n" }),
});

function buildCopilotMcpServer({
  connect = jest.fn(async () => FEEDBACK_CHANNEL),
  whenToolsLoaded = jest.fn(async () => {}),
}: { connect?: jest.Mock; whenToolsLoaded?: jest.Mock } = {}) {
  return {
    connect,
    disconnect: jest.fn(),
    notifyToolsChanged: jest.fn(),
    whenToolsLoaded,
    dispose: jest.fn(),
  };
}

function seedProjects(...ids: string[]): void {
  seedProjectRecords(ids.map((id) => ({ id })));
}

function seedProjectRecords(projects: Array<{ id: string; archivedAt?: number }>): void {
  projectsState.updateCachedProjectRecords(
    projects.map(
      ({ id, archivedAt }) =>
        ({
          project: { id, archivedAt },
          filePath: `Projects/${id}/project.md`,
          folderName: id,
        }) as unknown as ProjectFileRecord
    )
  );
}

const flushTimers = () => new Promise((resolve) => window.setTimeout(resolve, 0));

function nativeIdOf(session: AgentSession): string {
  return buildNativeChatId(session.backendId, session.getBackendSessionId()!);
}

function turnChange(path: string, before: string | null = null): TurnFileChange {
  return {
    path,
    status: before === null ? "created" : "modified",
    before,
    after: "Launch on Monday.",
    additions: 1,
    deletions: before === null ? 0 : 1,
  };
}

async function listedChat(manager: AgentSessionManager, session: AgentSession) {
  return (await manager.getChatHistoryItems()).find((chat) => chat.id === nativeIdOf(session));
}

function endTurn(session: AgentSession, endStatus: MockSessionStatus = "idle"): void {
  const handle = getSessionTestHandle(session);
  handle.setStatus("running");
  handle.setStatus(endStatus);
}

async function createWorkedSession(
  mgr: AgentSessionManager,
  ...args: Parameters<AgentSessionManager["createSession"]>
): Promise<AgentSession> {
  const session = await mgr.createSession(...args);
  getSessionTestHandle(session).sendPrompt();
  return session;
}

async function createActiveAndBackgroundSessions(
  mgr: AgentSessionManager
): Promise<{ active: AgentSession; background: AgentSession }> {
  const active = await createWorkedSession(mgr);
  const background = await createWorkedSession(mgr);
  mgr.setActiveSession(active.internalId);
  return { active, background };
}

function untilClosed(mgr: AgentSessionManager, session: AgentSession): Promise<void> {
  return new Promise((resolve) => {
    const unsubscribe = mgr.subscribe(() => {
      if (mgr.getSessions().includes(session)) return;
      unsubscribe();
      resolve();
    });
  });
}

function closedSessions(): unknown[] {
  return mockSessionCancel.mock.contexts;
}

async function hideChats(mgr: AgentSessionManager, count: number): Promise<AgentSession[]> {
  const chats: AgentSession[] = [];
  for (let i = 0; i < count; i++) {
    const chat = await createWorkedSession(mgr);
    chats.push(chat);
    await mgr.startNewChatInPlace(chat.internalId);
  }
  return chats;
}

async function startProjectConversation(
  mgr: AgentSessionManager,
  projectId: string
): Promise<AgentSession> {
  await mgr.startNewProjectChat(projectId);
  const session = mgr.getActiveSession()!;
  getSessionTestHandle(session).sendPrompt();
  getSessionTestHandle(session).setHasUserVisibleMessages(true);
  return session;
}

function deferred<T = void>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function buildResumeOnlyBackend(overrides: Record<string, unknown> = {}) {
  return {
    ...makeMockBackendProcess(),
    loadSession: jest.fn(async () => {
      throw new MethodUnsupportedError("session/load");
    }),
    resumeSession: jest.fn(async ({ sessionId }: { sessionId: string }) => ({
      sessionId,
      state: { model: null, mode: null },
    })),
    ...overrides,
  };
}

function holdNextBackendShutdown(): { started: Promise<void>; release: () => void } {
  let release!: () => void;
  const started = new Promise<void>((resolveStarted) => {
    mockBackendShutdown.mockImplementationOnce(
      () =>
        new Promise<undefined>((resolve) => {
          resolveStarted();
          release = () => resolve(undefined);
        })
    );
  });
  return { started, release: () => release() };
}

type ReplayFrame = SessionEvent["update"];

function buildReplayingBackend(
  opts: {
    onLoad?: (emit: (update: ReplayFrame) => void) => void;
    loadSession?: jest.Mock;
    resumeSession?: jest.Mock;
  } = {}
) {
  const handlers = new Map<string, (event: SessionEvent) => void>();
  const buffered: SessionEvent[] = [];
  const unregister = jest.fn();
  const handlerCountAtOpen: Record<"load" | "resume", number> = { load: -1, resume: -1 };
  const deliver = (sessionId: string, update: ReplayFrame) => {
    const handler = handlers.get(sessionId);
    if (handler) handler({ sessionId, update });
    else buffered.push({ sessionId, update });
  };
  const state = { model: null, mode: null };
  const backend = {
    ...makeMockBackendProcess(),
    registerSessionHandler: jest.fn((sessionId: string, handler: (event: SessionEvent) => void) => {
      handlers.set(sessionId, handler);
      for (const event of buffered.splice(0)) handler(event);
      return unregister;
    }),
    loadSession:
      opts.loadSession ??
      jest.fn(async ({ sessionId }: { sessionId: string }) => {
        handlerCountAtOpen.load = handlers.size;
        opts.onLoad?.((update) => deliver(sessionId, update));
        return { sessionId, state };
      }),
    resumeSession:
      opts.resumeSession ??
      jest.fn(async ({ sessionId }: { sessionId: string }) => {
        handlerCountAtOpen.resume = handlers.size;
        return { sessionId, state };
      }),
  };
  return { backend, unregister, handlerCountAtOpen, emit: deliver };
}

const replayChunk = (
  sessionUpdate: "user_message_chunk" | "agent_message_chunk",
  text: string,
  messageId: string
): ReplayFrame => ({ sessionUpdate, content: { type: "text", text }, messageId });

const REOPENED_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/976";

function senderAndText(session: AgentSession): [string, string][] {
  return session.store.getDisplayMessages().map((m) => [m.sender, m.message]);
}

function buildManagerWithReplay(
  backendOverrides: Record<string, unknown> = {},
  descriptorOverrides: Partial<BackendDescriptor> = {},
  copilotMcpServer?: ManagerDeps["copilotMcpServer"]
): AgentSessionManager {
  const backend = {
    ...makeMockBackendProcess(),
    loadSession: jest.fn(async ({ sessionId }: { sessionId: string }) => ({
      sessionId,
      state: { model: null, mode: null },
    })),
    ...backendOverrides,
  };
  return buildManager({
    descriptor: buildDescriptor({ createBackendProcess: () => backend, ...descriptorOverrides }),
    copilotMcpServer,
  });
}

function readPersistedDefault(
  setSettings: jest.Mock,
  backendId: string
): { baseModelId: string; effort: string | null } | undefined {
  let backends: Record<string, { defaultModel?: { baseModelId: string; effort: string | null } }> =
    {};
  for (const call of setSettings.mock.calls) {
    const updater = call[0];
    if (typeof updater !== "function") continue;
    const patch = updater({ agentMode: { backends } });
    if (patch?.agentMode?.backends) {
      backends = { ...backends, ...patch.agentMode.backends };
    }
  }
  return backends[backendId]?.defaultModel;
}

function savedNoteFixture(autosave = false) {
  jest.useFakeTimers();
  getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: autosave });
  const saveSession = jest.fn(async () => ({ path: "chats/saved.md" }));
  const setPinnedAt = jest.fn(async () => undefined);
  return {
    mgr: buildManager({ persistence: { saveSession, setPinnedAt } }),
    saveSession,
    setPinnedAt,
  };
}

interface SavedNote {
  messages: AgentChatMessage[];
  backendId: BackendId;
  options: Record<string, unknown>;
}

function chatNoteFixture(opts: { autosave?: boolean } = {}) {
  jest.useFakeTimers();
  getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: !!opts.autosave });
  const notes = new Map<string, SavedNote>();
  const saveSession = jest.fn(
    async (
      messages: AgentChatMessage[],
      backendId: BackendId,
      options: Record<string, unknown> = {}
    ): Promise<{ path: string } | null> => {
      const path = (options.existingPath as string) ?? `chats/note-${notes.size + 1}.md`;
      const kept = notes.get(path)?.options ?? {};
      const given = Object.fromEntries(Object.entries(options).filter(([, v]) => v !== undefined));
      notes.set(path, {
        messages: messages.map(({ id, sender, message, timestamp, context }) => ({
          id,
          sender,
          message,
          timestamp,
          context,
          isVisible: true,
        })),
        backendId,
        options: { ...kept, ...given },
      });
      return { path };
    }
  );
  const loadFile = jest.fn(async (file: TFile) => {
    const { messages, backendId, options } = notes.get(file.path)!;
    return {
      messages,
      backendId,
      label: options.label ?? undefined,
      sessionId: options.sessionId ?? undefined,
      projectId: options.projectId ?? GLOBAL_SCOPE,
      model: options.model,
      carriedMessages: options.carriedMessages,
      continuedFrom: options.continuedFrom,
      agent: options.agent as string | undefined,
    };
  });
  let agentWritten: (() => void) | null = null;
  const nextAgentWrite = () =>
    new Promise<void>((resolve) => {
      agentWritten = resolve;
    });
  const setAgent = jest.fn(async (path: string, backendId: BackendId, model?: unknown) => {
    const note = notes.get(path)!;
    note.backendId = backendId;
    if (model) note.options.model = model;
    agentWritten?.();
  });
  const app = buildApp();
  jest
    .mocked(app.vault.getAbstractFileByPath)
    .mockImplementation((path) => (notes.has(path) ? mockTFile({ path }) : null));
  return {
    app,
    notes,
    saveSession,
    nextAgentWrite,
    persistence: { saveSession, loadFile, setAgent },
  };
}

beforeEach(() => {
  mockBackendIsRunning = true;
  mockNotificationSound = true;
  mockAgentChatFocus = "none";
  (playNotificationSound as jest.Mock).mockClear();
  jest.mocked(refreshLatestVersion).mockClear();
  teammateAccess.refresh.mockClear();
  mockBackendStart.mockClear();
  mockBackendShutdown.mockClear();
  mockSetPermissionPrompter.mockClear();
  mockUnhealthyHandler = null;
  mockBackendExitListeners.clear();
  mockSessionCancel.mockClear();
  mockSessionDispose.mockClear();
  sessionCreateSpy.mockClear();
  nextBackendSessionId = 1;
  settingsChangeCallbacks.clear();
  getSettingsMock.mockImplementation(mockDefaultSettings);
  setSettingsMock.mockClear();
  noticeMock.mockClear();
  mockBuildProjectContext.mockClear();
  mockTouchProjectLastUsed.mockClear();
  ensureAgentsFileForDiscoverySpy.mockClear();
  projectsState.updateCachedProjectRecords([]);
});

afterEach(async () => {
  jest.useRealTimers();
  await Promise.all(builtManagers.splice(0).map((mgr) => mgr.shutdown().catch(() => {})));
  projectsState.updateCachedProjectRecords([]);
});

const MockTFile = TFile as unknown as new (path: string) => TFile & {
  stat: { ctime: number; mtime: number };
};

interface FakeFrontmatter {
  epoch?: number;
  topic?: string;
  backendId?: string;
  sessionId?: string;
  lastAccessedAt?: number;
  projectId?: string;
  pinnedAt?: number;
  archivedAt?: number;
  lastReplyAt?: number;
}

function makeIndexStorage() {
  const files = new Map<string, string>();
  return {
    exists: async (p: string) => files.has(p),
    read: async (p: string) => {
      const content = files.get(p);
      if (content === undefined) throw new Error(`ENOENT: ${p}`);
      return content;
    },
    write: async (p: string, c: string) => {
      files.set(p, c);
    },
  };
}

const ISSUE_1059 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1059";
const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";
const ISSUE_1145 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1145";
const ISSUE_1063 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1063";
const ISSUE_1064 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1064";
const ISSUE_1135 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";
const ISSUE_1136 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1136";
const ISSUE_1137 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1137";
const UNREAD_INDEX_FILE = "plugins/copilot/index.json";

function buildIndexedManager(storage = makeIndexStorage()) {
  jest.useFakeTimers();
  const index = new AgentSessionIndex(storage, UNREAD_INDEX_FILE);
  return { mgr: buildManager({ sessionIndex: index }), index, storage };
}

async function finishBackgroundReply(
  mgr: AgentSessionManager,
  endStatus: MockSessionStatus = "idle"
): Promise<{ active: AgentSession; background: AgentSession }> {
  const sessions = await createActiveAndBackgroundSessions(mgr);
  getSessionTestHandle(sessions.background).setMessages([{ message: "The budget is $8k." }], true);
  endTurn(sessions.background, endStatus);
  await jest.advanceTimersByTimeAsync(2000);
  return sessions;
}

async function leaveBackgroundWaiting(
  mgr: AgentSessionManager
): Promise<{ active: AgentSession; background: AgentSession }> {
  const sessions = await createActiveAndBackgroundSessions(mgr);
  getSessionTestHandle(sessions.background).setPendingPermissionCount(1);
  getSessionTestHandle(sessions.background).setMessages([{ message: "I'll run it." }], true);
  endTurn(sessions.background, "awaiting_permission");
  await jest.advanceTimersByTimeAsync(2000);
  return sessions;
}

function untilHistoryChanged(mgr: AgentSessionManager): Promise<void> {
  const target = mgr.getHistoryRevision() + 1;
  return new Promise((resolve) => {
    const unsubscribe = mgr.subscribe(() => {
      if (mgr.getHistoryRevision() < target) return;
      unsubscribe();
      resolve();
    });
  });
}

async function savedUnread(index: AgentSessionIndex, session: AgentSession) {
  return (await index.getEntry(session.backendId, session.getBackendSessionId()!))?.unread;
}

function buildHistoryHarness(opts?: {
  files?: Record<string, FakeFrontmatter>;
  hiddenFiles?: Record<string, string>;
  listSessions?: jest.Mock;
  indexStorage?: ReturnType<typeof makeIndexStorage>;
  backendId?: BackendId;
  installState?: InstallState;
  createBackendProcess?: jest.Mock;
  applyInitialSessionConfig?: BackendDescriptor["applyInitialSessionConfig"];
  applySelection?: BackendDescriptor["applySelection"];
  onChatReopened?: ManagerDeps["onChatReopened"];
  chatHistoryLastAccessedAt?: ManagerDeps["chatHistoryLastAccessedAt"];
}) {
  const frontmatterByPath = opts?.files ?? {};
  const hiddenByPath = opts?.hiddenFiles ?? {};
  const tfiles = [...Object.keys(frontmatterByPath), ...Object.keys(hiddenByPath)].map((p) => {
    const f = new MockTFile(p);
    f.stat = { ctime: 1_000, mtime: 1_000, size: 0 };
    return f;
  });
  const adapter = new (FileSystemAdapter as unknown as new (basePath: string) => unknown)(
    "/vault"
  ) as { read: jest.Mock };
  adapter.read.mockImplementation(async (p: string) => {
    const content = hiddenByPath[p];
    if (content === undefined) throw new Error(`ENOENT: ${p}`);
    return content;
  });
  const app = {
    vault: {
      adapter,
      getAbstractFileByPath: (p: string) =>
        tfiles.find((f: { path: string }) => f.path === p) ?? null,
      on: jest.fn(() => ({}) as never),
      offref: jest.fn(),
    },
    metadataCache: {
      getFileCache: (file: { path: string }) => {
        const fm = frontmatterByPath[file.path];
        return fm ? { frontmatter: fm } : null;
      },
      on: jest.fn(() => ({}) as never),
      offref: jest.fn(),
    },
    workspace: { getLeavesOfType: () => [] },
  } as unknown as App;
  const persistence = {
    getAgentChatHistoryFiles: jest.fn(async () => tfiles),
    updateTopic: jest.fn(async () => undefined),
    deleteFile: jest.fn(async () => undefined),
    saveSession: jest.fn(async () => ({ path: "chats/agent__saved.md" })),
    setPinnedAt: jest.fn(async () => undefined),
    setArchivedAt: jest.fn(async () => undefined),
  };
  const indexStorage = opts?.indexStorage ?? makeIndexStorage();
  const index = new AgentSessionIndex(indexStorage, "plugins/copilot/index.json");
  const backendId = opts?.backendId ?? "opencode";
  const descriptor = buildDescriptor({
    id: backendId,
    getInstallState: jest.fn(() => opts?.installState ?? { kind: "ready", source: "custom" }),
    applyInitialSessionConfig: opts?.applyInitialSessionConfig,
    applySelection: opts?.applySelection,
    ...(opts?.createBackendProcess
      ? { createBackendProcess: opts.createBackendProcess }
      : opts?.listSessions
        ? {
            createBackendProcess: jest.fn(() => ({
              ...makeMockBackendProcess(),
              listSessions: opts.listSessions,
            })),
          }
        : {}),
  });
  const manager = buildManager({
    app,
    chatHistoryLastAccessedAt: opts?.chatHistoryLastAccessedAt,
    descriptor,
    persistence,
    sessionIndex: index,
    onChatReopened: opts?.onChatReopened,
    preloader: {
      refresh: jest.fn(async () => undefined),
    },
  });
  return { manager, index, persistence, descriptor };
}

const HISTORY_PROJECT_ID = "proj-1";
const ISSUE_977 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/977";
const ISSUE_980 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/980";

// These tests drive the manager with a non-empty task store and fake persistence, asserting
// the sidecar operations the real vault performs.
// https://github.com/logancyang/obsidian-copilot/issues/5067

const savedState = (): PersistedTaskState => ({
  version: 1,
  tasks: [
    {
      toolCallId: "tool-0",
      kind: "subagent",
      taskId: "task-0",
      description: "Count words",
      status: "completed",
    },
  ],
  taskContent: {
    "tool-0": [
      {
        id: "m1",
        sender: AI_SENDER,
        timestamp: null,
        isVisible: true,
        message: "13 words.",
      },
    ],
  },
});

function sidecarSaveFixture() {
  jest.useFakeTimers();
  getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: true });
  const persistence = {
    saveSession: jest.fn(async () => ({ path: "chats/agent__saved.md" })),
    // Typed with the real parameters so tests can assert on the captured json.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    writeTaskSidecar: jest.fn(async (_notePath: string, _json: string) => true),
    deleteTaskSidecar: jest.fn(async (_notePath: string) => true),
  };
  const mgr = buildManager({ persistence });
  return { mgr, persistence };
}

// A one-time adapter read failure must not be read as "this chat has no task cards": the
// empty store it leaves behind says nothing about the file, so the autosave delete branch
// preserves the (possibly still valid) sidecar and a new capture replaces it through the
// trash instead of overwriting it.
// https://github.com/logancyang/obsidian-copilot/issues/5067
function unreadableOpenFixture() {
  jest.useFakeTimers();
  getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: true });
  const NOTE = "chats/unreadable.md";
  const persistence = {
    loadFile: jest.fn(async () => ({
      backendId: "opencode",
      projectId: GLOBAL_SCOPE,
      label: "Saved",
      messages: [{ sender: USER_SENDER, message: "Question", isVisible: true }],
      taskState: null,
      taskReadFailed: true,
    })),
    saveSession: jest.fn(async () => ({ path: NOTE })),
    writeTaskSidecar: jest.fn(async () => true),
    deleteTaskSidecar: jest.fn(async () => true),
    trashTaskSidecar: jest.fn(async () => true),
  };
  const mgr = buildManager({ app: buildApp(), persistence });
  return { mgr, persistence, NOTE };
}

// A sidecar this version refuses (malformed, oversized, or a future version) exists but may
// hold data another version can read: the empty store preserves it, and a new capture
// replaces it through the trash so the old file stays recoverable.
// https://github.com/logancyang/obsidian-copilot/issues/5067
function rejectedOpenFixture() {
  jest.useFakeTimers();
  getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: true });
  const NOTE = "chats/refused.md";
  const persistence = {
    loadFile: jest.fn(async () => ({
      backendId: "opencode",
      projectId: GLOBAL_SCOPE,
      label: "Saved",
      messages: [{ sender: USER_SENDER, message: "Question", isVisible: true }],
      taskState: null,
      taskSidecarRejected: true,
    })),
    saveSession: jest.fn(async () => ({ path: NOTE })),
    writeTaskSidecar: jest.fn(async () => true),
    deleteTaskSidecar: jest.fn(async () => true),
    trashTaskSidecar: jest.fn(async () => true),
  };
  const mgr = buildManager({ app: buildApp(), persistence });
  return { mgr, persistence, NOTE };
}

describe("AgentSessionManager", () => {
  describe("AgentSessionManager", () => {
    describe("constructor", () => {
      async function buildManagerWithLiveSession(
        applySelection: jest.Mock,
        preloader: Record<string, unknown> = {}
      ): Promise<{ mgr: AgentSessionManager; session: AgentSession }> {
        const mgr = buildManager({
          descriptor: buildApplySelectionDescriptor(applySelection),
          preloader,
        });
        return { mgr, session: await mgr.createSession() };
      }
      async function flushApplyChain(): Promise<void> {
        for (let i = 0; i < 12; i++) await Promise.resolve();
      }

      it("re-applies a changed default to a live session on that backend", async () => {
        const applySelection = jest.fn(async () => {});
        const { session } = await buildManagerWithLiveSession(applySelection);

        changeSavedDefault(null, { baseModelId: "opus", effort: "high" });
        await flushApplyChain();

        expect(applySelection).toHaveBeenCalledWith(session, {
          baseModelId: "opus",
          effort: "high",
        });
      });

      it("ignores an unchanged default and other backends' changes", async () => {
        const applySelection = jest.fn(async () => {});
        await buildManagerWithLiveSession(applySelection);

        const same = { baseModelId: "opus", effort: "high" };
        changeSavedDefault(same, { ...same });
        emitSettingsChange(
          { agentMode: { backends: { claude: { defaultModel: null } } } },
          {
            agentMode: {
              backends: { claude: { defaultModel: { baseModelId: "x", effort: null } } },
            },
          }
        );
        await flushApplyChain();

        expect(applySelection).not.toHaveBeenCalled();
      });

      it("leaves a live session unchanged when the explicit default is cleared", async () => {
        const applySelection = jest.fn(async () => {});
        await buildManagerWithLiveSession(applySelection, {
          getCachedModelCatalog: jest.fn(() => modelCatalog("native")),
        });

        const settingsReadsBeforeChange = getSettingsMock.mock.calls.length;
        changeSavedDefault({ baseModelId: "opus", effort: "high" }, null);
        await waitFor(() =>
          expect(getSettingsMock.mock.calls.length).toBeGreaterThan(settingsReadsBeforeChange)
        );

        expect(applySelection).not.toHaveBeenCalled();
      });

      it("defers re-apply for a starting session until ready, using the latest default", async () => {
        const applySelection = jest.fn(async () => {});
        const ready = deferred();
        sessionCreateSpy.mockImplementationOnce((opts) => {
          const session = makeMockSession({
            internalId: opts.internalId,
            backendId: opts.backendId,
          });
          Object.defineProperty(session, "ready", { value: ready.promise });
          getSessionTestHandle(session).setStatus("starting");
          return session;
        });
        const { session } = await buildManagerWithLiveSession(applySelection);

        const latest = { baseModelId: "opus", effort: "low" };
        changeSavedDefault({ baseModelId: "opus", effort: "high" }, latest);
        await flushApplyChain();
        expect(applySelection).not.toHaveBeenCalled();

        ready.resolve();
        await ready.promise;
        await flushApplyChain();

        expect(applySelection).toHaveBeenCalledWith(session, latest);
      });

      it("serializes rapid default changes and commits the latest", async () => {
        const order: string[] = [];
        let resolveFirst: () => void = () => {};
        const applySelection = jest.fn(
          async (_session: AgentSession, sel: { baseModelId: string }) => {
            order.push(sel.baseModelId);
            if (order.length === 1) await new Promise<void>((r) => (resolveFirst = r));
          }
        );
        await buildManagerWithLiveSession(applySelection);

        const first = { baseModelId: "first", effort: null };
        const second = { baseModelId: "second", effort: null };
        changeSavedDefault(null, first);
        await flushApplyChain();
        changeSavedDefault(first, second);
        await flushApplyChain();
        expect(order).toEqual(["first"]);

        resolveFirst();
        await flushApplyChain();

        expect(order).toEqual(["first", "second"]);
      });
    });

    describe("createSession()", () => {
      it("keeps a chat without a sent message open while its composer holds unsent text, which closing would discard, for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const mgr = buildManager();
        const drafted = await mgr.createSession();
        mgr.drafts.update(drafted.chatInputId, (draft) => ({ ...draft, input: "half-written" }));
        await mgr.createSession();

        expect(closedSessions()).toEqual([]);
        expect(mgr.drafts.get(drafted.chatInputId)?.input).toBe("half-written");
      });

      it("keeps a chat without a sent message open while its composer holds an attached note, which closing would discard, for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const mgr = buildManager();
        const drafted = await mgr.createSession();
        const note = mockTFile({ path: "notes/Context.md" });
        mgr.drafts.update(drafted.chatInputId, (draft) => ({ ...draft, contextNotes: [note] }));
        await mgr.createSession();

        expect(closedSessions()).toEqual([]);
        expect(mgr.drafts.get(drafted.chatInputId)?.contextNotes).toEqual([note]);
      });

      it("keeps a chat without a sent message open while its composer holds an attached folder, which closing would discard, for https://github.com/logancyang/obsidian-copilot/issues/3858", async () => {
        const mgr = buildManager();
        const drafted = await mgr.createSession();
        mgr.drafts.update(drafted.chatInputId, (draft) => ({
          ...draft,
          contextFolders: ["Research"],
        }));
        await mgr.createSession();

        expect(closedSessions()).toEqual([]);
        expect(mgr.drafts.get(drafted.chatInputId)?.contextFolders).toEqual(["Research"]);
      });

      it("keeps a chat without a sent message open while its composer holds a quoted passage, which closing would discard, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1045", async () => {
        const mgr = buildManager();
        const drafted = await mgr.createSession();
        const quote = {
          id: "q1",
          sourceType: "chat" as const,
          content: "Use Postgres",
          comment: "Why?",
        };
        mgr.drafts.update(drafted.chatInputId, (draft) => ({ ...draft, quotes: [quote] }));
        await mgr.createSession();

        expect(closedSessions()).toEqual([]);
        expect(mgr.drafts.get(drafted.chatInputId)?.quotes).toEqual([quote]);
      });

      it("closes a chat left while it was still starting once it has started for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const mgr = buildManager();
        const started = deferred();
        sessionCreateSpy.mockImplementationOnce((opts) =>
          makeMockSession({ ...opts, cwd: opts.cwd ?? undefined, ready: started.promise })
        );
        const starting = await mgr.createSession();
        getSessionTestHandle(starting).setStatus("starting");
        await createWorkedSession(mgr);

        expect(closedSessions()).toEqual([]);
        const closed = untilClosed(mgr, starting);
        getSessionTestHandle(starting).setStatus("idle");
        started.resolve();
        await closed;

        expect(closedSessions()).toEqual([starting]);
      });

      it("shuts down the least recently used chat, passing over a busy one, once a new chat loads one more than the cap, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1121", async () => {
        jest.useFakeTimers();
        const mgr = buildManager();
        const chats: AgentSession[] = [];
        for (let i = 0; i < MAX_LOADED_SESSIONS; i++) {
          chats.push(await createWorkedSession(mgr));
          await jest.advanceTimersByTimeAsync(1000);
        }
        getSessionTestHandle(chats[0]).setStatus("running");
        expect(closedSessions()).toEqual([]);

        const closed = untilClosed(mgr, chats[1]);
        const created = await createWorkedSession(mgr);
        await closed;

        expect(closedSessions()).toEqual([chats[1]]);
        expect(mgr.getSessions()).toEqual([chats[0], ...chats.slice(2), created]);
      });

      it("starts the backend with the vault app and the host's start services, so a backend never receives the plugin", async () => {
        const app = buildApp();
        const backendStartServices = fakeBackendStartServices({ clientVersion: "4.1.0" });
        const copilotMcpServer =
          buildCopilotMcpServer() as unknown as ManagerDeps["copilotMcpServer"];
        const descriptor = buildDescriptor();
        const mgr = buildManager({ app, descriptor, backendStartServices, copilotMcpServer });

        await mgr.createSession();

        expect(descriptor.createBackendProcess).toHaveBeenCalledWith({
          ...backendStartServices,
          app,
          descriptor,
          copilotMcpServer,
        });
      });

      it("creates a session and sets it as the active one", async () => {
        const mgr = buildManager();
        const session = await mgr.createSession();
        expect(mgr.getSessions()).toEqual([session]);
        expect(mgr.getActiveSession()).toBe(session);
        expect(mgr.getActiveChatUIState()).not.toBeNull();
      });

      it("starts a chat as the custom agent it names, giving the backend that agent's part", async () => {
        const mgr = buildManager();

        const session = await mgr.createSession(
          "opencode",
          GLOBAL_SCOPE,
          undefined,
          undefined,
          "coco"
        );

        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ agentSlug: "coco", agent: COCO_AGENT })
        );
        expect(session.agentSlug).toBe("coco");
      });

      it(`renews teammate access only for a human send, never on session start or an internal prompt (${USAGE_ISSUE})`, async () => {
        const mgr = buildManager();
        const session = await mgr.createSession(
          "opencode",
          GLOBAL_SCOPE,
          undefined,
          undefined,
          "coco"
        );

        getSessionTestHandle(session).sendPrompt();
        expect(teammateAccess.refresh).not.toHaveBeenCalled();
        await mgr.getActiveChatUIState()!.sendMessage("hello").turn;
        expect(teammateAccess.refresh.mock.calls).toEqual([[]]);
      });

      it(`skips ordinary chats and chats with a missing teammate (${USAGE_ISSUE})`, async () => {
        const mgr = buildManager();
        for (const slug of [undefined, "missing"]) {
          await mgr.createSession(undefined, GLOBAL_SCOPE, undefined, undefined, slug);
          await mgr.getActiveChatUIState()!.sendMessage("hello").turn;
        }
        expect(teammateAccess.refresh).not.toHaveBeenCalled();
      });

      it("starts a Copilot chat without asking for any agent when none is named", async () => {
        mockResolveAgent.mockClear();
        const mgr = buildManager();

        await mgr.createSession();

        expect(mockResolveAgent).not.toHaveBeenCalled();
        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ agentSlug: undefined, agent: null })
        );
      });

      it("asks for the hourly release check each time a session is created for https://github.com/Brevilabs/obsidian-copilot-private/issues/837", async () => {
        const mgr = buildManager();

        await mgr.createSession();
        await mgr.createSession();

        expect(refreshLatestVersion).toHaveBeenCalledTimes(2);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/862 starts the backend with Copilot's MCP server, so an agent with fixed permission rules knows which Copilot tools are read-only", async () => {
        const copilotMcpServer = buildCopilotMcpServer();
        const descriptor = buildDescriptor();
        const mgr = buildManager({ copilotMcpServer, descriptor });

        await mgr.createSession();

        expect(descriptor.createBackendProcess).toHaveBeenCalledWith(
          expect.objectContaining({ copilotMcpServer })
        );
      });

      it("attaches the Copilot MCP server to a new session and finds that session as the chat behind its calls", async () => {
        const copilotMcpServer = buildCopilotMcpServer();
        const mgr = buildManager({ copilotMcpServer });

        const session = await mgr.createSession();

        expect(copilotMcpServer.connect).toHaveBeenCalledWith(
          session.internalId,
          session.backendId,
          expect.any(Function),
          false,
          undefined
        );
        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ mcpServers: [FEEDBACK_CHANNEL] })
        );
        const findChat = copilotMcpServer.connect.mock.calls[0][2] as FindCallingChat;
        expect(findChat(null)).toBe(session);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1094 gives a new chat the Copilot MCP server's wait for connector tools still loading", async () => {
        let finishLoading = (): void => {};
        const whenToolsLoaded = jest.fn(
          () => new Promise<void>((resolve) => (finishLoading = resolve))
        );
        const mgr = buildManager({
          copilotMcpServer: buildCopilotMcpServer({ whenToolsLoaded }),
        });

        await mgr.createSession();
        const { whenToolsLoaded: chatWait } = sessionCreateSpy.mock.calls.at(-1)![0];
        let loaded = false;
        const waiting = chatWait!().then(() => (loaded = true));
        expect(loaded).toBe(false);
        finishLoading();
        await waiting;

        expect(whenToolsLoaded).toHaveBeenCalledTimes(1);
        expect(loaded).toBe(true);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/987 names the agent an agent's own chat runs as when it attaches the Copilot MCP server", async () => {
        const copilotMcpServer = buildCopilotMcpServer();

        await buildManager({ copilotMcpServer }).createSession(
          undefined,
          GLOBAL_SCOPE,
          undefined,
          undefined,
          "coco"
        );

        expect(copilotMcpServer.connect.mock.calls.map((call) => call.slice(3))).toEqual([
          [false, "coco"],
        ]);
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/4688 gives no chat its own Copilot MCP server on a backend that gets it when the backend starts", async () => {
        const copilotMcpServer = buildCopilotMcpServer();
        const mgr = buildManager({
          copilotMcpServer,
          descriptor: buildDescriptor({ connectsCopilotMcpServerAtSpawn: true }),
        });

        await mgr.createSession();

        expect(copilotMcpServer.connect).not.toHaveBeenCalled();
        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ mcpServers: [] })
        );
      });

      it("hands every new chat the chat extensions it was given", async () => {
        const chatExtensions = [FEEDBACK_OFFER_EXTENSION];
        const mgr = buildManager({ chatExtensions });

        await mgr.createSession();

        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ chatExtensions })
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 still starts the chat when the feedback server cannot start", async () => {
        const copilotMcpServer = buildCopilotMcpServer({
          connect: jest.fn(async () => {
            throw new Error("EADDRINUSE");
          }),
        });
        const mgr = buildManager({ copilotMcpServer });

        const session = await mgr.createSession();

        expect(mgr.getActiveSession()).toBe(session);
        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ mcpServers: [] })
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 refuses to start a chat, and asks for an enabled model, when a backend that may only run enabled models has none", async () => {
        mockSavedDefault(null);
        const mgr = buildManager({
          descriptor: buildDescriptor({
            routesCopilotModels: true,
            getEnabledModelEntries: () => [],
          }),
        });

        await expect(mgr.createSession()).rejects.toThrow(
          "Enable a model for opencode in Copilot's model settings to start a chat."
        );
        expect(mgr.getLastError()).toBe(
          "Enable a model for opencode in Copilot's model settings to start a chat."
        );
        expect(mockBackendStart).not.toHaveBeenCalled();
        expect(mgr.getIsStarting()).toBe(false);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 hands the saved mode to the new session so startup waits for that mode to arrive", async () => {
        getSettingsMock.mockReturnValue({
          agentMode: { backends: { opencode: { defaultMode: "default" } } },
        });
        const mgr = buildManager();

        await mgr.createSession();

        expect(sessionCreateSpy).toHaveBeenCalledWith(
          expect.objectContaining({ defaultMode: "default" })
        );
      });

      it("hands a project session a first-message context builder and a global session none", async () => {
        seedProjects("proj-ctx");
        mockBuildProjectContext.mockReturnValueOnce(
          "<project_context>\n- `/vault/Shared`\n</project_context>"
        );
        const mgr = buildManager();

        await mgr.createSession(undefined, "proj-ctx");
        await mgr.createSession(undefined, GLOBAL_SCOPE);

        const [projectOpts, globalOpts] = sessionCreateSpy.mock.calls.map(([opts]) => opts);
        expect(projectOpts).toMatchObject({ projectId: "proj-ctx" });
        expect(mockBuildProjectContext).not.toHaveBeenCalled();
        expect(projectOpts.getProjectContextBlock!()).toBe(
          "<project_context>\n- `/vault/Shared`\n</project_context>"
        );
        expect(globalOpts.getProjectContextBlock).toBeUndefined();
      });

      it("only spawns the backend once across multiple createSession calls", async () => {
        const mgr = buildManager();
        await mgr.createSession();
        await mgr.createSession();
        await mgr.createSession();
        expect(mockBackendStart).toHaveBeenCalledTimes(1);
      });

      it("two concurrent createSession calls each spawn their own session", async () => {
        const mgr = buildManager();
        const [a, b] = await Promise.all([mgr.createSession(), mgr.createSession()]);
        expect(a).not.toBe(b);
        expect(sessionCreateSpy).toHaveBeenCalledTimes(2);
        expect(mgr.getSessions()).toHaveLength(2);
      });

      it.each([false, true])(
        "waits for the startup upgrade and respects shutdown=%s before launching (https://github.com/Brevilabs/obsidian-copilot-private/issues/530)",
        async (shutdown) => {
          const upgrade = deferred();
          const beforeBackendStart = jest.fn(() => upgrade.promise);
          const mgr = buildManager({ beforeBackendStart });
          const creating = mgr.createSession();
          await waitFor(() => expect(beforeBackendStart).toHaveBeenCalled());
          expect(mockBackendStart).not.toHaveBeenCalled();
          if (shutdown) await mgr.shutdown();
          upgrade.resolve();
          if (shutdown) await expect(creating).rejects.toThrow("shut down");
          else {
            await creating;
            expect(mockBackendStart).toHaveBeenCalledTimes(1);
          }
        }
      );

      it("keeps a validated running process usable when another installation is selected (https://github.com/Brevilabs/obsidian-copilot-private/issues/531)", async () => {
        const descriptor = buildDescriptor();
        const mgr = buildManager({ descriptor });
        await mgr.createSession();
        (descriptor.getInstallState as jest.Mock).mockReturnValue({
          kind: "incompatible",
          message: "Update required",
        });
        await expect(mgr.createSession()).resolves.toBeDefined();
        expect(mockBackendStart).toHaveBeenCalledTimes(1);
      });

      it("rejects an unsupported installation before starting its process (https://github.com/Brevilabs/obsidian-copilot-private/issues/531)", async () => {
        const mgr = buildManager({
          descriptor: buildDescriptor({
            getInstallState: jest.fn(() => ({ kind: "incompatible", message: "Update required" })),
          }),
        });
        await expect(mgr.createSession()).rejects.toThrow("Update required");
        expect(mockBackendStart).not.toHaveBeenCalled();
      });

      it("runs a fresh session on the preloader's warm process instead of spawning another", async () => {
        const warmProc = makeMockBackendProcess();
        const descriptor = buildDescriptor();
        const mgr = buildManager({
          descriptor,
          preloader: {
            takeWarm: jest.fn().mockReturnValueOnce({ proc: warmProc }).mockReturnValue(null),
          },
        });

        await mgr.createSession();

        expect(mockBackendStart).not.toHaveBeenCalled();
        expect(descriptor.createBackendProcess).not.toHaveBeenCalled();
        expect(sessionCreateSpy).toHaveBeenCalledTimes(1);
        const opts = sessionCreateSpy.mock.calls[0][0];
        expect(opts.backend).toBe(warmProc);
        expect(opts).not.toHaveProperty("backendSessionId");
      });

      it("waits for an in-flight preload and adopts its process instead of spawning a second one", async () => {
        let preloadSettled = false;
        const preloadGate = deferred();
        const preload = jest.fn(() => preloadGate.promise);
        const takeWarm = jest.fn(() =>
          preloadSettled ? { proc: makeMockBackendProcess() } : null
        );
        const descriptor = buildDescriptor();
        const mgr = buildManager({ descriptor, preloader: { preload, takeWarm } });
        mgr.registerPreload("opencode", preloadGate.promise);

        const sessionPromise = mgr.createSession();
        await flushTimers();

        expect(preload).toHaveBeenCalledWith("opencode");
        expect(descriptor.createBackendProcess).not.toHaveBeenCalled();

        preloadSettled = true;
        preloadGate.resolve();
        await sessionPromise;

        expect(takeWarm).toHaveBeenCalledWith("opencode");
        expect(descriptor.createBackendProcess).not.toHaveBeenCalled();
        expect(mockBackendStart).not.toHaveBeenCalled();
      });

      it("leaves the seed unset when a catalog exists but no explicit default is stored", async () => {
        const mgr = buildManager({
          preloader: { getCachedModelCatalog: jest.fn(() => modelCatalog("catalog-first")) },
        });

        await mgr.createSession();

        expect(sessionCreateSpy).toHaveBeenCalledWith(
          expect.objectContaining({ defaultModelSelection: undefined })
        );
      });

      it("a concurrent create that succeeds does not wipe a sibling create's lastError", async () => {
        const mgr = buildManager();
        sessionCreateSpy
          .mockImplementationOnce((opts) =>
            makeMockSession({
              internalId: opts.internalId,
              backendId: opts.backendId,
              ready: (async () => {
                await Promise.resolve();
                await Promise.resolve();
                throw new Error("boom");
              })(),
            })
          )
          .mockImplementationOnce((opts) =>
            makeMockSession({
              internalId: opts.internalId,
              backendSessionId: "backend-ok",
              backendId: opts.backendId,
            })
          );

        const failingSession = await mgr.createSession();
        const succeedingSession = await mgr.createSession();
        await failingSession.ready.catch(() => undefined);
        await succeedingSession.ready;
        await Promise.resolve();
        for (let i = 0; i < 10; i++) await Promise.resolve();

        expect(mgr.getLastError()).toMatch(/boom/);
      });

      it.each([
        { effort: null, confirmed: "low", expected: "low" },
        { effort: "removed", confirmed: "low", expected: "low" },
        { effort: "high", confirmed: "high", expected: undefined },
        { effort: "removed", confirmed: "high", expected: undefined },
      ])(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/219 repairs saved $effort only when the fallback is confirmed ($confirmed)",
        async ({ effort, confirmed, expected }) => {
          mockSavedDefault({ baseModelId: "opus", effort });
          sessionCreateSpy.mockImplementationOnce((opts) => {
            const session = makeMockSession({
              internalId: opts.internalId,
              backendId: opts.backendId,
            });
            jest.spyOn(session, "getState").mockReturnValue({
              model: {
                current: { baseModelId: "opus", effort: confirmed },
                apply: { kind: "setModel" },
                availableModels: [
                  {
                    baseModelId: "opus",
                    name: "Opus",
                    provider: null,
                    effortOptions: [
                      { value: "high", label: "High" },
                      { value: "low", label: "Low" },
                    ],
                  },
                ],
              },
              mode: null,
            });
            return session;
          });
          const mgr = buildManager({ descriptor: buildApplySelectionDescriptor(jest.fn()) });

          await mgr.createSession();
          for (let i = 0; i < 12; i++) await Promise.resolve();

          expect(readPersistedDefault(setSettingsMock, "opencode")).toEqual(
            expected === undefined ? undefined : { baseModelId: "opus", effort: expected }
          );
        }
      );

      it("wires the project-context update hooks into a project session but not a global one", async () => {
        seedProjects("proj-hooks");
        const mgr = buildManager();

        await mgr.createSession(undefined, "proj-hooks");
        const projectOpts = sessionCreateSpy.mock.calls[0][0];
        expect(typeof projectOpts.getProjectContextUpdates).toBe("function");
        expect(typeof projectOpts.markProjectContextUpdatesDelivered).toBe("function");

        sessionCreateSpy.mockClear();
        await mgr.createSession();
        const globalOpts = sessionCreateSpy.mock.calls[0][0];
        expect(globalOpts.getProjectContextUpdates).toBeUndefined();
        expect(globalOpts.markProjectContextUpdatesDelivered).toBeUndefined();
      });

      it("chimes when a session starts awaiting permission (https://github.com/logancyang/obsidian-copilot/issues/2987)", async () => {
        const mgr = buildManager();
        const session = await mgr.createSession();

        endTurn(session, "awaiting_permission");

        expect(playNotificationSound).toHaveBeenCalledTimes(1);
        expect(session.getNeedsAttention()).toBe(false);
      });

      it(`clears a waiting chat's unread state once the user answers, denies or stops, which each resume its turn, and drops the request from its saved summary (${ISSUE_1063})`, async () => {
        const { mgr, index } = buildIndexedManager();
        const { background } = await leaveBackgroundWaiting(mgr);
        mgr.setActiveSession(background.internalId);
        const handle = getSessionTestHandle(background);
        const saved = untilHistoryChanged(mgr);

        handle.setPendingPermissionCount(0);
        handle.setStatus("running");
        await saved;

        expect(background.getNeedsAttention()).toBe(false);
        const entry = await index.getEntry(background.backendId, background.getBackendSessionId()!);
        expect(entry?.unread).toBeUndefined();
        expect(entry?.reply).toBeUndefined();
      });

      it(`keeps a waiting chat unread when its turn fails before the user answers (${ISSUE_1063})`, async () => {
        const { mgr, index } = buildIndexedManager();
        const { background } = await leaveBackgroundWaiting(mgr);

        getSessionTestHandle(background).setStatus("error");
        await jest.advanceTimersByTimeAsync(2000);

        expect(background.getNeedsAttention()).toBe(true);
        expect(await savedUnread(index, background)).toBe(true);
      });

      it.each([
        ["no Agent Chat is open", "none"],
        ["a modal outside the chat has focus", "outside"],
        ["another workspace leaf has focus", "other-leaf"],
        ["the Obsidian window is unfocused", "unfocused-window"],
      ] as const)(
        "chimes when a turn ends while %s (https://github.com/logancyang/obsidian-copilot/issues/2987)",
        async (_label, focus) => {
          mockAgentChatFocus = focus;
          const mgr = buildManager();
          const session = await mgr.createSession();

          endTurn(session);

          expect(playNotificationSound).toHaveBeenCalledTimes(1);
          expect(playNotificationSound).toHaveBeenCalledWith("piano");
          expect(session.getNeedsAttention()).toBe(false);
        }
      );

      it.each([
        ["the most recent Agent Chat", "inside"],
        ["a sidebar Agent Chat whose leaf is not most recent", "inside-sidebar"],
      ] as const)(
        "stays silent when focus is inside %s (https://github.com/logancyang/obsidian-copilot/issues/2987)",
        async (_label, focus) => {
          mockAgentChatFocus = focus;
          const mgr = buildManager();
          const session = await mgr.createSession();

          endTurn(session);

          expect(playNotificationSound).not.toHaveBeenCalled();
          expect(session.getNeedsAttention()).toBe(false);
        }
      );

      it("stays silent when the focused Agent Chat starts awaiting permission (https://github.com/logancyang/obsidian-copilot/issues/2987)", async () => {
        mockAgentChatFocus = "inside";
        const mgr = buildManager();
        const session = await mgr.createSession();

        endTurn(session, "awaiting_permission");

        expect(playNotificationSound).not.toHaveBeenCalled();
        expect(session.getNeedsAttention()).toBe(false);
      });

      it("chimes and flags a backgrounded session that finishes while the chat is focused (https://github.com/logancyang/obsidian-copilot/issues/2987)", async () => {
        mockAgentChatFocus = "inside";
        const mgr = buildManager();
        const { background } = await createActiveAndBackgroundSessions(mgr);

        endTurn(background);

        expect(playNotificationSound).toHaveBeenCalledWith("piano");
        expect(background.getNeedsAttention()).toBe(true);
      });

      it("stays silent but still flags a backgrounded session when the notification sound setting is off (https://github.com/logancyang/obsidian-copilot/issues/2987)", async () => {
        mockNotificationSound = false;
        const mgr = buildManager();
        const { background } = await createActiveAndBackgroundSessions(mgr);

        endTurn(background);

        expect(playNotificationSound).not.toHaveBeenCalled();
        expect(background.getNeedsAttention()).toBe(true);
      });

      it("neither chimes nor flags a backgrounded session moving from starting to idle (https://github.com/logancyang/obsidian-copilot/issues/2987)", async () => {
        const mgr = buildManager();
        const { background } = await createActiveAndBackgroundSessions(mgr);

        const handle = getSessionTestHandle(background);
        handle.setStatus("starting");
        handle.setStatus("idle");

        expect(playNotificationSound).not.toHaveBeenCalled();
        expect(background.getNeedsAttention()).toBe(false);
      });

      it("autosaves a new chat's turn as a note when autosave is on (https://github.com/logancyang/obsidian-copilot/issues/3225)", async () => {
        const { mgr, saveSession } = savedNoteFixture(true);
        const session = await mgr.createSession();
        const messages = [{ message: "Automatically saved turn" }];
        getSessionTestHandle(session).setMessages(messages, true);
        await jest.advanceTimersByTimeAsync(2000);
        expect(saveSession).toHaveBeenCalledTimes(1);
        expect(saveSession).toHaveBeenCalledWith(
          messages,
          session.backendId,
          expect.objectContaining({ existingPath: undefined })
        );
        await mgr.shutdown();
      });

      it("keeps every chat the user sent a message in open and closes each chat left without one, sparing the shown chat, for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const mgr = buildManager();
        const worked: AgentSession[] = [];
        for (let i = 0; i < 4; i++) worked.push(await createWorkedSession(mgr));
        const browsed: AgentSession[] = [];
        for (let i = 0; i < 10; i++) browsed.push(await mgr.createSession());
        const shown = browsed[browsed.length - 1];

        expect(closedSessions()).toEqual(browsed.slice(0, -1));
        expect(mgr.getActiveSession()).toBe(shown);
        expect(mgr.getSessions()).toEqual(expect.arrayContaining([...worked, shown]));
      });
    });

    describe("startUnlistedSession()", () => {
      const ISSUE_944 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/944";
      const MAYA = Object.freeze({ slug: "maya", prompt: "In this chat you are Maya." });
      const observeSessionEvent = jest.fn();

      it(`starts an asked agent's chat in the asking chat's project folder with the agent's prompt, mode and model, and finds it behind its own tool calls (${ISSUE_944})`, async () => {
        seedProjects("launch");
        const copilotMcpServer = buildCopilotMcpServer();
        const mgr = buildManager({ copilotMcpServer });

        const session = await mgr.startUnlistedSession({
          projectId: "launch",
          seedSelection: { baseModelId: "sonnet", effort: null },
          mode: "auto",
          agent: MAYA,
          observeSessionEvent,
        });

        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({
            cwd: path.join("/vault", "Projects", "launch"),
            projectId: "launch",
            agentSlug: "maya",
            agent: MAYA,
            defaultMode: "auto",
            defaultModelSelection: { baseModelId: "sonnet", effort: null },
            observeSessionEvent,
            mcpServers: [FEEDBACK_CHANNEL],
          })
        );
        expect(copilotMcpServer.connect).toHaveBeenCalledWith(
          session.internalId,
          "opencode",
          expect.any(Function),
          false,
          "maya"
        );
        const findChat = copilotMcpServer.connect.mock.calls[0][2] as FindCallingChat;
        expect(findChat(null)).toBe(session);
      });

      it(`keeps an asked agent's chat out of the tabs, the chat lists and the running chats (${ISSUE_944})`, async () => {
        const mgr = buildManager();
        const listener = jest.fn();
        mgr.subscribe(listener);

        const session = await mgr.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: MAYA,
          observeSessionEvent,
        });
        getSessionTestHandle(session).setStatus("running");

        expect(mgr.getSessions()).toEqual([]);
        expect(mgr.getSessionsForScope(GLOBAL_SCOPE)).toEqual([]);
        expect(mgr.getActiveSession()).toBeNull();
        expect(mgr.getRunningChatIds().size).toBe(0);
        expect(mgr.getSessionByBackendId(session.getBackendSessionId()!)).toBeNull();
        expect(listener).not.toHaveBeenCalled();
      });

      it(`sends no human chat license request for delegated @-mention work (${USAGE_ISSUE})`, async () => {
        mockValidateLicenseKey.mockClear();
        const session = await buildManager().startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: MAYA,
          observeSessionEvent,
        });

        getSessionTestHandle(session).sendPrompt();

        expect(mockValidateLicenseKey).not.toHaveBeenCalled();
        expect(teammateAccess.refresh).not.toHaveBeenCalled();
      });

      it(`never records an asked agent's chat, so Recent chats leaves it out even when the chat index is lost and OpenCode still lists it (${ISSUE_977})`, async () => {
        jest.useFakeTimers();
        const indexStorage = makeIndexStorage();
        const { manager, index } = buildHistoryHarness({ indexStorage });
        const listed = await manager.createSession("opencode");
        const asked = await manager.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: MAYA,
          observeSessionEvent,
        });
        const askedId = asked.getBackendSessionId()!;

        for (const session of [listed, asked]) {
          getSessionTestHandle(session).sendPrompt();
          getSessionTestHandle(session).setMessages([{ message: "Draft the release notes" }], true);
        }
        await jest.advanceTimersByTimeAsync(2000);
        await index.flushOrThrow();

        expect((await index.getEntries()).map((e) => e.sessionId)).toEqual([
          listed.getBackendSessionId(),
        ]);

        const listSessions = jest.fn(async () => ({
          sessions: [
            { sessionId: askedId, cwd: "/vault", title: "Release notes", updatedAt: null },
          ],
        }));
        const afterIndexLost = buildHistoryHarness({ listSessions });
        await afterIndexLost.manager.createSession("opencode");

        expect(await afterIndexLost.manager.getChatHistoryItems()).toEqual([]);
      });

      it(`forgets an asked agent's chat and its Copilot tools when the chat closes (${ISSUE_944})`, async () => {
        const copilotMcpServer = buildCopilotMcpServer();
        const mgr = buildManager({ copilotMcpServer });
        const session = await mgr.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: MAYA,
          observeSessionEvent,
        });

        getSessionTestHandle(session).setStatus("closed");

        expect(mgr.isUnlistedSession(session.internalId)).toBe(false);
        expect(copilotMcpServer.disconnect).toHaveBeenCalledWith(session.internalId);
      });

      it(`stops an asked agent's chat when its agent's process exits (${ISSUE_944})`, async () => {
        const mgr = buildManager();
        await mgr.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: MAYA,
          observeSessionEvent,
        });

        mockBackendExitListeners.forEach((exit) => exit());

        expect(mockSessionCancel).toHaveBeenCalledTimes(1);
        expect(mockSessionDispose).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/945 carries on an asked agent's saved conversation in a chat that stays unlisted", async () => {
        const loadSession = jest.fn(async ({ sessionId }: { sessionId: string }) => ({
          sessionId,
          state: { model: null, mode: null },
        }));
        const mgr = buildManager({
          descriptor: buildDescriptor({
            createBackendProcess: () => ({ ...makeMockBackendProcess(), loadSession }),
          }),
        });

        const session = await mgr.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: MAYA,
          observeSessionEvent,
          resumeSessionId: "maya-earlier",
        });

        expect(loadSession).toHaveBeenCalledWith(
          expect.objectContaining({ sessionId: "maya-earlier", agent: MAYA })
        );
        expect(session.getBackendSessionId()).toBe("maya-earlier");
        expect(sessionCreateSpy).not.toHaveBeenCalled();
        expect(mgr.isUnlistedSession(session.internalId)).toBe(true);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/945 starts a new chat for an asked agent whose saved conversation its agent no longer has", async () => {
        const mgr = buildManager({
          descriptor: buildDescriptor({
            createBackendProcess: () => ({
              ...makeMockBackendProcess(),
              loadSession: jest.fn(async () => {
                throw new Error("Session not found");
              }),
            }),
          }),
        });

        const session = await mgr.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: MAYA,
          observeSessionEvent,
          resumeSessionId: "maya-gone",
        });

        expect(sessionCreateSpy).toHaveBeenCalledTimes(1);
        expect(session.getBackendSessionId()).not.toBe("maya-gone");
      });

      it(`closes the chat it started when the chat fails to start, and passes the failure on (${ISSUE_944})`, async () => {
        const mgr = buildManager();
        sessionCreateSpy.mockImplementationOnce((opts) =>
          Object.assign(
            makeMockSession({ internalId: opts.internalId, backendId: opts.backendId }),
            { ready: Promise.reject(new Error("session/new failed")) }
          )
        );

        await expect(
          mgr.startUnlistedSession({
            projectId: GLOBAL_SCOPE,
            mode: null,
            agent: MAYA,
            observeSessionEvent,
          })
        ).rejects.toThrow("session/new failed");
        expect(mockSessionDispose).toHaveBeenCalledTimes(1);
      });
    });

    describe("findCallingChat()", () => {
      it("https://github.com/logancyang/obsidian-copilot/issues/4688 finds the chat whose backend session the agent stamped on a call, in the vault root or a project folder", async () => {
        seedProjects("proj-call");
        const mgr = buildManager();
        const rootChat = await mgr.createSession();
        const projectChat = await mgr.createSession(undefined, "proj-call");

        expect(rootChat.cwd).not.toBe(projectChat.cwd);
        expect(mgr.findCallingChat("opencode", rootChat.getBackendSessionId())).toBe(rootChat);
        expect(mgr.findCallingChat("opencode", projectChat.getBackendSessionId())).toBe(
          projectChat
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/945 finds an asked agent's chat, which no list shows, as the caller", async () => {
        const mgr = buildManager();
        const asked = await mgr.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: { slug: "maya", prompt: "Maya" },
          observeSessionEvent: jest.fn(),
        });

        expect(mgr.findCallingChat("opencode", asked.getBackendSessionId())).toBe(asked);
      });

      it.each([
        ["carries no caller session", "opencode", null],
        ["names a session no chat runs", "opencode", "backend-elsewhere"],
        ["names a chat's session on another backend", "codex", undefined],
      ])(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/672 finds no chat when a call %s",
        async (_label, backendId, callerSessionId) => {
          const mgr = buildManager();
          const chat = await mgr.createSession();

          expect(
            mgr.findCallingChat(
              backendId,
              callerSessionId === undefined ? chat.getBackendSessionId() : callerSessionId
            )
          ).toBeNull();
        }
      );
    });

    describe("isUnlistedSession()", () => {
      it("names an asked agent's chat as unlisted from before it starts and never a chat the user sees (https://github.com/Brevilabs/obsidian-copilot-private/issues/944)", async () => {
        const copilotMcpServer = buildCopilotMcpServer();
        const mgr = buildManager({ copilotMcpServer });
        const unlistedWhenConnected: boolean[] = [];
        copilotMcpServer.connect.mockImplementation(async (sessionKey: string) => {
          unlistedWhenConnected.push(mgr.isUnlistedSession(sessionKey));
          return FEEDBACK_CHANNEL;
        });

        const listed = await mgr.createSession();
        await mgr.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: { slug: "maya", prompt: "Maya" },
          observeSessionEvent: jest.fn(),
        });

        expect(unlistedWhenConnected).toEqual([false, true]);
        expect(mgr.isUnlistedSession(listed.internalId)).toBe(false);
      });
    });

    describe("createGlobalSessionWithDraft()", () => {
      it("writes the unsent text into the new chat's own draft for https://github.com/Brevilabs/obsidian-copilot-private/issues/166", async () => {
        const mgr = buildManager();

        const session = await mgr.createGlobalSessionWithDraft("Review this repair");

        expect(mgr.getActiveSession()).toBe(session);
        expect(mgr.drafts.get(session.chatInputId)?.input).toBe("Review this repair");
      });

      it("switches directly to the requested scope without spawning an extra blank session for https://github.com/Brevilabs/obsidian-copilot-private/issues/166", async () => {
        const projectId = "project-with-no-global-session";
        seedProjects(projectId);
        const mgr = buildManager();
        await mgr.createSession(undefined, projectId);

        const session = await mgr.createGlobalSessionWithDraft("Review this repair");

        expect(mgr.getSessions()).toHaveLength(2);
        expect(
          mgr.getSessions().filter((candidate) => candidate.projectId === GLOBAL_SCOPE)
        ).toEqual([session]);
        expect(mgr.getActiveSession()).toBe(session);
      });

      it("drops the drafted text when its session closes for https://github.com/Brevilabs/obsidian-copilot-private/issues/166", async () => {
        const mgr = buildManager();
        const session = await mgr.createGlobalSessionWithDraft("Review this repair");

        await mgr.closeSession(session.internalId);

        expect(mgr.drafts.get(session.chatInputId)).toBeUndefined();
      });

      it("leaves no draft behind when session creation fails for https://github.com/Brevilabs/obsidian-copilot-private/issues/166", async () => {
        const projectId = "project-before-failed-draft";
        seedProjects(projectId);
        const mgr = buildManager();
        await mgr.startNewProjectChat(projectId);
        const previousSession = mgr.getActiveSession();
        expect(previousSession).not.toBeNull();
        let failedChatInputId: string | undefined;
        sessionCreateSpy.mockImplementationOnce((opts) => {
          failedChatInputId = opts.chatInputId;
          throw new Error("session creation failed");
        });

        await expect(mgr.createGlobalSessionWithDraft("Review this repair")).rejects.toThrow(
          "session creation failed"
        );

        expect(failedChatInputId).toBeDefined();
        expect(mgr.drafts.get(failedChatInputId as string)).toBeUndefined();
        expect(mgr.getActiveSession()).toBe(previousSession);
      });

      it("does not roll back across newer ABA scope navigation for https://github.com/Brevilabs/obsidian-copilot-private/issues/166", async () => {
        seedProjects("project-a", "project-b");
        const mgr = buildManager();
        const globalSession = await createWorkedSession(mgr, undefined, GLOBAL_SCOPE);
        const projectBSession = await createWorkedSession(mgr, undefined, "project-b");
        const projectASession = await createWorkedSession(mgr, undefined, "project-a");
        mgr.setActiveSession(projectASession.internalId);

        let releaseInstructionEnsure: (() => void) | undefined;
        ensureAgentsFileForDiscoverySpy.mockImplementationOnce(
          () =>
            new Promise<void>((resolve) => {
              releaseInstructionEnsure = resolve;
            })
        );
        sessionCreateSpy.mockImplementationOnce(() => {
          throw new Error("session creation failed");
        });

        const pendingDraft = mgr.createGlobalSessionWithDraft("Review this repair");
        await waitFor(() => expect(releaseInstructionEnsure).toBeDefined());
        mgr.setActiveSession(projectBSession.internalId);
        mgr.setActiveSession(globalSession.internalId);
        releaseInstructionEnsure?.();

        await expect(pendingDraft).rejects.toThrow("session creation failed");
        expect(mgr.getActiveProjectId()).toBe(GLOBAL_SCOPE);
        expect(mgr.getActiveSession()).toBe(globalSession);
      });
    });

    describe("addContextNoteToActiveChat()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 attaches the note to the active chat's draft", async () => {
        const mgr = buildManager();
        const session = await mgr.createSession();
        const note = mockTFile({ path: "Research.md" });

        await mgr.addContextNoteToActiveChat(note);

        expect(mgr.drafts.get(session.chatInputId)?.contextNotes).toEqual([note]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 starts the first chat when none exists so the note has a draft to land in", async () => {
        const mgr = buildManager();
        const note = mockTFile({ path: "Research.md" });

        await mgr.addContextNoteToActiveChat(note);

        const session = mgr.getActiveSession();
        expect(mgr.getSessions()).toEqual([session]);
        expect(mgr.drafts.get(session!.chatInputId)?.contextNotes).toEqual([note]);
      });
    });

    describe("addQuotesToActiveChat()", () => {
      const quote = (id: string, content: string) => ({
        id,
        sourceType: "note" as const,
        quoted: true as const,
        content,
        noteTitle: "Research",
        notePath: "Research.md",
        startLine: 1,
        endLine: 1,
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 appends the quotes, in order, after the quotes already in the active chat's draft", async () => {
        const mgr = buildManager();
        const session = await mgr.createSession();
        await mgr.addQuotesToActiveChat([quote("q1", "First")]);

        await mgr.addQuotesToActiveChat([quote("q2", "Second"), quote("q3", "Third")]);

        expect(mgr.drafts.get(session.chatInputId)?.quotes.map((q) => q.id)).toEqual([
          "q1",
          "q2",
          "q3",
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 starts the first chat when none exists so the quotes have a draft to land in", async () => {
        const mgr = buildManager();

        await mgr.addQuotesToActiveChat([quote("q1", "First")]);

        const session = mgr.getActiveSession();
        expect(mgr.getSessions()).toEqual([session]);
        expect(mgr.drafts.get(session!.chatInputId)?.quotes).toEqual([quote("q1", "First")]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 keeps the quotes for the chat the user starts next when no chat can start yet, as on a first run before any agent is picked", async () => {
        const mgr = buildManager();
        sessionCreateSpy.mockImplementationOnce(() => {
          throw new Error("no agent picked");
        });

        await expect(mgr.addQuotesToActiveChat([quote("q1", "First")])).resolves.toBeUndefined();
        expect(mgr.getSessions()).toEqual([]);

        const started = await mgr.getOrCreateActiveSession();

        expect(mgr.drafts.get(started.chatInputId)?.quotes).toEqual([quote("q1", "First")]);
      });
    });

    describe("editQuote()", () => {
      const quote = (id: string, content: string) => ({
        id,
        sourceType: "note" as const,
        quoted: true as const,
        content,
        noteTitle: "Research",
        notePath: "Research.md",
        startLine: 1,
        endLine: 1,
      });

      it("writes the edit onto the quote in the chat draft that holds it and leaves the other quotes alone", async () => {
        const mgr = buildManager();
        const session = await mgr.createSession();
        await mgr.addQuotesToActiveChat([quote("q1", "First"), quote("q2", "Second")]);

        mgr.editQuote("q2", (q) => ({ ...q, comment: "Move this to Tuesday" }));

        expect(mgr.drafts.get(session.chatInputId)?.quotes).toEqual([
          quote("q1", "First"),
          { ...quote("q2", "Second"), comment: "Move this to Tuesday" },
        ]);
      });

      it("removes the quote when the edit returns null", async () => {
        const mgr = buildManager();
        const session = await mgr.createSession();
        await mgr.addQuotesToActiveChat([quote("q1", "First"), quote("q2", "Second")]);

        mgr.editQuote("q1", () => null);

        expect(mgr.drafts.get(session.chatInputId)?.quotes).toEqual([quote("q2", "Second")]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 edits a quote held for the next chat, so a comment written before any agent is picked lands with the quote when the chat starts", async () => {
        const mgr = buildManager();
        sessionCreateSpy.mockImplementationOnce(() => {
          throw new Error("no agent picked");
        });
        await mgr.addQuotesToActiveChat([quote("q1", "First")]);

        mgr.editQuote("q1", (q) => ({ ...q, comment: "Check with finance" }));
        const started = await mgr.getOrCreateActiveSession();

        expect(mgr.drafts.get(started.chatInputId)?.quotes).toEqual([
          { ...quote("q1", "First"), comment: "Check with finance" },
        ]);
      });
    });

    describe("getOrCreateActiveSession()", () => {
      it("returns the existing active session on subsequent calls", async () => {
        const mgr = buildManager();
        const a = await mgr.getOrCreateActiveSession();
        const again = await mgr.getOrCreateActiveSession();
        expect(again).toBe(a);
        expect(sessionCreateSpy).toHaveBeenCalledTimes(1);
      });

      it("dedupes concurrent auto-spawn callers into a single session", async () => {
        const mgr = buildManager();
        const [a, b] = await Promise.all([
          mgr.getOrCreateActiveSession(),
          mgr.getOrCreateActiveSession(),
        ]);
        expect(a).toBe(b);
        expect(sessionCreateSpy).toHaveBeenCalledTimes(1);
        expect(mgr.getSessions()).toHaveLength(1);
      });
    });

    describe("setActiveSession()", () => {
      it("moves the active pointer to the given id", async () => {
        const mgr = buildManager();
        const a = await createWorkedSession(mgr);
        const b = await createWorkedSession(mgr);
        expect(mgr.getActiveSession()).toBe(b);
        mgr.setActiveSession(a.internalId);
        expect(mgr.getActiveSession()).toBe(a);
      });

      it("is a silent no-op on unknown id", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        expect(() => mgr.setActiveSession("nope")).not.toThrow();
        expect(mgr.getActiveSession()).toBe(a);
      });

      it(`clears the chat's saved unread state (${ISSUE_1059})`, async () => {
        const { mgr, index } = buildIndexedManager();
        const { background } = await finishBackgroundReply(mgr);
        expect(await savedUnread(index, background)).toBe(true);
        const cleared = untilHistoryChanged(mgr);

        mgr.setActiveSession(background.internalId);
        await cleared;

        expect(await savedUnread(index, background)).toBeUndefined();
      });

      it(`keeps a chat waiting on the user unread after the user opens it and leaves (${ISSUE_1063})`, async () => {
        const { mgr, index } = buildIndexedManager();
        const { active, background } = await leaveBackgroundWaiting(mgr);

        mgr.setActiveSession(background.internalId);
        mgr.setActiveSession(active.internalId);
        await jest.advanceTimersByTimeAsync(2000);

        expect(background.getNeedsAttention()).toBe(true);
        expect(await savedUnread(index, background)).toBe(true);
      });

      it(`saves a reply as read when the user opens its chat while the reply is still being saved (${ISSUE_1059})`, async () => {
        const { mgr, index } = buildIndexedManager();
        const { background } = await createActiveAndBackgroundSessions(mgr);
        getSessionTestHandle(background).setMessages([{ message: "The budget is $8k." }], true);

        endTurn(background);
        mgr.setActiveSession(background.internalId);
        await jest.advanceTimersByTimeAsync(2000);

        const saved = await index.getEntry(background.backendId, background.getBackendSessionId()!);
        expect(saved?.reply).toMatchObject({ kind: "reply", text: "The budget is $8k." });
        expect(saved?.unread).toBeUndefined();
      });

      it("re-attaches a chat left in the background by New chat when it is surfaced", async () => {
        seedProjects("proj-detach");
        const mgr = buildManager();
        const old = await startProjectConversation(mgr, "proj-detach");
        await mgr.startNewChatInPlace(old.internalId);
        expect(mgr.getSessionsForScope("proj-detach")).not.toContain(old);

        mgr.setActiveSession(old.internalId);

        expect(mgr.getSessionsForScope("proj-detach")).toContain(old);
        expect(mgr.getActiveSession()).toBe(old);
      });

      it.each([
        ["a new chat", (_s: AgentSession) => {}],
        [
          "a chat reopened from history and only read",
          (s: AgentSession) => getSessionTestHandle(s).setHasUserVisibleMessages(true),
        ],
      ])(
        "closes %s once another chat is shown before a message was sent in it for https://github.com/Brevilabs/obsidian-copilot-private/issues/812",
        async (_label, prepare) => {
          const mgr = buildManager();
          const next = await createWorkedSession(mgr);
          const left = await mgr.createSession();
          prepare(left);
          const closed = untilClosed(mgr, left);

          mgr.setActiveSession(next.internalId);
          await closed;

          expect(closedSessions()).toEqual([left]);
          expect(mgr.getActiveSession()).toBe(next);
        }
      );

      it.each([
        ["is idle", (_s: AgentSession) => {}],
        ["is responding", (s: AgentSession) => getSessionTestHandle(s).setStatus("running")],
        [
          "waits on the user's permission",
          (s: AgentSession) => getSessionTestHandle(s).setStatus("awaiting_permission"),
        ],
        ["finished with a result the user has not seen", (s: AgentSession) => endTurn(s)],
      ])(
        "keeps a chat the user sent a message in open after it is left while it %s for https://github.com/Brevilabs/obsidian-copilot-private/issues/812",
        async (_label, background) => {
          const mgr = buildManager();
          const second = await createWorkedSession(mgr);
          const third = await createWorkedSession(mgr);
          const worked = await createWorkedSession(mgr);

          mgr.setActiveSession(second.internalId);
          background(worked);
          mgr.setActiveSession(third.internalId);

          expect(closedSessions()).not.toContain(worked);
          expect(mgr.getOpenChatIds()).toContain(nativeIdOf(worked));
        }
      );

      it("shows a chat that finished in the background after being left as live with an unseen result for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const mgr = buildManager();
        const other = await createWorkedSession(mgr);
        const worked = await createWorkedSession(mgr);
        mgr.setActiveSession(other.internalId);

        endTurn(worked);

        expect(mgr.getOpenChatIds()).toContain(nativeIdOf(worked));
        expect(mgr.getAttentionChatIds()).toContain(nativeIdOf(worked));
      });

      it("ignores a chat whose session is still closing after it was left without a sent message for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const mgr = buildManager();
        const worked = await createWorkedSession(mgr);
        const left = await mgr.createSession();
        const closed = untilClosed(mgr, left);

        mgr.setActiveSession(worked.internalId);
        mgr.setActiveSession(left.internalId);
        await closed;

        expect(mgr.getActiveSession()).toBe(worked);
      });

      it("shuts down a background chat once it has sat idle for the idle timeout, and no sooner, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1121", async () => {
        jest.useFakeTimers();
        const mgr = buildManager();
        const left = await createWorkedSession(mgr);
        const shown = await createWorkedSession(mgr);

        await jest.advanceTimersByTimeAsync(IDLE_SESSION_SHUTDOWN_MS - 1);
        expect(mgr.getOpenChatIds()).toContain(nativeIdOf(left));

        const closed = untilClosed(mgr, left);
        await jest.advanceTimersByTimeAsync(1);
        await closed;

        expect(closedSessions()).toEqual([left]);
        expect(mgr.getOpenChatIds()).not.toContain(nativeIdOf(left));
        expect(mgr.getSessions()).toEqual([shown]);
        expect(mgr.getActiveSession()).toBe(shown);
      });

      it("restarts a chat's idle clock when the user shows it again, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1121", async () => {
        jest.useFakeTimers();
        const mgr = buildManager();
        const left = await createWorkedSession(mgr);
        const other = await createWorkedSession(mgr);
        await jest.advanceTimersByTimeAsync(IDLE_SESSION_SHUTDOWN_MS - 1000);

        mgr.setActiveSession(left.internalId);
        mgr.setActiveSession(other.internalId);
        await jest.advanceTimersByTimeAsync(IDLE_SESSION_SHUTDOWN_MS - 1000);

        expect(closedSessions()).toEqual([]);
        expect(mgr.getOpenChatIds()).toContain(nativeIdOf(left));
      });

      it.each([
        ["is responding", (s: AgentSession) => getSessionTestHandle(s).setStatus("running")],
        [
          "waits on the user's permission",
          (s: AgentSession) => getSessionTestHandle(s).setStatus("awaiting_permission"),
        ],
        [
          "waits on a background subagent",
          (s: AgentSession) => getSessionTestHandle(s).setTaskStatuses(["running"]),
        ],
        ["holds a result the user has not seen", (s: AgentSession) => endTurn(s)],
        [
          "holds unsent input",
          (s: AgentSession, mgr: AgentSessionManager) =>
            mgr.drafts.update(s.chatInputId, (draft) => ({ ...draft, input: "unsent question" })),
        ],
      ])(
        "keeps a background chat loaded past the idle timeout while it %s for https://github.com/Brevilabs/obsidian-copilot-private/issues/1121",
        async (_label, background) => {
          jest.useFakeTimers();
          const mgr = buildManager();
          const worked = await createWorkedSession(mgr);
          await createWorkedSession(mgr);

          background(worked, mgr);
          await jest.advanceTimersByTimeAsync(2 * IDLE_SESSION_SHUTDOWN_MS);

          expect(closedSessions()).toEqual([]);
          expect(mgr.getOpenChatIds()).toContain(nativeIdOf(worked));
        }
      );
    });

    describe("closeSession()", () => {
      it("removes the session from the pool and cancels + disposes it", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        await mgr.closeSession(a.internalId);
        expect(mgr.getSessions()).toEqual([]);
        expect(mgr.getActiveSession()).toBeNull();
        expect(mockSessionCancel).toHaveBeenCalled();
        expect(mockSessionDispose).toHaveBeenCalled();
      });

      it(`clears the saved unread state of the chat it selects in place of the closed one (${ISSUE_1059})`, async () => {
        const { mgr, index } = buildIndexedManager();
        const { active, background } = await finishBackgroundReply(mgr);
        const cleared = untilHistoryChanged(mgr);

        await mgr.closeSession(active.internalId);
        await cleared;

        expect(mgr.getActiveSession()).toBe(background);
        expect(background.getNeedsAttention()).toBe(false);
        expect(await savedUnread(index, background)).toBeUndefined();
      });

      it("revokes the closed session's feedback server token", async () => {
        const copilotMcpServer = buildCopilotMcpServer();
        const mgr = buildManager({ copilotMcpServer });
        const a = await mgr.createSession();

        await mgr.closeSession(a.internalId);

        expect(copilotMcpServer.disconnect).toHaveBeenCalledWith(a.internalId);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 releases the dropped chat's backend session, so reopening it from history starts one with a live feedback token", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        const proc = mgr.getBackendProcess(a.backendId)!;

        await mgr.closeSession(a.internalId);

        expect(proc.closeSession).toHaveBeenCalledWith({ sessionId: a.getBackendSessionId() });
      });

      it("runs a held Reload once the idle chat whose subagent held it is closed, since nothing on that chat can change status again (https://github.com/Brevilabs/obsidian-copilot-private/issues/175)", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        getSessionTestHandle(a).setTaskStatuses(["running"]);
        await mgr.noteSpawnConfigChanged("opencode", "skills changed");
        await mgr.applyHeldConfigChange("opencode");
        expect(mockBackendShutdown).not.toHaveBeenCalled();

        const shutDown = new Promise<void>((resolve) =>
          mockBackendShutdown.mockImplementationOnce(async () => {
            resolve();
            return undefined;
          })
        );
        await mgr.closeSession(a.internalId, { releaseBackend: true });
        await shutDown;

        expect(mgr.hasHeldConfigChange("opencode")).toBe(false);
        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 still closes the chat when the backend cannot release its session", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        const proc = mgr.getBackendProcess(a.backendId)!;
        jest.mocked(proc.closeSession!).mockRejectedValueOnce(new Error("session/close timed out"));

        await mgr.closeSession(a.internalId);

        expect(mgr.getSessions()).toEqual([]);
        expect(mockSessionDispose).toHaveBeenCalled();
      });

      it("when the active session is closed, picks the right neighbor as active", async () => {
        const mgr = buildManager();
        const a = await createWorkedSession(mgr);
        const b = await createWorkedSession(mgr);
        const c = await createWorkedSession(mgr);
        mgr.setActiveSession(b.internalId);
        await mgr.closeSession(b.internalId);
        expect(mgr.getActiveSession()).toBe(c);
        expect(mgr.getSessions()).toEqual([a, c]);
      });

      it("when the rightmost active session is closed, falls back to the new last", async () => {
        const mgr = buildManager();
        const a = await createWorkedSession(mgr);
        const b = await createWorkedSession(mgr);
        expect(mgr.getActiveSession()).toBe(b);
        await mgr.closeSession(b.internalId);
        expect(mgr.getActiveSession()).toBe(a);
      });

      it("closing a non-active session leaves the active pointer alone", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        const b = await mgr.createSession();
        await mgr.closeSession(a.internalId);
        expect(mgr.getActiveSession()).toBe(b);
        expect(mgr.getSessions()).toEqual([b]);
      });

      it("is a no-op for unknown ids", async () => {
        const mgr = buildManager();
        await mgr.closeSession("does-not-exist");
        expect(mgr.getSessions()).toEqual([]);
      });

      it("picks a visible neighbor, never a chat left in the background by New chat", async () => {
        seedProjects("proj-detach");
        const mgr = buildManager();
        const old = await startProjectConversation(mgr, "proj-detach");
        await mgr.startNewChatInPlace(old.internalId);
        const fresh = mgr.getActiveSession()!;

        await mgr.closeSession(fresh.internalId);

        expect(mgr.getActiveSession()).not.toBe(old);
      });

      it("never writes an unsaved chat with autosave off for https://github.com/logancyang/obsidian-copilot/issues/3225", async () => {
        const { mgr, saveSession } = savedNoteFixture();
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "Unsaved turn" }], true);
        await jest.advanceTimersByTimeAsync(2000);
        await mgr.closeSession(session.internalId);
        expect(saveSession).not.toHaveBeenCalled();
        await mgr.shutdown();
      });

      it("close waits for the sidecar write the drain's final flush queued, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        let releaseHeld!: (ok: boolean) => void;
        // Deferred signals ordered with the work by construction (STYLE_GUIDE Async
        // ordering): started fires when the held write begins, the event log records
        // settle and close-done, and the log proves close finishes only after the
        // write lands.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        let markStarted!: () => void;
        const started = new Promise<void>((resolve) => (markStarted = resolve));
        const events: string[] = [];
        persistence.writeTaskSidecar.mockImplementation(() => {
          events.push("write-started");
          markStarted();
          return new Promise<boolean>((resolve) => {
            releaseHeld = (ok) => {
              events.push("write-settled");
              resolve(ok);
            };
          });
        });
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        // The task change arms the debounce timer; closing before it fires takes drain's
        // timer branch, whose own flush queues the sidecar write.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        getSessionTestHandle(session).setTaskState(savedState());
        let closed = false;
        const closing = mgr.closeSession(session.internalId).then(() => {
          closed = true;
          events.push("close-done");
        });
        await started;

        expect(persistence.writeTaskSidecar).toHaveBeenCalledTimes(1);
        // The write has begun and is held. Close cannot have resolved: it awaits this
        // chain, and the chain cannot settle while the write is held. closed === false
        // at this point is therefore not vacuous.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        expect(closed).toBe(false);
        releaseHeld(true);
        await closing;
        expect(closed).toBe(true);
        expect(events).toEqual(["write-started", "write-settled", "close-done"]);
      });

      it("close waits for an in-flight task file capture before it ends the session, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr } = sidecarSaveFixture();
        const session = await mgr.createSession();
        // The capture is held from the start, the way a vault read held across a close
        // would be: close cannot resolve while the drain waits for it.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        const handle = getSessionTestHandle(session);
        const release = handle.holdTaskFileCaptures();
        const drainEntered = handle.whenTaskFileCapturesDrainEntered();
        let closed = false;
        const closing = mgr.closeSession(session.internalId).then(() => {
          closed = true;
        });
        // Deferred signals ordered with the work by construction (STYLE_GUIDE Async
        // ordering): the close chain enters the capture drain, or it completes without
        // ever consulting it; the race names which happened, with no tick bound.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        const outcome = await Promise.race([
          drainEntered.then(() => "drain-entered"),
          closing.then(() => "closed-early"),
        ]);
        expect(outcome).toBe("drain-entered");
        // The drain is entered and held: the close chain cannot pass it, so close has
        // not resolved and the session is not disposed.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        expect(closed).toBe(false);
        expect(mockSessionDispose).not.toHaveBeenCalled();
        release();
        await closing;
        expect(closed).toBe(true);
        await mgr.shutdown();
      });

      it("close waits for the save a debounce timer chained while the drain waited, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        const session = await mgr.createSession();
        // Deferred signals ordered with the work by construction (STYLE_GUIDE Async
        // ordering): each hold fires a started signal when the write begins, and the
        // event log records every settle and close-done. A zero-ms fake-timer advance
        // turns the whole microtask queue (the async advance defers through a real
        // macrotask, and microtasks run to exhaustion before it), so no wait is sized
        // to a hop count.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        let markSidecarStarted!: () => void;
        const sidecarStarted = new Promise<void>((resolve) => (markSidecarStarted = resolve));
        let markNoteStarted!: () => void;
        const noteStarted = new Promise<void>((resolve) => (markNoteStarted = resolve));
        const events: string[] = [];
        let releaseSidecar!: (ok: boolean) => void;
        let releaseNote!: () => void;
        let noteCalls = 0;
        let sidecarCalls = 0;
        persistence.saveSession.mockImplementation(() => {
          noteCalls++;
          if (noteCalls === 1) return Promise.resolve({ path: "chats/agent__saved.md" });
          events.push("note2-started");
          markNoteStarted();
          return new Promise<{ path: string }>((resolve) => {
            releaseNote = () => {
              events.push("note2-settled");
              resolve({ path: "chats/agent__saved.md" });
            };
          });
        });
        persistence.writeTaskSidecar.mockImplementation((_notePath: string, _json: string) => {
          sidecarCalls++;
          if (sidecarCalls === 1) {
            events.push("sidecar1-started");
            markSidecarStarted();
            return new Promise<boolean>((resolve) => {
              releaseSidecar = (ok: boolean) => {
                events.push("sidecar1-settled");
                resolve(ok);
              };
            });
          }
          events.push("sidecar2-started");
          return Promise.resolve(true);
        });
        // Arm the task store before the first save fires, so the save takes the sidecar
        // write branch the hold is on; an empty store would take the delete branch.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        getSessionTestHandle(session).setTaskState(savedState());
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        // The debounce fires: save one writes the note and queues sidecar one, which
        // the hold keeps in flight.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await jest.advanceTimersByTimeAsync(2000);
        await sidecarStarted;
        let closed = false;
        const closing = mgr.closeSession(session.internalId).then(() => {
          closed = true;
          events.push("close-done");
        });
        // One zero-ms turn: the drain reaches its park on the held sidecar write, past
        // its timer check.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await jest.advanceTimersByTimeAsync(0);
        // The task change now arms a debounce timer; when it fires it chains a second
        // save onto the tail, whose note write the hold keeps in flight. A drain that
        // returned from its park here would close the chat mid-write; the pass loop
        // sees the appended tail and waits for it.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        getSessionTestHandle(session).setTaskState(savedState());
        await jest.advanceTimersByTimeAsync(2000);
        await noteStarted;
        // Release the sidecar the drain parked on, then turn the queue: a single-pass
        // drain returns here and closes the chat while the chained note save is still
        // in flight, which the assertion below fails; the pass loop runs another pass
        // and parks on that save, so close is still pending.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        releaseSidecar(true);
        await jest.advanceTimersByTimeAsync(0);
        expect(closed).toBe(false);
        releaseNote();
        await closing;
        expect(closed).toBe(true);
        expect(mockSessionDispose).toHaveBeenCalledTimes(1);
        expect(events).toEqual([
          "sidecar1-started",
          "note2-started",
          "sidecar1-settled",
          "note2-settled",
          "sidecar2-started",
          "close-done",
        ]);
        await mgr.shutdown();
      });

      it("close runs the save of a debounce timer armed while the drain waited, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        const session = await mgr.createSession();
        // The timer armed while the drain waits is NOT fired before the release: the
        // pass loop must not break while it is armed. The next pass takes the timer
        // branch and runs the save it armed; a drain that broke with the timer armed
        // would close first, and detach would clear the timer with the save never
        // running (the note stays at one save call).
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        let markSidecarStarted!: () => void;
        const sidecarStarted = new Promise<void>((resolve) => (markSidecarStarted = resolve));
        const events: string[] = [];
        let releaseSidecar!: (ok: boolean) => void;
        let sidecarCalls = 0;
        persistence.writeTaskSidecar.mockImplementation((_notePath: string, _json: string) => {
          sidecarCalls++;
          if (sidecarCalls === 1) {
            events.push("sidecar1-started");
            markSidecarStarted();
            return new Promise<boolean>((resolve) => {
              releaseSidecar = (ok: boolean) => {
                events.push("sidecar1-settled");
                resolve(ok);
              };
            });
          }
          events.push("sidecar2-started");
          return Promise.resolve(true);
        });
        getSessionTestHandle(session).setTaskState(savedState());
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        await jest.advanceTimersByTimeAsync(2000);
        await sidecarStarted;
        let closed = false;
        const closing = mgr.closeSession(session.internalId).then(() => {
          closed = true;
          events.push("close-done");
        });
        // One zero-ms turn parks the drain on the held sidecar write, past its timer
        // check; the task change then arms a debounce timer that stays armed.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await jest.advanceTimersByTimeAsync(0);
        getSessionTestHandle(session).setTaskState(savedState());
        releaseSidecar(true);
        await jest.advanceTimersByTimeAsync(0);
        await closing;
        // The pass after the release did not break while the timer was armed: it ran
        // the save the timer armed before closing.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        expect(persistence.saveSession).toHaveBeenCalledTimes(2);
        expect(closed).toBe(true);
        expect(events).toEqual([
          "sidecar1-started",
          "sidecar1-settled",
          "sidecar2-started",
          "close-done",
        ]);
        expect(mockSessionDispose).toHaveBeenCalledTimes(1);
        await mgr.shutdown();
      });
    });

    describe("replaceSessionInPlace()", () => {
      async function flushBackgroundClose(): Promise<void> {
        for (let i = 0; i < 5; i++) await Promise.resolve();
      }

      it("inserts the replacement at the old session's tab-strip index", async () => {
        const mgr = buildManager();
        const a = await createWorkedSession(mgr);
        const b = await createWorkedSession(mgr);
        const c = await createWorkedSession(mgr);
        const replacement = await mgr.replaceSessionInPlace(b.internalId);
        await flushBackgroundClose();
        expect(mgr.getSessionsForScope(GLOBAL_SCOPE)).toEqual([a, replacement, c]);
        expect(mgr.getActiveSession()).toBe(replacement);
      });

      it("keeps the chat's custom agent when the chat moves to another agent backend before its first message", async () => {
        const mgr = buildManager({ otherDescriptors: [buildDescriptor({ id: "claude" })] });
        const chat = await mgr.createSession(
          "opencode",
          GLOBAL_SCOPE,
          undefined,
          undefined,
          "coco"
        );

        const replacement = await mgr.replaceSessionInPlace(chat.internalId, "claude");

        expect(replacement.agentSlug).toBe("coco");
      });

      it("moves a new chat to the custom agent picked on the home, or back to Copilot, in the same tab (https://github.com/Brevilabs/obsidian-copilot-private/issues/588)", async () => {
        const mgr = buildManager();
        const chat = await mgr.createSession("opencode", GLOBAL_SCOPE);

        const coco = await mgr.replaceSessionInPlace(chat.internalId, undefined, {
          agentSlug: "coco",
        });
        const copilot = await mgr.replaceSessionInPlace(coco.internalId, undefined, {
          agentSlug: null,
        });

        expect(coco.agentSlug).toBe("coco");
        expect(coco.chatInputId).toBe(chat.chatInputId);
        expect(copilot.agentSlug).toBeNull();
        expect(copilot.chatInputId).toBe(chat.chatInputId);
        expect(mgr.getActiveSession()).toBe(copilot);
      });

      it(`moves a new chat to the project picked on the home, keeping its input, agent, teammate and model, and shows it there (${ISSUE_1137})`, async () => {
        seedProjects("fall-launch");
        const mgr = buildManager({ otherDescriptors: [buildDescriptor({ id: "claude" })] });
        const chat = await mgr.createSession("claude", GLOBAL_SCOPE, undefined, undefined, "coco");
        const model = { baseModelId: "sonnet", effort: "high" };
        Object.assign(chat, { getState: () => ({ model: { current: model } }) });

        const moved = await mgr.replaceSessionInPlace(chat.internalId, undefined, {
          projectId: "fall-launch",
        });
        await flushBackgroundClose();

        expect(moved.projectId).toBe("fall-launch");
        expect(moved.backendId).toBe("claude");
        expect(moved.agentSlug).toBe("coco");
        expect(moved.chatInputId).toBe(chat.chatInputId);
        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ defaultModelSelection: model })
        );
        expect(mgr.getActiveSession()).toBe(moved);
        expect(mgr.getActiveProjectId()).toBe("fall-launch");
        expect(mgr.getSessions()).toEqual([moved]);
      });

      it(`leaves the new chat in its project when the move to the picked project fails (${ISSUE_1137})`, async () => {
        seedProjects("fall-launch");
        const mgr = buildManager();
        const chat = await mgr.createSession();
        jest.spyOn(mgr, "createSession").mockRejectedValueOnce(new Error("could not start"));

        await expect(
          mgr.replaceSessionInPlace(chat.internalId, undefined, { projectId: "fall-launch" })
        ).rejects.toThrow("could not start");

        expect(mgr.getActiveSession()).toBe(chat);
        expect(mgr.getActiveProjectId()).toBe(GLOBAL_SCOPE);
      });

      it("preserves the leftmost slot when replacing the first tab", async () => {
        const mgr = buildManager();
        const a = await createWorkedSession(mgr);
        const b = await createWorkedSession(mgr);
        mgr.setActiveSession(a.internalId);
        const replacement = await mgr.replaceSessionInPlace(a.internalId);
        await flushBackgroundClose();
        expect(mgr.getSessionsForScope(GLOBAL_SCOPE)).toEqual([replacement, b]);
        expect(mgr.getActiveSession()).toBe(replacement);
      });

      it("keeps the other chat's UI state when the current chat is replaced", async () => {
        const mgr = buildManager();
        const a = await createWorkedSession(mgr);
        const b = await createWorkedSession(mgr);
        const otherState = mgr.getActiveChatUIState();
        mgr.setActiveSession(a.internalId);
        const previous = mgr.getActiveChatUIState();
        await mgr.replaceSessionInPlace(a.internalId);
        await flushBackgroundClose();
        expect(mgr.getActiveChatUIState()).not.toBeNull();
        expect(mgr.getActiveChatUIState()).not.toBe(previous);
        mgr.setActiveSession(b.internalId);
        expect(mgr.getActiveChatUIState()).toBe(otherState);
      });

      it("closes the old session in the background", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        await mgr.replaceSessionInPlace(a.internalId);
        await flushBackgroundClose();
        expect(mockSessionCancel).toHaveBeenCalled();
        expect(mockSessionDispose).toHaveBeenCalled();
        expect(mgr.getSessions().some((s) => s.internalId === a.internalId)).toBe(false);
      });

      it("falls back to plain create when the old id is unknown", async () => {
        const mgr = buildManager();
        const replacement = await mgr.replaceSessionInPlace("does-not-exist");
        expect(mgr.getSessions()).toEqual([replacement]);
        expect(mgr.getActiveSession()).toBe(replacement);
      });

      it("keeps the replaced chat's chat input, so its unsent draft carries over", async () => {
        const mgr = buildManager();
        const source = await mgr.createSession();

        const replacement = await mgr.replaceSessionInPlace(source.internalId);

        expect(replacement.chatInputId).toBe(source.chatInputId);
      });

      it("keeps the last successful replacement when a queued replacement fails", async () => {
        const mgr = buildManager();
        const source = await mgr.createSession();
        const createSession = mgr.createSession.bind(mgr);
        const secondStarted = deferred();
        const secondGate = deferred();
        let replacementCount = 0;
        jest.spyOn(mgr, "createSession").mockImplementation(async (...args) => {
          replacementCount++;
          if (replacementCount === 2) {
            secondStarted.resolve();
            await secondGate.promise;
            throw new Error("replacement failed");
          }
          return createSession(...args);
        });

        const first = mgr.replaceSessionInPlace(source.internalId, "opencode", {
          seedSelection: { baseModelId: "first-model", effort: null },
        });
        const second = mgr.replaceSessionInPlace(source.internalId, "opencode", {
          seedSelection: { baseModelId: "latest-model", effort: "high" },
        });
        const firstReplacement = await first;
        await secondStarted.promise;
        const third = mgr.replaceSessionInPlace(firstReplacement.internalId, "opencode", {
          seedSelection: { baseModelId: "final-model", effort: "low" },
        });
        secondGate.resolve();
        await expect(second).rejects.toThrow("replacement failed");
        const thirdReplacement = await third;
        await flushBackgroundClose();

        expect(thirdReplacement).not.toBe(firstReplacement);
        expect(thirdReplacement.chatInputId).toBe(source.chatInputId);
        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({
            defaultModelSelection: { baseModelId: "final-model", effort: "low" },
          })
        );
        expect(mgr.getSessions()).toEqual([thirdReplacement]);
      });

      it("keeps the replacement of a chat the user sent a message in open once it is left for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const mgr = buildManager();
        const other = await createWorkedSession(mgr);
        const worked = await createWorkedSession(mgr);
        const replaced = untilClosed(mgr, worked);
        const replacement = await mgr.replaceSessionInPlace(worked.internalId);
        await replaced;

        mgr.setActiveSession(other.internalId);

        expect(closedSessions()).toEqual([worked]);
        expect(mgr.getSessions()).toContain(replacement);
      });

      const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/908";
      const codex = { baseModelId: "gpt-6", effort: "medium" };

      async function continuedChat(beforeBackendStart?: ManagerOptions["beforeBackendStart"]) {
        const fixture = chatNoteFixture({ autosave: true });
        const mgr = buildManager({
          app: fixture.app,
          otherDescriptors: [buildDescriptor({ id: "codex" })],
          persistence: fixture.persistence,
          beforeBackendStart,
        });
        const source = await createWorkedSession(mgr);
        source.restoreLabel("Heron chat", "user");
        getSessionTestHandle(source).setMessages([
          {
            id: "u1",
            sender: USER_SENDER,
            message: "The codeword is HERON.",
            timestamp: { epoch: 1_000, display: "2026/11/11 10:00:00", fileName: "" },
            context: { notes: [{ path: "notes/a.md" }] },
          },
          { id: "a1", sender: AI_SENDER, message: "Noted.", timestamp: null },
          { id: "u2", sender: USER_SENDER, message: "Later.", timestamp: null },
        ] as never);
        getSessionTestHandle(source).setHasUserVisibleMessages(true);
        const continued = await mgr.continueChatFrom(source.internalId, "a1");
        const note = mgr.getSessionSourcePath(continued.internalId);
        const noteBefore: SavedNote = JSON.parse(JSON.stringify(fixture.notes.get(note)));
        return { ...fixture, mgr, continued, note, noteBefore };
      }

      it(`${ISSUE} reopens a continued chat's note on the other agent and model in the same tab, with its messages, title and resent history, and points that one note at the new agent`, async () => {
        const { mgr, notes, saveSession, continued, note, noteBefore } = await continuedChat();
        const savesBefore = saveSession.mock.calls.length;
        const tabs = mgr.getSessions();
        const closed = untilClosed(mgr, continued);

        const switched = await mgr.replaceSessionInPlace(continued.internalId, "codex", {
          seedSelection: codex,
        });
        await closed;

        expect(switched.backendId).toBe("codex");
        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ defaultModelSelection: codex })
        );
        expect(mgr.getSessions()).toEqual(tabs.map((s) => (s === continued ? switched : s)));
        expect(mgr.getActiveSession()).toBe(switched);
        expect(switched.store.getDisplayMessages()).toEqual(noteBefore.messages);
        expect(switched.setLabel).toHaveBeenCalledWith("Heron chat");
        expect(switched.resendSavedHistoryOnNextTurn).toHaveBeenCalledTimes(1);
        expect(mgr.getSessionSourcePath(switched.internalId)).toBe(note);
        expect(notes.get(note)).toEqual({
          ...noteBefore,
          backendId: "codex",
          options: { ...noteBefore.options, model: codex },
        });
        expect(notes.size).toBe(2);
        expect(saveSession.mock.calls.length).toBe(savesBefore);
        expect(mgr.isTiedToAgent(switched.internalId)).toBe(false);
      });

      it(`${ISSUE} keeps one note and the same messages through several switches, the note naming the last agent`, async () => {
        const { mgr, notes, continued, note, noteBefore } = await continuedChat();

        const toCodex = await mgr.replaceSessionInPlace(continued.internalId, "codex", {
          seedSelection: codex,
        });
        const back = await mgr.replaceSessionInPlace(toCodex.internalId, "opencode", {
          seedSelection: { baseModelId: "big-pickle", effort: null },
        });

        expect(back.backendId).toBe("opencode");
        expect(back.store.getDisplayMessages()).toEqual(noteBefore.messages);
        expect(notes.size).toBe(2);
        expect(notes.get(note)).toMatchObject({
          backendId: "opencode",
          options: { model: { baseModelId: "big-pickle", effort: null } },
        });
      });

      it.each([
        ["in the same tick as the switch starts", false],
        ["while the other agent is starting", true],
      ])(
        `${ISSUE} keeps a continued chat on the agent that received its first message when it is sent %s, and leaves its note on that agent`,
        async (_when, waitForStart) => {
          const codexStarting = deferred();
          const codexStarted = deferred();
          const { mgr, notes, continued, note, noteBefore } = await continuedChat(async (id) => {
            if (id !== "codex") return;
            codexStarting.resolve();
            await codexStarted.promise;
          });

          const switching = mgr.replaceSessionInPlace(continued.internalId, "codex", {
            seedSelection: codex,
          });
          if (waitForStart) await codexStarting.promise;
          getSessionTestHandle(continued).sendPrompt();
          codexStarted.resolve();
          const result = await switching;

          expect(result).toBe(continued);
          expect(mgr.getActiveSession()).toBe(continued);
          expect(mgr.getSessions().map((s) => s.backendId)).not.toContain("codex");
          expect(closedSessions()).not.toContain(continued);
          expect(notes.get(note)).toEqual(noteBefore);
          expect(mgr.isTiedToAgent(continued.internalId)).toBe(true);
        }
      );

      it(`${ISSUE} records in the note the effort the switched chat settles on and any later effort change, until its first message is sent`, async () => {
        const { mgr, notes, persistence, nextAgentWrite, continued, note } = await continuedChat();
        const switched = await mgr.replaceSessionInPlace(continued.internalId, "codex", {
          seedSelection: { baseModelId: "gpt-6", effort: null },
        });
        const handle = getSessionTestHandle(switched);

        let written = nextAgentWrite();
        handle.setModel({ baseModelId: "gpt-6", effort: "low" });
        await written;
        const settled = notes.get(note)?.options.model;
        written = nextAgentWrite();
        handle.setModel({ baseModelId: "gpt-6", effort: "high" });
        await written;
        const changed = notes.get(note)?.options.model;
        const writesBeforeSend = persistence.setAgent.mock.calls.length;
        handle.sendPrompt();
        handle.setModel({ baseModelId: "gpt-6", effort: "medium" });

        expect(settled).toEqual({ baseModelId: "gpt-6", effort: "low" });
        expect(changed).toEqual({ baseModelId: "gpt-6", effort: "high" });
        expect(notes.get(note)).toMatchObject({
          backendId: "codex",
          options: { model: { baseModelId: "gpt-6", effort: "high" } },
        });
        expect(persistence.setAgent).toHaveBeenCalledTimes(writesBeforeSend);
      });

      it(`${ISSUE} keeps the note's list of chats it continues through a switch and an effort change, and still tells the new agent about the original chat's note`, async () => {
        const { mgr, notes, nextAgentWrite, continued, note, noteBefore } = await continuedChat();
        const switched = await mgr.replaceSessionInPlace(continued.internalId, "codex", {
          seedSelection: codex,
        });

        const written = nextAgentWrite();
        getSessionTestHandle(switched).setModel({ baseModelId: "gpt-6", effort: "high" });
        await written;

        expect(noteBefore.options.continuedFrom).toEqual(["chats/note-1.md"]);
        expect(notes.get(note)?.options).toMatchObject({
          continuedFrom: ["chats/note-1.md"],
          model: { baseModelId: "gpt-6", effort: "high" },
        });
        expect(switched.setContinuedFrom).toHaveBeenCalledWith(["chats/note-1.md"]);
        expect(switched.resendSavedHistoryOnNextTurn).toHaveBeenCalled();
      });

      it(`${ISSUE} completes the switch when pointing the note at the new agent fails, since the chat has already moved`, async () => {
        const { mgr, persistence, continued } = await continuedChat();
        persistence.setAgent.mockRejectedValueOnce(new Error("disk full"));

        const switched = await mgr.replaceSessionInPlace(continued.internalId, "codex", {
          seedSelection: codex,
        });

        expect(switched.backendId).toBe("codex");
        expect(mgr.getActiveSession()).toBe(switched);
      });

      it(`${ISSUE} saves a rename still waiting to be written before the switch, so the note keeps the new title and names the new agent`, async () => {
        const { mgr, notes, continued, note, noteBefore } = await continuedChat();
        continued.restoreLabel("Renamed heron chat", "user");
        getSessionTestHandle(continued).setMessages(noteBefore.messages, true);
        const closed = untilClosed(mgr, continued);

        const switched = await mgr.replaceSessionInPlace(continued.internalId, "codex", {
          seedSelection: codex,
        });
        await closed;

        expect(switched.setLabel).toHaveBeenCalledWith("Renamed heron chat");
        expect(notes.get(note)).toMatchObject({
          backendId: "codex",
          options: { label: "Renamed heron chat", model: codex },
        });
      });

      it(`${ISSUE} saves the switched chat's first message, its session and the carried count into the same note`, async () => {
        const { mgr, notes, continued, note } = await continuedChat();
        const switched = await mgr.replaceSessionInPlace(continued.internalId, "codex", {
          seedSelection: codex,
        });
        const handle = getSessionTestHandle(switched);

        handle.sendPrompt();
        handle.setMessages(
          [...switched.store.getDisplayMessages(), { message: "What was it?" }],
          true
        );
        await jest.advanceTimersByTimeAsync(2000);

        expect(notes.size).toBe(2);
        expect(notes.get(note)).toMatchObject({
          backendId: "codex",
          options: { sessionId: switched.getBackendSessionId(), carriedMessages: 2 },
        });
        expect(mgr.isTiedToAgent(switched.internalId)).toBe(true);
      });
    });

    describe("isTiedToAgent()", () => {
      const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/908";

      it("leaves an empty chat free to move to another agent", async () => {
        const mgr = buildManager();
        const chat = await mgr.createSession();

        expect(mgr.isTiedToAgent(chat.internalId)).toBe(false);
      });

      it("ties a chat with messages to its agent", async () => {
        const mgr = buildManager();
        const chat = await mgr.createSession();
        getSessionTestHandle(chat).setHasUserVisibleMessages(true);

        expect(mgr.isTiedToAgent(chat.internalId)).toBe(true);
      });

      it(`${ISSUE} leaves a chat opened from a note that names no agent session free to move until its first message is sent, and ties it as soon as that message is sent`, async () => {
        const fixture = chatNoteFixture();
        fixture.notes.set("chats/note.md", {
          messages: [{ id: "u1", sender: USER_SENDER, message: "Hi", timestamp: null }] as never,
          backendId: "opencode",
          options: {},
        });
        const mgr = buildManager({ app: fixture.app, persistence: fixture.persistence });
        const chat = await mgr.loadSessionFromHistory(mockTFile({ path: "chats/note.md" }));
        const beforeSend = mgr.isTiedToAgent(chat.internalId);

        getSessionTestHandle(chat).sendPrompt();

        expect(beforeSend).toBe(false);
        expect(mgr.isTiedToAgent(chat.internalId)).toBe(true);
      });

      it(`https://github.com/Brevilabs/obsidian-copilot-private/issues/814 ties a chat opened from a note naming an agent session it cannot resume here, since another computer still can`, async () => {
        const fixture = chatNoteFixture();
        fixture.notes.set("chats/note.md", {
          messages: [{ id: "u1", sender: USER_SENDER, message: "Hi", timestamp: null }] as never,
          backendId: "opencode",
          options: { sessionId: "elsewhere-1" },
        });
        const mgr = buildManager({ app: fixture.app, persistence: fixture.persistence });
        const chat = await mgr.loadSessionFromHistory(mockTFile({ path: "chats/note.md" }));

        expect(chat.getBackendSessionId()).not.toBe("elsewhere-1");
        expect(mgr.isTiedToAgent(chat.internalId)).toBe(true);
      });
    });
    describe("startNewChatInPlace()", () => {
      it("shows the new chat with its own empty input", async () => {
        const mgr = buildManager();
        const previous = await createWorkedSession(mgr);

        const created = await mgr.startNewChatInPlace(previous.internalId);

        expect(created.chatInputId).not.toBe(previous.chatInputId);
        expect(mgr.getActiveSession()).toBe(created);
      });

      it("restores the first unsent message and its project on returning home from a saved chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/1153", async () => {
        seedProjectRecords([{ id: "launch" }]);
        const loadFile = jest.fn().mockResolvedValue({
          backendId: "opencode",
          projectId: GLOBAL_SCOPE,
          messages: [{ message: "Saved chat" }],
        });
        const mgr = buildManager({ persistence: { loadFile } });
        await mgr.startNewProjectChat("launch");
        const draft = mgr.getActiveSession()!;
        mgr.drafts.update(draft.chatInputId, (state) => ({ ...state, input: "Plan the launch" }));
        const saved = await mgr.loadSessionFromHistory(mockTFile({ path: "chat/Saved.md" }));
        expect(mgr.getActiveSession()).toBe(saved);

        const home = await mgr.startNewChatInPlace(saved.internalId, saved.backendId);

        expect(mgr.getActiveSession()).toBe(draft);
        expect(mgr.getActiveProjectId()).toBe("launch");
        expect(mgr.drafts.get(home.chatInputId)?.input).toBe("Plan the launch");
      });

      it("leaves a draft reply in its chat when returning home from another chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/1153", async () => {
        const mgr = buildManager();
        const chat = await createWorkedSession(mgr);
        getSessionTestHandle(chat).setHasUserVisibleMessages(true);
        mgr.drafts.update(chat.chatInputId, (state) => ({ ...state, input: "Revise the plan" }));
        const other = await createWorkedSession(mgr);

        const home = await mgr.startNewChatInPlace(other.internalId);

        expect(home.chatInputId).not.toBe(chat.chatInputId);
        expect(mgr.drafts.get(chat.chatInputId)?.input).toBe("Revise the plan");
      });

      it("updates the manually saved file and drains later turns on New chat with autosave off for https://github.com/logancyang/obsidian-copilot/issues/3225", async () => {
        const { mgr, saveSession } = savedNoteFixture();
        const session = await mgr.createSession();
        const handle = getSessionTestHandle(session);
        const first = [
          { message: "Image question\n\n![](/image.png)" },
          { message: "Image answer" },
        ];
        handle.setMessages(first, true);
        await mgr.saveActiveSession();
        const later = [...first, { message: "Later question" }, { message: "Later answer" }];
        handle.setMessages(later, true);
        await jest.advanceTimersByTimeAsync(2000);
        expect(saveSession).toHaveBeenCalledTimes(2);
        expect(saveSession).toHaveBeenLastCalledWith(
          later,
          session.backendId,
          expect.objectContaining({ existingPath: "chats/saved.md" })
        );
        const final = [...later, { message: "Final question" }, { message: "Final answer" }];
        handle.setMessages(final, true);
        await mgr.startNewChatInPlace(session.internalId);
        await jest.advanceTimersByTimeAsync(0);
        expect(saveSession).toHaveBeenCalledTimes(3);
        expect(saveSession).toHaveBeenLastCalledWith(
          final,
          session.backendId,
          expect.objectContaining({ existingPath: "chats/saved.md" })
        );
        await mgr.shutdown();
      });

      it.each([
        ["is idle", (_s: AgentSession) => {}],
        ["is responding", (s: AgentSession) => getSessionTestHandle(s).setStatus("running")],
      ])(
        "keeps a chat the user sent a message in running when New chat replaces it while it %s for https://github.com/Brevilabs/obsidian-copilot-private/issues/849",
        async (_label, background) => {
          const mgr = buildManager();
          const worked = await createWorkedSession(mgr);
          background(worked);

          const created = await mgr.startNewChatInPlace(worked.internalId);

          expect(closedSessions()).toEqual([]);
          expect(mgr.getSessionsForScope(GLOBAL_SCOPE)).toEqual([created]);
          expect(mgr.getOpenChatIds()).toContain(nativeIdOf(worked));
        }
      );

      it("releases a chat reopened from history and only read when New chat replaces it, for https://github.com/Brevilabs/obsidian-copilot-private/issues/849", async () => {
        const mgr = buildManager();
        const read = await mgr.createSession();
        getSessionTestHandle(read).setHasUserVisibleMessages(true);
        const closed = untilClosed(mgr, read);

        const created = await mgr.startNewChatInPlace(read.internalId);
        await closed;

        expect(closedSessions()).toEqual([read]);
        expect(mgr.getSessionsForScope(GLOBAL_SCOPE)).toEqual([created]);
      });
    });

    describe("continueChatFrom()", () => {
      const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/908";
      const original: AgentChatMessage[] = [
        {
          id: "u1",
          sender: USER_SENDER,
          message: "The codeword is HERON.",
          isVisible: true,
          timestamp: { epoch: 1_000, display: "2026/11/11 10:00:00", fileName: "" },
        },
        {
          id: "a1",
          sender: AI_SENDER,
          message: "It is about birds.",
          isVisible: true,
          timestamp: null,
          parts: [
            {
              kind: "tool_call",
              id: "tc1",
              title: "Read",
              toolKind: "read",
              status: "completed",
              input: { file_path: "notes/a.md" },
            },
            { kind: "text", text: "It is about birds." },
          ],
        },
        {
          id: "u2",
          sender: USER_SENDER,
          message: "Second fact: OTTER.",
          isVisible: true,
          timestamp: null,
        },
        { id: "a2", sender: AI_SENDER, message: "Got it.", isVisible: true, timestamp: null },
      ];

      async function continueFromFirstReply(opts: { autosave?: boolean; agent?: string } = {}) {
        const fixture = chatNoteFixture(opts);
        const mgr = buildManager({ app: fixture.app, persistence: fixture.persistence });
        const source = await mgr.createSession(
          undefined,
          GLOBAL_SCOPE,
          undefined,
          undefined,
          opts.agent
        );
        getSessionTestHandle(source).setMessages(original);
        getSessionTestHandle(source).setHasUserVisibleMessages(true);
        jest.setSystemTime(5_000);
        const continued = await mgr.continueChatFrom(source.internalId, "a1");
        return { ...fixture, mgr, source, continued };
      }

      it(`${ISSUE} saves the original chat to its note even with autosave off, then opens the messages up to the chosen reply as a new chat note in a new tab, leaving the original open and unchanged`, async () => {
        const { mgr, saveSession, notes, source, continued } = await continueFromFirstReply();

        expect(saveSession.mock.calls.map(([messages]) => messages.length)).toEqual([4, 2]);
        expect([...notes.keys()]).toEqual(["chats/note-1.md", "chats/note-2.md"]);
        expect(mgr.getSessionSourcePath(continued.internalId)).toBe("chats/note-2.md");
        expect(source.store.getDisplayMessages()).toBe(original);
        expect(mgr.getSessions()).toEqual([source, continued]);
        expect(mgr.getActiveSession()).toBe(continued);
      });

      it(`${ISSUE} saves the new chat's note with the original's title and project, the chosen messages, no agent session, and its own first-message time so its chat link is its own`, async () => {
        const { saveSession, source } = await continueFromFirstReply();

        const [messages, backendId, options] = saveSession.mock.calls[1];
        expect(messages.map((m) => [m.id, m.timestamp?.epoch ?? null])).toEqual([
          ["u1", 5_000],
          ["a1", null],
        ]);
        expect(backendId).toBe(source.backendId);
        expect(options).toEqual({
          label: source.getLabel(),
          projectId: GLOBAL_SCOPE,
          model: undefined,
          continuedFrom: ["chats/note-1.md"],
          agent: null,
        });
        expect(source.store.getDisplayMessages()[0].timestamp?.epoch).toBe(1_000);
      });

      it(`saves each @ run on the copied messages without its agent's hidden chat, so asking that agent from the new chat starts a conversation of its own instead of sharing the original's (https://github.com/Brevilabs/obsidian-copilot-private/issues/945)`, async () => {
        const run = {
          id: "run-1",
          agent: "maya",
          name: "Maya",
          status: "finished" as const,
          startedAt: 1_000,
        };
        const fixture = chatNoteFixture();
        const mgr = buildManager({ app: fixture.app, persistence: fixture.persistence });
        const source = await mgr.createSession();
        getSessionTestHandle(source).setMessages([
          {
            ...original[0],
            agentMentions: [{ ...run, chat: { backendId: "claude", sessionId: "s1" } }],
          },
          ...original.slice(1),
        ]);

        await mgr.continueChatFrom(source.internalId, "a1");

        const [copied] = fixture.saveSession.mock.calls[1];
        expect(copied[0].agentMentions).toEqual([run]);
      });

      it("continues a custom agent chat as the same agent", async () => {
        const { notes, continued } = await continueFromFirstReply({ agent: "coco" });

        expect(notes.get("chats/note-2.md")?.options.agent).toBe("coco");
        expect(continued.agentSlug).toBe("coco");
      });

      it(`${ISSUE} shows the messages up to the chosen reply as text rows and sends them as history with the first message`, async () => {
        const { continued } = await continueFromFirstReply();

        expect(senderAndText(continued)).toEqual([
          [USER_SENDER, "The codeword is HERON."],
          [AI_SENDER, "It is about birds."],
        ]);
        expect(continued.store.getDisplayMessages()[1].parts).toBeUndefined();
        expect(continued.resendSavedHistoryOnNextTurn).toHaveBeenCalledTimes(1);
        expect(continued.setContinuedFrom).toHaveBeenCalledWith(["chats/note-1.md"]);
      });

      it(`${ISSUE} records the whole line of chats a continued chat comes from when it is continued again, since each of their notes holds later messages`, async () => {
        const { mgr, notes, continued } = await continueFromFirstReply();

        const again = await mgr.continueChatFrom(
          continued.internalId,
          continued.store.getDisplayMessages()[1].id
        );

        expect(
          notes.get(mgr.getSessionSourcePath(again.internalId))!.options.continuedFrom
        ).toEqual(["chats/note-1.md", "chats/note-2.md"]);
        expect(again.setContinuedFrom).toHaveBeenCalledWith(["chats/note-1.md", "chats/note-2.md"]);
      });

      it(`${ISSUE} saves the original chat even when its note looks current, waiting for the save under way and opening nothing when that save fails`, async () => {
        const fixture = chatNoteFixture({ autosave: true });
        const mgr = buildManager({ app: fixture.app, persistence: fixture.persistence });
        const source = await mgr.createSession();
        getSessionTestHandle(source).setMessages(original.slice(0, 2), true);
        await jest.advanceTimersByTimeAsync(2000);
        const failing = deferred<null>();
        fixture.saveSession.mockImplementationOnce(() => failing.promise);
        getSessionTestHandle(source).setMessages(original, true);
        await jest.advanceTimersByTimeAsync(2000);

        const continuing = mgr.continueChatFrom(source.internalId, "a1");
        failing.resolve(null);
        fixture.saveSession.mockResolvedValueOnce(null);

        await expect(continuing).rejects.toThrow();
        expect(mgr.getSessions()).toEqual([source]);
        expect(fixture.notes.size).toBe(1);
      });

      it(`${ISSUE} opens the new chat on the original chat's agent, model and project`, async () => {
        seedProjects(HISTORY_PROJECT_ID);
        const fixture = chatNoteFixture();
        const mgr = buildManager({
          app: fixture.app,
          otherDescriptors: [buildDescriptor({ id: "claude" })],
          persistence: fixture.persistence,
        });
        await mgr.startNewProjectChat(HISTORY_PROJECT_ID);
        const source = await mgr.createSession("claude", HISTORY_PROJECT_ID);
        const model = { baseModelId: "sonnet", effort: "high" };
        Object.assign(source, { getState: () => ({ model: { current: model } }) });
        getSessionTestHandle(source).setMessages(original);
        getSessionTestHandle(source).setHasUserVisibleMessages(true);

        const continued = await mgr.continueChatFrom(source.internalId, "a1");

        expect(continued.backendId).toBe("claude");
        expect(continued.projectId).toBe(HISTORY_PROJECT_ID);
        expect(sessionCreateSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ defaultModelSelection: model })
        );
      });

      it(`${ISSUE} keeps the new chat's note without a session until a message is sent, then saves its session and how many messages were carried`, async () => {
        const { notes, continued } = await continueFromFirstReply({ autosave: true });
        const handle = getSessionTestHandle(continued);
        const beforeSend = { ...notes.get("chats/note-2.md")!.options };

        handle.sendPrompt();
        handle.setMessages([...original.slice(0, 2), { message: "What was it?" }], true);
        await jest.advanceTimersByTimeAsync(2000);

        expect(beforeSend).not.toHaveProperty("sessionId");
        expect(notes.get("chats/note-2.md")!.options).toMatchObject({
          sessionId: continued.getBackendSessionId(),
          carriedMessages: 2,
        });
      });
    });

    describe("subscribe()", () => {
      it("notifies subscribers on session create / close / activate", async () => {
        const mgr = buildManager();
        const listener = jest.fn();
        mgr.subscribe(listener);

        const a = await mgr.createSession();
        const b = await mgr.createSession();
        mgr.setActiveSession(a.internalId);
        await mgr.closeSession(b.internalId);

        expect(listener.mock.calls.length).toBeGreaterThanOrEqual(4);
      });
    });

    describe("shutdown()", () => {
      it("cancels and disposes every session and clears state", async () => {
        const mgr = buildManager();
        await createWorkedSession(mgr);
        await createWorkedSession(mgr);
        expect(mgr.getSessions()).toHaveLength(2);

        await mgr.shutdown();
        expect(mgr.getSessions()).toEqual([]);
        expect(mgr.getActiveSession()).toBeNull();
        expect(mockSessionCancel).toHaveBeenCalledTimes(2);
        expect(mockSessionDispose).toHaveBeenCalledTimes(2);
        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
      });

      it("cancels and disposes the chats of agents asked from other chats (https://github.com/Brevilabs/obsidian-copilot-private/issues/944)", async () => {
        const mgr = buildManager();
        await mgr.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: { slug: "maya", prompt: "Maya" },
          observeSessionEvent: jest.fn(),
        });

        await mgr.shutdown();

        expect(mockSessionCancel).toHaveBeenCalledTimes(1);
        expect(mockSessionDispose).toHaveBeenCalledTimes(1);
      });

      it("closes the feedback server", async () => {
        const copilotMcpServer = buildCopilotMcpServer();
        const mgr = buildManager({ copilotMcpServer });

        await mgr.shutdown();

        expect(copilotMcpServer.dispose).toHaveBeenCalledTimes(1);
      });

      it("stops the chat drafts from following note renames", async () => {
        const mgr = buildManager();
        const dispose = jest.spyOn(mgr.drafts, "dispose");

        await mgr.shutdown();

        expect(dispose).toHaveBeenCalledTimes(1);
      });
    });

    describe("getLastError()", () => {
      it("reports an unexpected backend exit and drops every session", async () => {
        const mgr = buildManager();
        const listener = jest.fn();
        mgr.subscribe(listener);
        await mgr.createSession();
        await mgr.createSession();

        for (const fn of mockBackendExitListeners) fn();

        expect(mgr.getSessions()).toEqual([]);
        expect(mgr.getActiveSession()).toBeNull();
        expect(mgr.getLastError()).toMatch(/stopped unexpectedly/);
        expect(listener).toHaveBeenCalled();
      });
    });

    describe("getOpenChatIds()", () => {
      it("includes idle and running conversations and removes released sessions for https://github.com/Brevilabs/obsidian-copilot-private/issues/429", async () => {
        const mgr = buildManager();
        const empty = mgr.getOpenChatIds();
        expect(mgr.getOpenChatIds()).toBe(empty);
        const idle = await mgr.createSession();
        const running = await mgr.createSession();
        getSessionTestHandle(running).setStatus("running");
        const idleId = nativeIdOf(idle);
        const runningId = nativeIdOf(running);
        expect(mgr.getOpenChatIds()).toEqual(new Set([idleId, runningId]));
        await mgr.closeChatSession(idleId);
        expect(mgr.getOpenChatIds()).toEqual(new Set([runningId]));
      });
    });

    describe("closeChatSession()", () => {
      it.each([
        ["saved note path", false],
        ["stale native id", true],
      ])(
        "closes by %s and retains the saved transcript for https://github.com/Brevilabs/obsidian-copilot-private/issues/429",
        async (_label, useNativeId) => {
          const saved = new Map<string, unknown>();
          const saveSession = jest.fn(async (messages: unknown) => {
            saved.set("chats/research.md", messages);
            return { path: "chats/research.md" };
          });
          const mgr = buildManager({ persistence: { saveSession } });
          const session = await mgr.createSession();
          getSessionTestHandle(session).setMessages([{ message: "Initial answer" }]);
          await mgr.saveActiveSession();
          const nativeId = nativeIdOf(session);
          expect(mgr.getOpenChatIds()).toEqual(new Set([nativeId, "chats/research.md"]));

          await mgr.closeChatSession(useNativeId ? nativeId : "chats/research.md");

          expect(saved.get("chats/research.md")).toEqual([{ message: "Initial answer" }]);
          expect(mgr.getOpenChatIds().size).toBe(0);
          expect(mgr.getSessions()).toEqual([]);
        }
      );

      it("releases only the selected backend session while preserving another active chat for https://github.com/Brevilabs/obsidian-copilot-private/issues/429", async () => {
        const mgr = buildManager();
        const selected = await mgr.createSession();
        const sibling = await mgr.createSession();
        const proc = mgr.getBackendProcess(selected.backendId)!;
        await mgr.closeChatSession(nativeIdOf(selected));
        expect(proc.closeSession).toHaveBeenCalledWith({
          sessionId: selected.getBackendSessionId(),
        });
        expect(mgr.getSessions()).toEqual([sibling]);
        expect(mgr.getActiveSession()).toBe(sibling);
        expect(proc.shutdown).not.toHaveBeenCalled();
      });

      it("releases a hidden chat's backend session while its task runs, so its query and tasks end, for https://github.com/Brevilabs/obsidian-copilot-private/issues/175", async () => {
        const mgr = buildManager();
        const [hidden] = await hideChats(mgr, 1);
        getSessionTestHandle(hidden).setTaskStatuses(["running"]);
        const proc = mgr.getBackendProcess(hidden.backendId)!;

        await mgr.closeChatSession(nativeIdOf(hidden));

        expect(proc.closeSession).toHaveBeenCalledWith({ sessionId: hidden.getBackendSessionId() });
        expect(mgr.getSessions()).not.toContain(hidden);
        expect(mgr.getRunningChatIds().size).toBe(0);
      });

      it("closes a chat the user sent a message in, which leaving keeps open, for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const mgr = buildManager();
        const worked = await createWorkedSession(mgr);
        await mgr.createSession();
        expect(mgr.getOpenChatIds()).toContain(nativeIdOf(worked));

        await mgr.closeChatSession(nativeIdOf(worked));

        expect(mgr.getSessions()).not.toContain(worked);
        expect(mgr.getOpenChatIds()).not.toContain(nativeIdOf(worked));
      });
    });

    describe("shutDownChats()", () => {
      it(`shuts down the agent of each given chat left in the background, a chat waiting on an approval included, and keeps the others (${ISSUE_1135})`, async () => {
        const { mgr } = buildIndexedManager();
        const { active, background: waiting } = await leaveBackgroundWaiting(mgr);
        const other = await createWorkedSession(mgr);
        mgr.setActiveSession(active.internalId);
        const proc = mgr.getBackendProcess(waiting.backendId)!;

        await mgr.shutDownChats(new Set([nativeIdOf(waiting), "chats/agent__gone.md"]));

        expect(proc.closeSession).toHaveBeenCalledWith({
          sessionId: waiting.getBackendSessionId(),
        });
        expect(mgr.getSessions()).not.toContain(waiting);
        expect(mgr.getWaitingChatIds().size).toBe(0);
        expect(mgr.getSessions()).toEqual(expect.arrayContaining([active, other]));
      });

      it(`keeps the agent of the chat on screen, so an archived chat the user opens can still answer (${ISSUE_1135})`, async () => {
        const mgr = buildManager();
        const onScreen = await createWorkedSession(mgr);

        await mgr.shutDownChats(new Set([nativeIdOf(onScreen)]));

        expect(mgr.getSessions()).toEqual([onScreen]);
      });

      it(`goes on to shut down the other given chats when one chat's agent fails to close it, and keeps that one (${ISSUE_1135})`, async () => {
        const mgr = buildManager();
        const active = await createWorkedSession(mgr);
        const failing = await createWorkedSession(mgr);
        const other = await createWorkedSession(mgr);
        mgr.setActiveSession(active.internalId);
        const proc = mgr.getBackendProcess(failing.backendId)!;
        jest.mocked(proc.closeSession!).mockImplementation(async ({ sessionId }) => {
          if (sessionId === failing.getBackendSessionId()) throw new Error("session/close failed");
        });

        await mgr.shutDownChats(new Set([nativeIdOf(failing), nativeIdOf(other)]));

        expect(proc.closeSession).toHaveBeenCalledWith({ sessionId: other.getBackendSessionId() });
        expect(mgr.getSessions()).toEqual([active, failing]);
      });
    });

    describe("watchChatPreview()", () => {
      it("only reads a requested note and ignores a late result after dismissal (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", async () => {
        const app = buildApp();
        const file = mockTFile({ path: "chats/old.md" });
        jest.mocked(app.vault.getAbstractFileByPath).mockReturnValue(file);
        const preview: ChatReply = { kind: "reply", text: "Saved question", images: [] };
        const getLastMessage = jest.fn(async () => preview);
        const mgr = buildManager({
          app,
          persistence: { getLastMessage, getAgentChatHistoryFiles: async () => [] },
        });
        await mgr.getChatHistoryItems();
        mgr.watchChatPreview(buildNativeChatId("claude", "old"), jest.fn())();
        expect(getLastMessage).not.toHaveBeenCalled();
        const late = jest.fn();
        mgr.watchChatPreview(file.path, late)();
        const shown = new Promise<ChatReply>((resolve) => mgr.watchChatPreview(file.path, resolve));
        await expect(shown).resolves.toEqual(preview);
        expect(late).not.toHaveBeenCalled();
      });

      it("streams a follow-up and partial answer through both history IDs, then stops listening on dismissal (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", async () => {
        const mgr = buildManager({
          persistence: { saveSession: jest.fn(async () => ({ path: "chats/agent__saved.md" })) },
        });
        const session = await mgr.createSession();
        const handle = getSessionTestHandle(session);
        const first = { sender: USER_SENDER, message: "First prompt" };
        handle.setMessages([first]);
        await mgr.saveActiveSession();
        const seen: string[] = [];
        const stop = mgr
          .getSessionChatIds(session.internalId)
          .map((id) => mgr.watchChatPreview(id, (preview) => seen.push(preview.text)));
        const messages = [
          first,
          { sender: AI_SENDER, message: "Old reply" },
          { sender: USER_SENDER, message: "Follow-up" },
        ];
        handle.setStatus("running");
        handle.setMessages([...messages, { sender: AI_SENDER, message: "" }], true);
        handle.setMessages([...messages, { sender: AI_SENDER, message: "Partial" }], true);
        stop.forEach((unsubscribe) => unsubscribe());
        handle.setMessages([first], true);
        expect(seen).toEqual([
          "First prompt",
          "First prompt",
          "Follow-up",
          "Follow-up",
          "Partial",
          "Partial",
        ]);
      });
    });

    describe("getSessionChatIds()", () => {
      it(`names a chat by its note and by its agent session, or by its agent session alone before it has a note (${ISSUE_1136})`, async () => {
        const mgr = buildManager({
          persistence: { saveSession: jest.fn(async () => ({ path: "chats/agent__saved.md" })) },
        });
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "hi" }]);
        expect(mgr.getSessionChatIds(session.internalId)).toEqual([nativeIdOf(session)]);

        await mgr.saveActiveSession();

        expect(mgr.getSessionChatIds(session.internalId)).toEqual([
          "chats/agent__saved.md",
          nativeIdOf(session),
        ]);
      });

      it("names nothing for a chat that is not open", () => {
        expect(buildManager().getSessionChatIds("closed")).toEqual([]);
      });
    });

    describe("getRunningChatIds()", () => {
      it("keys a running native session by its native chat id", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        getSessionTestHandle(a).setStatus("running");
        expect(mgr.getRunningChatIds().has(nativeIdOf(a))).toBe(true);
      });

      it("keys a running saved session by its markdown path", async () => {
        const mgr = buildManager({
          persistence: { saveSession: jest.fn(async () => ({ path: "chats/agent__saved.md" })) },
        });
        const a = await mgr.createSession();
        getSessionTestHandle(a).setMessages([{ message: "hi" }]);
        await mgr.saveActiveSession();
        getSessionTestHandle(a).setStatus("running");
        expect(mgr.getRunningChatIds().has("chats/agent__saved.md")).toBe(true);
      });

      it("keeps both ids when a running session's first save re-keys it", async () => {
        const mgr = buildManager({
          persistence: { saveSession: jest.fn(async () => ({ path: "chats/agent__saved.md" })) },
        });
        const a = await mgr.createSession();
        getSessionTestHandle(a).setMessages([{ message: "hi" }]);
        getSessionTestHandle(a).setStatus("running");
        expect(mgr.getRunningChatIds().has(nativeIdOf(a))).toBe(true);

        const listener = jest.fn();
        mgr.subscribe(listener);
        await mgr.saveActiveSession();

        expect(listener).toHaveBeenCalledTimes(1);
        const ids = mgr.getRunningChatIds();
        expect(ids.has("chats/agent__saved.md")).toBe(true);
        expect(ids.has(nativeIdOf(a))).toBe(true);
      });

      it("excludes a starting session while including a running one", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        const b = await mgr.createSession();
        getSessionTestHandle(a).setStatus("running");
        getSessionTestHandle(b).setStatus("starting");
        const ids = mgr.getRunningChatIds();
        expect(ids.has(nativeIdOf(a))).toBe(true);
        expect(ids.has(nativeIdOf(b))).toBe(false);
      });

      it("returns the same frozen empty set when nothing is running", async () => {
        const mgr = buildManager();
        await mgr.createSession();
        const first = mgr.getRunningChatIds();
        expect(first.size).toBe(0);
        expect(mgr.getRunningChatIds()).toBe(first);
      });

      it("notifies subscribers when a session's running membership flips", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        const listener = jest.fn();
        mgr.subscribe(listener);
        getSessionTestHandle(a).setStatus("running");
        expect(listener).toHaveBeenCalledTimes(1);
        listener.mockClear();
        getSessionTestHandle(a).setStatus("idle");
        expect(listener).toHaveBeenCalledTimes(1);
      });

      it("lists a chat whose main turn is idle while one of its tasks runs, until the task ends, for https://github.com/Brevilabs/obsidian-copilot-private/issues/175", async () => {
        const mgr = buildManager();
        const chats = await hideChats(mgr, 1);
        const nativeId = nativeIdOf(chats[0]);

        getSessionTestHandle(chats[0]).setTaskStatuses(["running", "completed"]);
        expect(mgr.getRunningChatIds().has(nativeId)).toBe(true);

        getSessionTestHandle(chats[0]).setTaskStatuses(["completed", "stopped"]);
        expect(mgr.getRunningChatIds().has(nativeId)).toBe(false);
      });

      it("notifies subscribers when a chat's first task starts and its last running task ends, not on other task updates, for https://github.com/Brevilabs/obsidian-copilot-private/issues/175", async () => {
        const mgr = buildManager();
        const a = await mgr.createSession();
        const listener = jest.fn();
        mgr.subscribe(listener);

        getSessionTestHandle(a).setTaskStatuses(["running"]);
        getSessionTestHandle(a).setTaskStatuses(["running", "running"]);
        expect(listener).toHaveBeenCalledTimes(1);
        getSessionTestHandle(a).setTaskStatuses(["completed", "running"]);
        getSessionTestHandle(a).setTaskStatuses(["completed", "completed"]);
        expect(listener).toHaveBeenCalledTimes(2);
      });

      it("keeps a chat left in the background by New chat listed as running so history shows its spinner", async () => {
        seedProjects("proj-detach");
        const mgr = buildManager();
        const old = await startProjectConversation(mgr, "proj-detach");
        getSessionTestHandle(old).setStatus("running");

        await mgr.startNewChatInPlace(old.internalId);

        expect(mgr.getSessionsForScope("proj-detach")).not.toContain(old);
        expect(mgr.getRunningChatIds().has(nativeIdOf(old))).toBe(true);
      });
    });

    describe("getAttentionChatIds()", () => {
      it("hands a backgrounded finished session over from running to attention", async () => {
        const mgr = buildManager();
        const { background } = await createActiveAndBackgroundSessions(mgr);
        const nativeId = nativeIdOf(background);

        getSessionTestHandle(background).setStatus("running");
        expect(mgr.getRunningChatIds().has(nativeId)).toBe(true);
        expect(mgr.getAttentionChatIds().has(nativeId)).toBe(false);

        getSessionTestHandle(background).setStatus("idle");
        expect(mgr.getRunningChatIds().has(nativeId)).toBe(false);
        expect(mgr.getAttentionChatIds().has(nativeId)).toBe(true);
      });

      it.each(["error", "awaiting_permission"] as const)(
        "includes a backgrounded session whose turn ends in %s (https://github.com/logancyang/obsidian-copilot/issues/2987)",
        async (endStatus) => {
          const mgr = buildManager();
          const { active, background } = await createActiveAndBackgroundSessions(mgr);

          endTurn(background, endStatus);

          expect(mgr.getAttentionChatIds().has(nativeIdOf(background))).toBe(true);
          expect(mgr.getAttentionChatIds().has(nativeIdOf(active))).toBe(false);
        }
      );

      it("does not include a backgrounded session moving from starting to idle", async () => {
        const mgr = buildManager();
        const { background } = await createActiveAndBackgroundSessions(mgr);

        const handle = getSessionTestHandle(background);
        handle.setStatus("starting");
        handle.setStatus("idle");

        expect(mgr.getAttentionChatIds().size).toBe(0);
      });

      it("does not include the active session even when its chat is not focused (https://github.com/logancyang/obsidian-copilot/issues/2987)", async () => {
        const mgr = buildManager();
        const active = await mgr.createSession();

        endTurn(active);

        expect(mgr.getAttentionChatIds().size).toBe(0);
      });

      it("drops the id once the user activates the flagged tab", async () => {
        const mgr = buildManager();
        const { background } = await createActiveAndBackgroundSessions(mgr);
        endTurn(background);
        expect(mgr.getAttentionChatIds().has(nativeIdOf(background))).toBe(true);

        mgr.setActiveSession(background.internalId);

        expect(mgr.getAttentionChatIds().has(nativeIdOf(background))).toBe(false);
        expect(background.getNeedsAttention()).toBe(false);
      });

      it("returns the same frozen empty set when nothing needs attention", async () => {
        const mgr = buildManager();
        await mgr.createSession();
        const first = mgr.getAttentionChatIds();
        expect(first.size).toBe(0);
        expect(mgr.getAttentionChatIds()).toBe(first);
      });

      it("keeps a chat left in the background by New chat listed so history shows its attention dot", async () => {
        seedProjects("proj-detach");
        const mgr = buildManager();
        const old = await startProjectConversation(mgr, "proj-detach");
        old.markNeedsAttention();

        await mgr.startNewChatInPlace(old.internalId);

        expect(mgr.getSessionsForScope("proj-detach")).not.toContain(old);
        expect(mgr.getAttentionChatIds().has(nativeIdOf(old))).toBe(true);
      });
    });

    describe("markRead()", () => {
      it(`clears a chat's saved unread state and its live flag, and keeps its reply (${ISSUE_1059})`, async () => {
        const { mgr, index } = buildIndexedManager();
        const { background } = await finishBackgroundReply(mgr);

        await mgr.markRead(nativeIdOf(background));

        expect(background.getNeedsAttention()).toBe(false);
        expect(
          await index.getEntry(background.backendId, background.getBackendSessionId()!)
        ).toMatchObject({
          unread: undefined,
          reply: { kind: "reply", text: "The budget is $8k." },
        });
      });

      it(`clears a saved chat's unread state through the agent session its note names (${ISSUE_1059})`, async () => {
        const { manager, index } = buildHistoryHarness({
          files: {
            "chats/agent__launch.md": { epoch: 1_000, backendId: "opencode", sessionId: "s1" },
          },
        });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Launch",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });
        const reply = { kind: "reply" as const, text: "Done.", images: [] };
        await index.recordReply("opencode", "s1", reply, true, 3_000);

        await manager.markRead("chats/agent__launch.md");

        expect((await index.getEntry("opencode", "s1"))?.unread).toBeUndefined();
      });

      it(`leaves a chat waiting on the user unread (${ISSUE_1063})`, async () => {
        const { mgr, index } = buildIndexedManager();
        const { background } = await leaveBackgroundWaiting(mgr);

        await mgr.markRead(nativeIdOf(background));

        expect(background.getNeedsAttention()).toBe(true);
        expect(await savedUnread(index, background)).toBe(true);
      });
    });

    describe("getWaitingChatIds()", () => {
      it("lists a session that waits on a permission answer by its native chat id for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
        const mgr = buildManager();
        const waiting = await mgr.createSession();
        const idle = await mgr.createSession();

        getSessionTestHandle(waiting).setStatus("awaiting_permission");

        expect(mgr.getWaitingChatIds()).toEqual(new Set([nativeIdOf(waiting)]));
        expect(mgr.getWaitingChatIds().has(nativeIdOf(idle))).toBe(false);
      });

      it("keeps a waiting session out of the running set and drops it once the answer arrives for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
        const mgr = buildManager();
        const chat = await mgr.createSession();
        getSessionTestHandle(chat).setStatus("awaiting_permission");
        expect(mgr.getRunningChatIds().has(nativeIdOf(chat))).toBe(false);

        getSessionTestHandle(chat).setStatus("running");

        expect(mgr.getWaitingChatIds().size).toBe(0);
        expect(mgr.getRunningChatIds().has(nativeIdOf(chat))).toBe(true);
      });

      it("returns the same frozen empty set when no chat is waiting", async () => {
        const mgr = buildManager();
        await mgr.createSession();
        const first = mgr.getWaitingChatIds();
        expect(first.size).toBe(0);
        expect(mgr.getWaitingChatIds()).toBe(first);
      });

      it("notifies subscribers when a running chat starts waiting for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
        const mgr = buildManager();
        const chat = await mgr.createSession();
        getSessionTestHandle(chat).setStatus("running");
        const listener = jest.fn();
        mgr.subscribe(listener);

        getSessionTestHandle(chat).setStatus("awaiting_permission");

        expect(listener).toHaveBeenCalledTimes(1);
      });
    });

    describe("getHistoryRevision()", () => {
      const NOTE = "chats/agent__a.md";
      const noteHarness = () =>
        buildHistoryHarness({ files: { [NOTE]: { epoch: 1_000, backendId: "opencode" } } });

      it("moves forward and notifies subscribers once a chat is deleted so other lists reload for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
        const { manager } = noteHarness();
        const before = manager.getHistoryRevision();
        const listener = jest.fn();
        manager.subscribe(listener);

        await manager.deleteChatHistory(NOTE);

        expect(manager.getHistoryRevision()).toBeGreaterThan(before);
        expect(listener).toHaveBeenCalled();
      });

      it("moves forward when a native chat without a note is renamed for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
        const { manager, index } = buildHistoryHarness();
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Old title",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });
        const before = manager.getHistoryRevision();

        await manager.updateChatTitle(buildNativeChatId("opencode", "s1"), "New title");

        expect(manager.getHistoryRevision()).toBeGreaterThan(before);
      });

      it("moves forward when a chat's note is first saved so the sidebar lists it before its first turn ends https://github.com/Brevilabs/obsidian-copilot-private/issues/803", async () => {
        const saveSession = jest.fn().mockResolvedValue({ path: "chats/agent__first.md" });
        const mgr = buildManager({ persistence: { saveSession } });
        const chat = await mgr.createSession();
        getSessionTestHandle(chat).setMessages([{ message: "Hello" }]);
        const before = mgr.getHistoryRevision();

        await mgr.saveActiveSession();
        const afterFirstSave = mgr.getHistoryRevision();
        getSessionTestHandle(chat).setMessages([{ message: "Hello" }, { message: "More" }]);
        await mgr.saveActiveSession();

        expect(afterFirstSave).toBeGreaterThan(before);
        expect(mgr.getHistoryRevision()).toBe(afterFirstSave);
      });

      it("moves forward once a chat without a note is recorded in the session index so it gets listed for https://github.com/Brevilabs/obsidian-copilot-private/issues/801", async () => {
        jest.useFakeTimers();
        getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: false });
        const { manager, index } = buildHistoryHarness();
        const session = await manager.createSession();
        const before = manager.getHistoryRevision();

        getSessionTestHandle(session).setMessages([{ message: "Question" }], true);
        await jest.advanceTimersByTimeAsync(2000);

        expect(await index.getEntries()).toHaveLength(1);
        expect(manager.getHistoryRevision()).toBeGreaterThan(before);
        await manager.shutdown();
      });

      it(`moves forward and notifies once a project is added or deleted, so the new home's lists gain or drop its chats (${ISSUE_1145})`, () => {
        const { manager } = buildHistoryHarness();
        const listener = jest.fn();
        manager.subscribe(listener);
        const before = manager.getHistoryRevision();

        seedProjectRecords([{ id: "launch" }]);
        const afterAdd = manager.getHistoryRevision();
        seedProjectRecords([]);

        expect(afterAdd).toBeGreaterThan(before);
        expect(manager.getHistoryRevision()).toBeGreaterThan(afterAdd);
        expect(listener).toHaveBeenCalledTimes(2);
      });

      it("stays when a project changes without a project being added or deleted", () => {
        seedProjectRecords([{ id: "launch" }]);
        const { manager } = buildHistoryHarness();
        const before = manager.getHistoryRevision();

        seedProjectRecords([{ id: "launch", archivedAt: 9_000 }]);

        expect(manager.getHistoryRevision()).toBe(before);
      });
    });

    describe("noteSpawnConfigChanged()", () => {
      it("keeps an open session alive and holds the restart for the user (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const mgr = buildManager();
        const session = await mgr.createSession();

        await mgr.noteSpawnConfigChanged("opencode", "managed skills changed");

        expect(mockBackendShutdown).not.toHaveBeenCalled();
        expect(mgr.getActiveSession()).toBe(session);
        expect(mgr.hasHeldConfigChange("opencode")).toBe(true);
      });

      it("restarts straight away when no session is open on the backend (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const mgr = buildManager();
        const session = await mgr.createSession();
        await mgr.closeSession(session.internalId);

        await mgr.noteSpawnConfigChanged("opencode", "byok key saved");

        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
        expect(mgr.hasHeldConfigChange("opencode")).toBe(false);
      });

      it("refreshes a warm probe that no session has adopted (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const refresh = jest.fn(() => Promise.resolve());
        const mgr = buildManager({ preloader: { refresh } });

        await mgr.noteSpawnConfigChanged("opencode", "byok key saved");

        expect(refresh).toHaveBeenCalledWith("opencode");
        expect(mgr.hasHeldConfigChange("opencode")).toBe(false);
      });

      it("reports one held change however many times config changes (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const mgr = buildManager();
        await mgr.createSession();
        const listener = jest.fn();
        mgr.subscribe(listener);

        await mgr.noteSpawnConfigChanged("opencode", "managed skills changed");
        await mgr.noteSpawnConfigChanged("opencode", "provider config changed");

        expect(listener).toHaveBeenCalledTimes(1);
        expect(mgr.hasHeldConfigChange("opencode")).toBe(true);
      });
    });

    describe("applyHeldConfigChange()", () => {
      it("restarts the backend and clears the offer (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        await mgr.noteSpawnConfigChanged("opencode", "managed skills changed");

        await mgr.applyHeldConfigChange("opencode");

        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
        expect(mgr.getActiveSession()).not.toBe(first);
        expect(mgr.getActiveSession()?.backendId).toBe("opencode");
        expect(mgr.hasHeldConfigChange("opencode")).toBe(false);
      });

      it("does nothing when the backend has no held change (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const mgr = buildManager();
        await mgr.createSession();

        await mgr.applyHeldConfigChange("opencode");

        expect(mockBackendShutdown).not.toHaveBeenCalled();
      });

      it("replaces an errored session with corrected configuration (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        sessionCreateSpy.mockImplementationOnce((opts) =>
          makeMockSession({
            ...opts,
            ready: Promise.reject(new Error("Invalid API key")),
          })
        );
        const mgr = buildManager();
        const failed = await mgr.createSession();
        getSessionTestHandle(failed).setStatus("error");
        await flushTimers();
        expect(mgr.getLastError()).toContain("Invalid API key");
        await mgr.noteSpawnConfigChanged("opencode", "key corrected");
        await mgr.applyHeldConfigChange("opencode");
        await flushTimers();
        expect(mgr.getActiveSession()).not.toBe(failed);
        expect(mgr.getActiveSession()?.getStatus()).toBe("idle");
        expect(mgr.getLastError()).toBeNull();
      });

      it("reports the restart as pending until a running turn releases it (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        await mgr.noteSpawnConfigChanged("opencode", "managed skills changed");
        getSessionTestHandle(first).setStatus("running");
        const listener = jest.fn();
        mgr.subscribe(listener);

        await mgr.applyHeldConfigChange("opencode");

        expect(mockBackendShutdown).not.toHaveBeenCalled();
        expect(mgr.isBackendRestartPending("opencode")).toBe(true);
        expect(listener).toHaveBeenCalled();

        getSessionTestHandle(first).setStatus("idle");
        await flushTimers();

        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
        expect(mgr.isBackendRestartPending("opencode")).toBe(false);
        expect(mgr.hasHeldConfigChange("opencode")).toBe(false);
      });

      it("clears the held config after a backend exit so retry does not offer another reload (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const mgr = buildManager();
        await mgr.createSession();
        await mgr.noteSpawnConfigChanged("opencode", "key corrected");
        for (const exit of mockBackendExitListeners) exit();
        expect(mgr.hasHeldConfigChange("opencode")).toBe(false);
        const recovered = await mgr.getOrCreateActiveSession();
        await mgr.applyHeldConfigChange("opencode");
        expect(mgr.getActiveSession()).toBe(recovered);
        expect(mockBackendShutdown).not.toHaveBeenCalled();
      });

      it("keeps every tab's composer live throughout reload and restores the selected tab (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const mgr = buildManager();
        const first = await createWorkedSession(mgr);
        const second = await createWorkedSession(mgr);
        mgr.setActiveSession(first.internalId);
        const ids = [first.chatInputId, second.chatInputId];
        const drafts = new Map([
          [first.chatInputId, "First unsent draft"],
          [second.chatInputId, "Second unsent draft"],
        ]);
        mgr.subscribe(() => {
          const live = new Set(mgr.getLiveChatInputIds());
          for (const id of drafts.keys()) if (!live.has(id)) drafts.delete(id);
        });
        await mgr.noteSpawnConfigChanged("opencode", "key corrected");
        await mgr.applyHeldConfigChange("opencode");
        expect([...drafts.values()]).toEqual(["First unsent draft", "Second unsent draft"]);
        expect(mgr.getSessions().map((s) => s.chatInputId)).toEqual(ids);
        expect(mgr.getActiveSession()?.chatInputId).toBe(first.chatInputId);
      });

      it("preserves composers across scopes without surfacing detached conversations (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const projectId = "project-with-drafts";
        seedProjects(projectId);
        const mgr = buildManager();
        const old = await startProjectConversation(mgr, projectId);
        const global = await mgr.createSession(undefined, GLOBAL_SCOPE);
        const landing = await mgr.startNewChatInPlace(old.internalId);
        await mgr.noteSpawnConfigChanged("opencode", "models changed");
        await mgr.applyHeldConfigChange("opencode");
        expect(new Set(mgr.getLiveChatInputIds())).toEqual(
          new Set([old.chatInputId, global.chatInputId, landing.chatInputId])
        );
        expect(mgr.getSessionsForScope(projectId).map((s) => s.chatInputId)).toEqual([
          landing.chatInputId,
        ]);
        expect(mgr.getActiveSession()?.chatInputId).toBe(landing.chatInputId);
        expect(mgr.getActiveProjectId()).toBe(projectId);
      });

      it("keeps the reloaded chat selected instead of another agent's open chat while its agent restarts (https://github.com/Brevilabs/obsidian-copilot-private/issues/877)", async () => {
        const mgr = buildManager({ otherDescriptors: [buildDescriptor({ id: "codex" })] });
        const otherAgentChat = await createWorkedSession(mgr, "codex");
        const reloaded = await createWorkedSession(mgr, "opencode");
        await mgr.noteSpawnConfigChanged("opencode", "custom connector added");
        const selected: (string | null)[] = [];
        mgr.subscribe(() => selected.push(mgr.getActiveSession()?.chatInputId ?? null));

        await mgr.applyHeldConfigChange("opencode");

        expect(selected).not.toContain(otherAgentChat.chatInputId);
        expect(mgr.getActiveSession()?.chatInputId).toBe(reloaded.chatInputId);
      });

      it("selects the other agent's open chat when the reloaded chat fails to come back (https://github.com/Brevilabs/obsidian-copilot-private/issues/877)", async () => {
        const failingRestart = {
          ...makeMockBackendProcess(),
          start: jest.fn(async () => {
            throw new Error("spawn failed");
          }),
        };
        const createBackendProcess = jest
          .fn()
          .mockReturnValueOnce(makeMockBackendProcess())
          .mockReturnValue(failingRestart);
        const mgr = buildManager({
          descriptor: buildDescriptor({ createBackendProcess }),
          otherDescriptors: [buildDescriptor({ id: "codex" })],
        });
        const otherAgentChat = await createWorkedSession(mgr, "codex");
        await createWorkedSession(mgr, "opencode");
        await mgr.noteSpawnConfigChanged("opencode", "custom connector added");

        await expect(mgr.applyHeldConfigChange("opencode")).rejects.toThrow("spawn failed");

        expect(mgr.getActiveSession()?.chatInputId).toBe(otherAgentChat.chatInputId);
      });
    });

    describe("restartBackend()", () => {
      it("returns false when the backend has not been started", async () => {
        const mgr = buildManager();

        await expect(mgr.restartBackend("opencode", "skills changed")).resolves.toBe(false);
        expect(mockBackendShutdown).not.toHaveBeenCalled();
      });

      it("restarts an idle backend and replaces the active affected session", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        const proc = mgr.getBackendProcess(first.backendId)!;

        await expect(mgr.restartBackend("opencode", "skills changed")).resolves.toBe(true);

        expect(proc.closeSession).not.toHaveBeenCalled();
        expect(mockSessionCancel).toHaveBeenCalledWith();
        expect(mockSessionDispose).toHaveBeenCalledWith();
        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
        expect(mgr.getSessions()).toHaveLength(1);
        expect(mgr.getActiveSession()).not.toBe(first);
        expect(mgr.getActiveSession()?.backendId).toBe("opencode");
      });

      it("immediate restart cancels the running reply before draining its pending save, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        const session = await mgr.createSession();
        // The running reply's save parks on the held note write. The immediate restart
        // (the self-host-mode toggle's deferWhileBusy: false) must stop the producer
        // before the drain waits on that save: cancel is recorded while the write is
        // still held, where a drain-first restart has not reached its closeSession
        // cancel yet. The zero-ms advances turn the whole microtask queue (STYLE_GUIDE
        // Async ordering), so no wait is sized to a hop count.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        let markNoteStarted!: () => void;
        const noteStarted = new Promise<void>((resolve) => (markNoteStarted = resolve));
        let releaseNote!: () => void;
        let noteCalls = 0;
        persistence.saveSession.mockImplementation(() => {
          noteCalls++;
          if (noteCalls === 1) {
            return new Promise<{ path: string }>((resolve) => {
              markNoteStarted();
              releaseNote = () => resolve({ path: "chats/agent__saved.md" });
            });
          }
          return Promise.resolve({ path: "chats/agent__saved.md" });
        });
        getSessionTestHandle(session).setStatus("running");
        getSessionTestHandle(session).setTaskState(savedState());
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        // The debounce fires and the save parks on the held note write.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await jest.advanceTimersByTimeAsync(2000);
        await noteStarted;
        const restarting = mgr.restartBackend("opencode", "managed agent env changed", {
          deferWhileBusy: false,
        });
        // One zero-ms turn: the restart reaches the drain, which parks on the held
        // write. The producer was cancelled first, so the drain waits for a stopped
        // reply instead of blocking behind a running one.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await jest.advanceTimersByTimeAsync(0);
        expect(mockSessionCancel).toHaveBeenCalledTimes(1);
        releaseNote();
        await jest.advanceTimersByTimeAsync(0);
        await expect(restarting).resolves.toBe(true);
      });

      it("immediate restart stays pending until the save a stopped producer's last update arms settles, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        const session = await mgr.createSession();
        // The restart must not complete while a save is pending: an update already in
        // flight when the producer is stopped arms a debounce, the chained save lands
        // after the drain parks, and the restart stays pending until it settles. The
        // close-side drain enforces the same wait on the restart path, so this test pins
        // the operation-level contract, not which drain waits; the quiescence loop's
        // chase is pinned by the close-side drain-race tests. Same hold shape as those
        // tests (the first save's note settles and its sidecar write is held, so the
        // chained save's note starts while a drain parks); the zero-ms advances turn the
        // whole microtask queue (STYLE_GUIDE Async ordering), so no wait is sized to a
        // hop count.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        let markSidecarStarted!: () => void;
        const sidecarStarted = new Promise<void>((resolve) => (markSidecarStarted = resolve));
        let releaseSidecar!: (ok: boolean) => void;
        let markNote2Started!: () => void;
        const note2Started = new Promise<void>((resolve) => (markNote2Started = resolve));
        let releaseNote2!: () => void;
        let noteCalls = 0;
        let sidecarCalls = 0;
        persistence.saveSession.mockImplementation(() => {
          noteCalls++;
          if (noteCalls === 1) return Promise.resolve({ path: "chats/agent__saved.md" });
          return new Promise<{ path: string }>((resolve) => {
            markNote2Started();
            releaseNote2 = () => resolve({ path: "chats/agent__saved.md" });
          });
        });
        persistence.writeTaskSidecar.mockImplementation((_notePath: string, _json: string) => {
          sidecarCalls++;
          if (sidecarCalls === 1) {
            markSidecarStarted();
            return new Promise<boolean>((resolve) => {
              releaseSidecar = (ok: boolean) => resolve(ok);
            });
          }
          return Promise.resolve(true);
        });
        getSessionTestHandle(session).setStatus("running");
        getSessionTestHandle(session).setTaskState(savedState());
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        // The debounce fires: the first save's note settles and its sidecar write is
        // held.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await jest.advanceTimersByTimeAsync(2000);
        await sidecarStarted;
        let restarted = false;
        const restarting = mgr
          .restartBackend("opencode", "managed agent env changed", { deferWhileBusy: false })
          .then(() => {
            restarted = true;
          });
        // One zero-ms turn: the producer was cancelled first, and the drain now parks on
        // the held sidecar write.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await jest.advanceTimersByTimeAsync(0);
        expect(mockSessionCancel).toHaveBeenCalledTimes(1);
        // The stopped producer's last in-flight update arms another save, which chains
        // onto the drain's tail.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        getSessionTestHandle(session).setTaskState(savedState());
        await jest.advanceTimersByTimeAsync(2000);
        await note2Started;
        // Release the sidecar the drain parked on: the loop sees the appended tail and
        // runs another pass, so the restart is still pending while the chained note
        // write is held.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        releaseSidecar(true);
        await jest.advanceTimersByTimeAsync(0);
        expect(restarted).toBe(false);
        releaseNote2();
        await jest.advanceTimersByTimeAsync(0);
        await restarting;
        expect(restarted).toBe(true);
      });

      it("refreshes a warm preload probe when the manager owns no process yet", async () => {
        const refresh = jest.fn(() => Promise.resolve());
        const mgr = buildManager({ preloader: { refresh } });

        await expect(mgr.restartBackend("opencode", "byok key added")).resolves.toBe(true);
        expect(refresh).toHaveBeenCalledWith("opencode");
        expect(mockBackendShutdown).not.toHaveBeenCalled();
      });

      it("does not refresh a warm probe when nothing was preloaded", async () => {
        const refresh = jest.fn(() => null);
        const mgr = buildManager({ preloader: { refresh } });

        await expect(mgr.restartBackend("opencode", "byok key added")).resolves.toBe(false);
        expect(refresh).toHaveBeenCalledWith("opencode");
      });

      it("re-probes after restart when no replacement session is created", async () => {
        const preload = jest.fn(async () => undefined);
        const mgr = buildManager({ preloader: { preload } });
        const session = await mgr.createSession();
        await mgr.closeSession(session.internalId);
        preload.mockClear();

        await expect(mgr.restartBackend("opencode", "byok save")).resolves.toBe(true);

        expect(mockBackendShutdown).toHaveBeenCalled();
        expect(preload).toHaveBeenCalledWith("opencode");
      });

      it("keeps the reloaded chat selected when another agent's restart begins during its restart and finishes last (https://github.com/Brevilabs/obsidian-copilot-private/issues/877)", async () => {
        const gatedShutdown = () => {
          let markStarted!: () => void;
          let release!: () => void;
          const started = new Promise<void>((resolve) => (markStarted = resolve));
          const released = new Promise<void>((resolve) => (release = resolve));
          const process = {
            ...makeMockBackendProcess(),
            shutdown: jest.fn(() => {
              markStarted();
              return released;
            }),
          };
          const createBackendProcess = jest
            .fn()
            .mockReturnValueOnce(process)
            .mockImplementation(() => makeMockBackendProcess());
          return { started, release, createBackendProcess };
        };
        const opencode = gatedShutdown();
        const codex = gatedShutdown();
        const mgr = buildManager({
          descriptor: buildDescriptor({ createBackendProcess: opencode.createBackendProcess }),
          otherDescriptors: [
            buildDescriptor({ id: "codex", createBackendProcess: codex.createBackendProcess }),
          ],
        });
        const otherAgentChat = await createWorkedSession(mgr, "codex");
        const reloaded = await createWorkedSession(mgr, "opencode");

        const opencodeRestart = mgr.restartBackend("opencode", "skills changed");
        await opencode.started;
        const codexRestart = mgr.restartBackend("codex", "skills changed");
        await codex.started;
        opencode.release();
        await opencodeRestart;
        codex.release();
        await codexRestart;

        expect(mgr.getActiveSession()?.chatInputId).toBe(reloaded.chatInputId);
        expect(mgr.getSessions().map((s) => s.chatInputId)).toContain(otherAgentChat.chatInputId);
      });

      it("re-probes before creating the replacement so the effort catalog is rebuilt", async () => {
        const preload = jest.fn(async () => undefined);
        const mgr = buildManager({ preloader: { preload } });
        const first = await mgr.createSession();
        preload.mockClear();
        sessionCreateSpy.mockClear();

        await expect(
          mgr.restartBackend("opencode", "backend enabled models changed")
        ).resolves.toBe(true);

        expect(preload).toHaveBeenCalledTimes(1);
        expect(preload).toHaveBeenCalledWith("opencode");
        expect(sessionCreateSpy).toHaveBeenCalledTimes(1);
        expect(preload.mock.invocationCallOrder[0]).toBeLessThan(
          sessionCreateSpy.mock.invocationCallOrder[0]
        );
        expect(mgr.getActiveSession()).not.toBe(first);
        expect(mgr.getActiveSession()?.backendId).toBe("opencode");
      });

      it("gives the replacement the replaced session's chat input so the composer draft survives (https://github.com/Brevilabs/obsidian-copilot-private/issues/473)", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        const chatInputId = first.chatInputId;
        mgr.drafts.update(chatInputId, (draft) => ({ ...draft, input: "half-written question" }));

        await mgr.restartBackend("opencode", "byok key saved");

        expect(mgr.getActiveSession()).not.toBe(first);
        expect(mgr.getActiveSession()?.chatInputId).toBe(chatInputId);
        expect(mgr.drafts.get(chatInputId)?.input).toBe("half-written question");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/860 gives the replacement the replaced chat's reloadable feature state, so a card connected before Reload still reports to the agent", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        const states = new Map([["connector-cards", []]]);
        jest.mocked(first.getReloadableChatStates).mockReturnValue(states);

        await mgr.restartBackend("opencode", "connectors changed");

        expect(mgr.getActiveSession()?.restoreChatStates).toHaveBeenCalledWith(states);
      });

      it("reports the replaced chat input as live while no session owns it (https://github.com/Brevilabs/obsidian-copilot-private/issues/473)", async () => {
        const liveDuringGap: string[][] = [];
        const mgr: AgentSessionManager = buildManager({
          preloader: {
            preload: jest.fn(async () => {
              liveDuringGap.push([...mgr.getLiveChatInputIds()]);
            }),
          },
        });
        const first = await mgr.createSession();
        const chatInputId = first.chatInputId;

        await mgr.restartBackend("opencode", "byok key saved");

        expect(liveDuringGap.at(-1)).toContain(chatInputId);
        expect(mgr.getLiveChatInputIds()).toEqual([chatInputId]);
      });

      it.each([
        ["resumes each tab's conversation in place", false],
        ["recreates each tab as a fresh conversation", true],
      ] as const)(
        "preserves each tab's model and effort when the restart %s (https://github.com/logancyang/obsidian-copilot/issues/3319)",
        async (_case, unsupported) => {
          const state = (baseModelId: string, effort: string): BackendState => ({
            model: {
              current: { baseModelId, effort },
              availableModels: [],
              apply: { kind: "setModel" },
            },
            mode: null,
          });
          const mgr = buildManagerWithReplay(
            {
              loadSession: jest.fn(async ({ sessionId }: { sessionId: string }) => {
                if (unsupported) throw new MethodUnsupportedError("session/load");
                return { sessionId, state: state("big-pickle", "low") };
              }),
              resumeSession: jest.fn(async () => {
                throw new MethodUnsupportedError("session/resume");
              }),
              setSessionModel: jest.fn(async ({ modelId }: { modelId: string }) => {
                const selection = JSON.parse(modelId);
                return state(selection.baseModelId, selection.effort);
              }),
            },
            {
              applySelection: async (session, selection) =>
                session.applyModelWireId(JSON.stringify(selection)),
            }
          );
          const flash = await mgr.createSession();
          const reasoning = await mgr.createSession();
          jest.spyOn(flash, "getState").mockReturnValue(state("copilot-plus/flash", "high"));
          jest
            .spyOn(reasoning, "getState")
            .mockReturnValue(state("copilot-plus/reasoning", "medium"));
          sessionCreateSpy.mockClear();

          await mgr.restartBackend("opencode", "config changed");

          if (unsupported) {
            expect(sessionCreateSpy.mock.calls.map(([opts]) => opts.defaultModelSelection)).toEqual(
              [
                { baseModelId: "copilot-plus/flash", effort: "high" },
                { baseModelId: "copilot-plus/reasoning", effort: "medium" },
              ]
            );
          } else {
            expect(mgr.getSessions().map((session) => session.getState()?.model?.current)).toEqual([
              { baseModelId: "copilot-plus/flash", effort: "high" },
              { baseModelId: "copilot-plus/reasoning", effort: "medium" },
            ]);
          }
          await mgr.shutdown();
        }
      );

      it.each([
        ["resumes the tab's conversation in place", false],
        ["recreates the tab as a fresh conversation", true],
      ] as const)(
        "replaces a disabled tab model with the enabled default when the restart %s (https://github.com/logancyang/obsidian-copilot/issues/3319)",
        async (_case, unsupported) => {
          const originalSettings = getSettingsMock.getMockImplementation();
          const saved = { baseModelId: "copilot-plus/flash", effort: "high" };
          getSettingsMock.mockReturnValue({
            agentMode: { backends: { opencode: { defaultModel: saved } } },
          });
          const state: BackendState = {
            model: {
              current: { baseModelId: "big-pickle", effort: "low" },
              apply: { kind: "setModel" },
              availableModels: [
                {
                  baseModelId: saved.baseModelId,
                  name: "Flash",
                  provider: null,
                  effortOptions: [],
                },
              ],
            },
            mode: null,
          };
          const mgr = buildManagerWithReplay(
            {
              loadSession: jest.fn(async ({ sessionId }: { sessionId: string }) => {
                if (unsupported) throw new MethodUnsupportedError("session/load");
                return { sessionId, state };
              }),
              resumeSession: jest.fn(async () => {
                throw new MethodUnsupportedError("session/resume");
              }),
              setSessionModel: jest.fn(async ({ modelId }: { modelId: string }) => ({
                ...state,
                model: { ...state.model!, current: JSON.parse(modelId) },
              })),
            },
            {
              getEnabledModelEntries: () => [
                { baseModelId: saved.baseModelId, name: "Flash", credentialState: "ok" },
              ],
              applySelection: async (session, selection) =>
                session.applyModelWireId(JSON.stringify(selection)),
            }
          );
          try {
            const first = await mgr.createSession();
            jest.spyOn(first, "getState").mockReturnValue({
              ...state,
              model: {
                ...state.model!,
                current: { baseModelId: "disabled-model", effort: "medium" },
              },
            });
            sessionCreateSpy.mockClear();

            await mgr.restartBackend("opencode", "enabled models changed");

            if (unsupported) {
              expect(sessionCreateSpy).toHaveBeenLastCalledWith(
                expect.objectContaining({ defaultModelSelection: saved })
              );
            } else {
              expect(mgr.getActiveSession()?.getState()?.model?.current).toEqual(saved);
            }
          } finally {
            await mgr.shutdown();
            getSettingsMock.mockImplementation(originalSettings);
          }
        }
      );

      it("settles the resumed tab on the seeded model's own effort, not the effort of the model it left (https://github.com/logancyang/obsidian-copilot/issues/3319)", async () => {
        // The seed must update the model catalog before startup config resolves effort.
        // https://github.com/logancyang/obsidian-copilot/issues/3319
        const server = { baseModelId: "big-pickle", effort: "low" };
        const catalogBeforeSetModel = [
          { baseModelId: "big-pickle", name: "Big Pickle", provider: null, effortOptions: [] },
          {
            baseModelId: "copilot-plus/reasoning",
            name: "Reasoning",
            provider: null,
            effortOptions: [{ value: "medium", label: "Medium" }],
          },
        ];
        const catalogAfterSetModel = [
          {
            baseModelId: "copilot-plus/reasoning",
            name: "Reasoning",
            provider: null,
            effortOptions: [
              { value: "high", label: "High" },
              { value: "medium", label: "Medium" },
            ],
          },
        ];
        const stateFor = (availableModels: unknown): BackendState =>
          ({
            model: { current: { ...server }, apply: { kind: "setModel" }, availableModels },
            mode: null,
          }) as BackendState;
        const mgr = buildManagerWithReplay(
          {
            loadSession: jest.fn(async ({ sessionId }: { sessionId: string }) => ({
              sessionId,
              state: stateFor(catalogBeforeSetModel),
            })),
            setSessionModel: jest.fn(async ({ modelId }: { modelId: string }) => {
              const selection = JSON.parse(modelId);
              server.baseModelId = selection.baseModelId;
              server.effort = selection.effort;
              return stateFor(catalogAfterSetModel);
            }),
            setSessionConfigOption: jest.fn(async ({ value }: { value: string }) => {
              server.effort = value;
              return stateFor(catalogAfterSetModel);
            }),
          },
          {
            applySelection: async (session: AgentSession, selection: ModelSelection) =>
              session.applyModelWireId(JSON.stringify(selection)),
            applyInitialSessionConfig: async (
              session: AgentSession,
              _settings: unknown,
              seeded?: ModelSelection
            ) => {
              const model = session.getState()?.model;
              if (!model) return;
              const options = (
                model.availableModels.find((e) => e.baseModelId === model.current.baseModelId)
                  ?.effortOptions ?? []
              ).map((option) => option.value);
              const effort =
                seeded?.effort && options.includes(seeded.effort) ? seeded.effort : options[0];
              if (effort && effort !== model.current.effort) {
                await session.setConfigOption("effort", effort);
              }
            },
          }
        );
        const chat = await mgr.createSession();
        jest.spyOn(chat, "getState").mockReturnValue({
          model: {
            current: { baseModelId: "copilot-plus/reasoning", effort: "high" },
            apply: { kind: "setModel" },
            availableModels: catalogBeforeSetModel,
          },
          mode: null,
        } as unknown as BackendState);

        await mgr.restartBackend("opencode", "config changed");

        expect(server).toEqual({ baseModelId: "copilot-plus/reasoning", effort: "high" });
        await mgr.shutdown();
      });

      it("brings the replaced tab back on its own conversation (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const loadSession = jest.fn(async ({ sessionId }: { sessionId: string }) => ({
          sessionId,
          state: { model: null, mode: null },
        }));
        const mgr = buildManagerWithReplay({ loadSession });
        const first = await mgr.createSession();
        const backendSessionId = first.getBackendSessionId();
        const chatInputId = first.chatInputId;

        await mgr.restartBackend("opencode", "managed skills changed");

        expect(loadSession).toHaveBeenCalledWith(
          expect.objectContaining({ sessionId: backendSessionId })
        );
        const replacement = mgr.getActiveSession();
        expect(replacement).not.toBe(first);
        expect(replacement?.getBackendSessionId()).toBe(backendSessionId);
        expect(replacement?.chatInputId).toBe(chatInputId);
        expect(mgr.getSessions()).toHaveLength(1);
      });

      it(`restores the teammate gate without checking until the next human send (${USAGE_ISSUE})`, async () => {
        const loadSession = jest.fn(async ({ sessionId }: { sessionId: string }) => ({
          sessionId,
          state: { model: null, mode: null },
        }));
        const mgr = buildManagerWithReplay({ loadSession });
        await mgr.createSession(undefined, GLOBAL_SCOPE, undefined, undefined, "coco");

        await mgr.restartBackend("opencode", "managed skills changed");

        expect(loadSession).toHaveBeenCalledWith(expect.objectContaining({ agent: COCO_AGENT }));
        expect(mgr.getActiveSession()?.agentSlug).toBe("coco");
        expect(teammateAccess.refresh).not.toHaveBeenCalled();
        jest
          .spyOn(mgr.getActiveSession()!, "sendPrompt")
          .mockReturnValue({ userMessageId: "message", turn: Promise.resolve("end_turn") });
        await mgr.getActiveChatUIState()!.sendMessage("hello again").turn;
        expect(teammateAccess.refresh.mock.calls).toEqual([[]]);
      });

      it("re-attaches the Copilot MCP server when it reloads the replaced tab", async () => {
        const loadSession = jest.fn(async ({ sessionId }: { sessionId: string }) => ({
          sessionId,
          state: { model: null, mode: null },
        }));
        const mgr = buildManagerWithReplay({ loadSession }, {}, buildCopilotMcpServer());
        await mgr.createSession();

        await mgr.restartBackend("opencode", "managed skills changed");

        expect(loadSession).toHaveBeenCalledWith(
          expect.objectContaining({ mcpServers: [FEEDBACK_CHANNEL] })
        );
      });

      it("revokes the feedback token it handed a replaced tab that fails to reload", async () => {
        const copilotMcpServer = buildCopilotMcpServer();
        const mgr = buildManagerWithReplay(
          {
            loadSession: jest.fn(async () => {
              throw new Error("load blew up");
            }),
          },
          {},
          copilotMcpServer
        );
        await mgr.createSession();

        await mgr.restartBackend("opencode", "managed skills changed");

        const reloadKey = copilotMcpServer.connect.mock.calls[1][0];
        expect(copilotMcpServer.disconnect).toHaveBeenCalledWith(reloadKey);
      });

      it("rebuilds the replaced tab with the tool calls its backend replays during load (https://github.com/Brevilabs/obsidian-copilot-private/issues/643)", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "list the notes", "u1"));
            emit({
              sessionUpdate: "tool_call",
              toolCallId: "tool-ls",
              title: "Bash: ls",
              kind: "execute",
              status: "in_progress",
            });
            emit({ sessionUpdate: "tool_call_update", toolCallId: "tool-ls", status: "completed" });
          },
        });
        const mgr = buildManager({
          descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
        });
        await mgr.createSession();

        await mgr.restartBackend("opencode", "managed skills changed");

        expect(senderAndText(mgr.getActiveSession()!)).toEqual([
          [USER_SENDER, "list the notes"],
          [AI_SENDER, ""],
        ]);
        expect(mgr.getActiveSession()!.store.getDisplayMessages()[1].parts).toMatchObject([
          { kind: "tool_call", id: "tool-ls", status: "completed" },
        ]);
      });

      describe("with a saved note", () => {
        const asked = { epoch: 1791866733161, display: "2026/10/12 21:45:33", fileName: "" };
        const answered = { epoch: 1791866740000, display: "2026/10/12 21:45:40", fileName: "" };
        const noteTurns = [
          { sender: USER_SENDER, message: "list the notes", isVisible: true, timestamp: asked },
          { sender: AI_SENDER, message: "Two notes.", isVisible: true, timestamp: answered },
        ] as AgentChatMessage[];

        async function restartSavedChat(
          replay: ReturnType<typeof buildReplayingBackend>,
          opts: { onScreen?: AgentChatMessage[]; failed?: boolean; saveFirst?: boolean } = {}
        ) {
          jest.useFakeTimers();
          getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: true });
          const note = mockTFile({ path: "chats/agent__list_the_notes@20261012_214533.md" });
          const app = buildApp();
          jest
            .mocked(app.vault.getAbstractFileByPath)
            .mockImplementation((path) => (path === note.path ? note : null));
          const saveSession = jest.fn(async () => ({ path: note.path }));
          const mgr = buildManager({
            app,
            persistence: {
              saveSession,
              loadFile: jest.fn(async () => ({
                backendId: "opencode",
                sessionId: first.getBackendSessionId(),
                projectId: GLOBAL_SCOPE,
                messages: noteTurns,
              })),
            },
            descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
          });
          const first = await mgr.createSession();
          getSessionTestHandle(first).setMessages(opts.onScreen ?? noteTurns, true);
          if (opts.failed) getSessionTestHandle(first).setStatus("error");
          if (opts.saveFirst ?? true) await jest.advanceTimersByTimeAsync(2000);

          await mgr.restartBackend("opencode", "managed skills changed");
          return { mgr, first, note, saveSession, rebuilt: mgr.getActiveSession()! };
        }

        it("reopens the chat from its note, so the next autosave rewrites that note with the note's timestamps instead of writing a duplicate (https://github.com/Brevilabs/obsidian-copilot-private/issues/742)", async () => {
          const replay = buildReplayingBackend({
            onLoad: (emit) => {
              emit(replayChunk("user_message_chunk", "list the notes", "u1"));
              emit(replayChunk("agent_message_chunk", "Two notes.", "a1"));
            },
          });
          const { mgr, note, saveSession, rebuilt } = await restartSavedChat(replay);

          rebuilt.setLabel("Renamed after the restart");
          await jest.advanceTimersByTimeAsync(2000);

          const [messages, , options] = saveSession.mock.calls.at(-1)! as unknown as [
            AgentChatMessage[],
            string,
            { existingPath?: string },
          ];
          expect(options.existingPath).toBe(note.path);
          expect(messages.map((m) => m.timestamp)).toEqual([asked, answered]);
          await mgr.shutdown();
        });

        it("keeps saving to the note that a pending autosave creates when the restart runs right after the chat's first reply (https://github.com/Brevilabs/obsidian-copilot-private/issues/742)", async () => {
          const { mgr, note, rebuilt, saveSession } = await restartSavedChat(
            buildReplayingBackend(),
            { saveFirst: false }
          );

          expect(saveSession).toHaveBeenCalledTimes(1);
          expect(mgr.getSessionSourcePath(rebuilt.internalId)).toBe(note.path);
          await mgr.shutdown();
        });

        it("still shows a failed turn and its error after the restart while keeping the note (https://github.com/Brevilabs/obsidian-copilot-private/issues/742)", async () => {
          const failedTurn = [
            {
              sender: USER_SENDER,
              message: "Summarize this note",
              isVisible: true,
              timestamp: asked,
            },
            {
              sender: AI_SENDER,
              message: "OpenCode's internal service stopped. Please try again.",
              isVisible: true,
              isErrorMessage: true,
              timestamp: answered,
            },
          ] as AgentChatMessage[];
          const replay = buildReplayingBackend({
            onLoad: (emit) => {
              emit(replayChunk("user_message_chunk", "list the notes", "u1"));
              emit(replayChunk("agent_message_chunk", "Two notes.", "a1"));
            },
          });
          const { mgr, note, rebuilt } = await restartSavedChat(replay, {
            onScreen: [...noteTurns, ...failedTurn],
            failed: true,
          });

          expect(rebuilt.store.getDisplayMessages().map((m) => m.message)).toEqual([
            "list the notes",
            "Two notes.",
            "Summarize this note",
            "OpenCode's internal service stopped. Please try again.",
          ]);
          expect(mgr.getSessionSourcePath(rebuilt.internalId)).toBe(note.path);
          await mgr.shutdown();
        });

        it("shows the note's turns when the agent replays fewer turns than the note holds (https://github.com/Brevilabs/obsidian-copilot-private/issues/742)", async () => {
          const replay = buildReplayingBackend();
          const { mgr, rebuilt } = await restartSavedChat(replay);

          expect(senderAndText(rebuilt)).toEqual([
            [USER_SENDER, "list the notes"],
            [AI_SENDER, "Two notes."],
          ]);
          await mgr.shutdown();
        });

        it("keeps the note and sends its turns to a fresh session when the agent cannot resume the chat (https://github.com/Brevilabs/obsidian-copilot-private/issues/742)", async () => {
          const replay = buildReplayingBackend({
            loadSession: jest.fn(async () => {
              throw new MethodUnsupportedError("session/load");
            }),
            resumeSession: jest.fn(async () => {
              throw new MethodUnsupportedError("session/resume");
            }),
          });
          const { mgr, first, note, rebuilt } = await restartSavedChat(replay);

          expect(rebuilt.getBackendSessionId()).not.toBe(first.getBackendSessionId());
          expect(rebuilt.loadDisplayMessages).toHaveBeenCalledWith(noteTurns);
          expect(rebuilt.resendSavedHistoryOnNextTurn).toHaveBeenCalled();
          expect(mgr.getSessionSourcePath(rebuilt.internalId)).toBe(note.path);
          await mgr.shutdown();
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/908 rebuilds a chat opened from a note with no agent session as a fresh session that keeps its title, still shows the note's messages and sends them with the first message, even with autosave off", async () => {
          jest.useFakeTimers();
          getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: false });
          const note = mockTFile({ path: "chats/agent__continued.md" });
          const app = buildApp();
          jest
            .mocked(app.vault.getAbstractFileByPath)
            .mockImplementation((path) => (path === note.path ? note : null));
          const replay = buildReplayingBackend();
          const mgr = buildManager({
            app,
            persistence: {
              saveSession: jest.fn(async () => ({ path: note.path })),
              loadFile: jest.fn(async () => ({
                backendId: "opencode",
                projectId: GLOBAL_SCOPE,
                messages: noteTurns,
              })),
            },
            descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
          });
          const opened = await mgr.loadSessionFromHistory(note);
          opened.restoreLabel("Continued chat", "agent");

          await mgr.restartBackend("opencode", "managed skills changed");
          const rebuilt = mgr.getActiveSession()!;

          expect(rebuilt).not.toBe(opened);
          expect(rebuilt.getLabel()).toBe("Continued chat");
          expect(replay.backend.loadSession).not.toHaveBeenCalled();
          expect(senderAndText(rebuilt)).toEqual([
            [USER_SENDER, "list the notes"],
            [AI_SENDER, "Two notes."],
          ]);
          expect(rebuilt.resendSavedHistoryOnNextTurn).toHaveBeenCalled();
          await mgr.shutdown();
        });

        it("rebuilds every tab when one chat's note cannot be read, leaving that chat unbound from its note (https://github.com/Brevilabs/obsidian-copilot-private/issues/742)", async () => {
          jest.useFakeTimers();
          getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: true });
          const broken = mockTFile({ path: "chats/agent__broken@20261012_214533.md" });
          const healthy = mockTFile({ path: "chats/agent__healthy@20261012_214540.md" });
          const app = buildApp();
          jest
            .mocked(app.vault.getAbstractFileByPath)
            .mockImplementation((path) => [broken, healthy].find((f) => f.path === path) ?? null);
          const mgr = buildManager({
            app,
            persistence: {
              saveSession: jest.fn(async (messages: AgentChatMessage[]) => ({
                path: messages[0].message === "broken" ? broken.path : healthy.path,
              })),
              loadFile: jest.fn(async (file: TFile) => {
                if (file === broken) throw new Error("Missing backendId in agent chat frontmatter");
                return {
                  backendId: "opencode",
                  sessionId: undefined,
                  projectId: GLOBAL_SCOPE,
                  messages: noteTurns,
                };
              }),
            },
            descriptor: buildDescriptor({
              createBackendProcess: () => buildReplayingBackend().backend,
            }),
          });
          for (const text of ["broken", "healthy"]) {
            const chat = await createWorkedSession(mgr);
            getSessionTestHandle(chat).setMessages(
              [
                { sender: USER_SENDER, message: text, isVisible: true, timestamp: asked },
              ] as AgentChatMessage[],
              true
            );
          }
          await jest.advanceTimersByTimeAsync(2000);

          await mgr.restartBackend("opencode", "managed skills changed");

          const [first, second] = mgr.getSessions();
          expect(mgr.getSessions()).toHaveLength(2);
          expect(mgr.getSessionSourcePath(first.internalId)).toBe("");
          expect(mgr.getSessionSourcePath(second.internalId)).toBe(healthy.path);
          await mgr.shutdown();
        });
      });

      it("keeps the replaced tab's title across the restart (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const mgr = buildManagerWithReplay();
        const first = await mgr.createSession();
        first.restoreLabel("Refactor the importer", "user");

        await mgr.restartBackend("opencode", "managed skills changed");

        expect(mgr.getActiveSession()?.getLabel()).toBe("Refactor the importer");
      });

      it("opens a fresh chat when the backend cannot replay the conversation", async () => {
        const mgr = buildManagerWithReplay({
          loadSession: jest.fn(async () => {
            throw new MethodUnsupportedError("session/load");
          }),
          resumeSession: jest.fn(async () => {
            throw new MethodUnsupportedError("session/resume");
          }),
        });
        const first = await mgr.createSession();
        const chatInputId = first.chatInputId;

        await mgr.restartBackend("opencode", "managed skills changed");

        const replacement = mgr.getActiveSession();
        expect(replacement).not.toBe(first);
        expect(replacement?.getBackendSessionId()).not.toBe(first.getBackendSessionId());
        expect(replacement?.chatInputId).toBe(chatInputId);
        expect(mgr.getSessions()).toHaveLength(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/945 waits for an asked agent's working turn before restarting its agent, then restarts", async () => {
        const mgr = buildManager();
        const asked = await mgr.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: { slug: "maya", prompt: "Maya" },
          observeSessionEvent: jest.fn(),
        });
        getSessionTestHandle(asked).setStatus("running");

        await mgr.restartBackend("opencode", "skills changed");
        expect(mockBackendShutdown).not.toHaveBeenCalled();
        expect(mgr.isBackendRestartPending("opencode")).toBe(true);

        const shutDown = new Promise<void>((resolve) =>
          mockBackendShutdown.mockImplementationOnce(async () => {
            resolve();
            return undefined;
          })
        );
        getSessionTestHandle(asked).setStatus("idle");
        await shutDown;

        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/945 restarts the asking chat's agent only after the asking chat's turn that passes the asked agent's reply on, not when the asked agent goes idle", async () => {
        const mgr = buildManager();
        const asking = await mgr.createSession("opencode");
        const asked = await mgr.startUnlistedSession({
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: { slug: "maya", prompt: "Maya" },
          observeSessionEvent: jest.fn(),
          askedFrom: "opencode",
        });
        getSessionTestHandle(asked).setStatus("running");
        await mgr.restartBackend("opencode", "skills changed");
        const restartNow = jest.spyOn(
          mgr as unknown as { restartBackendNow: () => Promise<void> },
          "restartBackendNow"
        );

        getSessionTestHandle(asked).setStatus("idle");
        expect(restartNow).not.toHaveBeenCalled();
        const shutDown = new Promise<void>((resolve) =>
          mockBackendShutdown.mockImplementationOnce(async () => {
            resolve();
            return undefined;
          })
        );
        getSessionTestHandle(asking).setStatus("running");
        getSessionTestHandle(asking).setStatus("idle");
        await shutDown;

        expect(restartNow).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/945 waits for an asked agent's working turn before restarting the agent of the chat that asked it", async () => {
        const mgr = buildManager({ otherDescriptors: [buildDescriptor({ id: "codex" })] });
        await mgr.createSession("opencode");
        const asked = await mgr.startUnlistedSession({
          backendId: "codex",
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: { slug: "maya", prompt: "Maya" },
          observeSessionEvent: jest.fn(),
          askedFrom: "opencode",
        });
        getSessionTestHandle(asked).setStatus("running");

        await mgr.restartBackend("opencode", "skills changed");

        expect(mgr.isBackendRestartPending("opencode")).toBe(true);
        expect(mockBackendShutdown).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/945 restarts the asking chat's agent once a working asked agent's chat closes without a reply to pass on, as when the asking chat's tab closes", async () => {
        const mgr = buildManager({ otherDescriptors: [buildDescriptor({ id: "codex" })] });
        await mgr.createSession("opencode");
        const asked = await mgr.startUnlistedSession({
          backendId: "codex",
          projectId: GLOBAL_SCOPE,
          mode: null,
          agent: { slug: "maya", prompt: "Maya" },
          observeSessionEvent: jest.fn(),
          askedFrom: "opencode",
        });
        getSessionTestHandle(asked).setStatus("running");
        await mgr.restartBackend("opencode", "skills changed");
        const shutDown = new Promise<void>((resolve) =>
          mockBackendShutdown.mockImplementationOnce(async () => {
            resolve();
            return undefined;
          })
        );

        getSessionTestHandle(asked).setStatus("closed");
        await shutDown;

        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
      });

      it("defers restart until an active turn leaves running", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        getSessionTestHandle(first).setStatus("running");

        await expect(mgr.restartBackend("opencode", "skills changed")).resolves.toBe(true);
        expect(mockBackendShutdown).not.toHaveBeenCalled();

        getSessionTestHandle(first).setStatus("idle");
        await flushTimers();

        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
        expect(mgr.getActiveSession()).not.toBe(first);
        expect(mgr.getActiveSession()?.backendId).toBe("opencode");
      });

      it("restarts at once while only a background command runs, since a command may never end (https://github.com/Brevilabs/obsidian-copilot-private/issues/175)", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        getSessionTestHandle(first).setTaskStatuses(["running"], ["command"]);

        await mgr.restartBackend("opencode", "skills changed");

        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
      });

      it("holds a Reload while a background subagent runs and restarts after the reply the agent starts once it ends, even with a background command still running (https://github.com/Brevilabs/obsidian-copilot-private/issues/175)", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        const handle = getSessionTestHandle(first);
        handle.setTaskStatuses(["running", "running"], ["subagent", "command"]);
        await mgr.noteSpawnConfigChanged("opencode", "skills changed");

        await mgr.applyHeldConfigChange("opencode");
        handle.setTaskStatuses(["completed", "running"], ["subagent", "command"]);
        handle.setStatus("running");
        expect(mgr.hasHeldConfigChange("opencode")).toBe(true);

        const shutDown = new Promise<void>((resolve) =>
          mockBackendShutdown.mockImplementationOnce(async () => {
            resolve();
            return undefined;
          })
        );
        handle.setStatus("idle");
        await shutDown;

        expect(mgr.hasHeldConfigChange("opencode")).toBe(false);
        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
      });

      it("runs a held Reload once an idle chat's connection drops while its subagent runs, since no reply about the subagent can follow (https://github.com/Brevilabs/obsidian-copilot-private/issues/175)", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        const handle = getSessionTestHandle(first);
        handle.setTaskStatuses(["running"]);
        await mgr.noteSpawnConfigChanged("opencode", "skills changed");
        await mgr.applyHeldConfigChange("opencode");
        expect(mockBackendShutdown).not.toHaveBeenCalled();

        const shutDown = new Promise<void>((resolve) =>
          mockBackendShutdown.mockImplementationOnce(async () => {
            resolve();
            return undefined;
          })
        );
        handle.setTaskStatuses(["stopped"]);
        handle.disconnect();
        await shutDown;

        expect(mgr.hasHeldConfigChange("opencode")).toBe(false);
        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/121 interrupts a busy turn when a privacy-boundary restart cannot be deferred", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        getSessionTestHandle(first).setStatus("running");

        await expect(
          mgr.restartBackend("opencode", "Miyo Search scope changed", { deferWhileBusy: false })
        ).resolves.toBe(true);

        expect(mockSessionCancel).toHaveBeenCalledWith();
        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
        expect(mgr.getActiveSession()).not.toBe(first);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/121 runs a non-deferrable restart immediately even with a held config change (https://github.com/Brevilabs/obsidian-copilot-private/issues/475)", async () => {
        const mgr = buildManager();
        await mgr.createSession();

        await mgr.noteSpawnConfigChanged("opencode", "managed skills changed");
        await mgr.restartBackend("opencode", "Miyo Search scope changed", {
          deferWhileBusy: false,
        });

        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
        expect(mgr.hasHeldConfigChange("opencode")).toBe(false);
      });

      it("queues a second concurrent restart so the latest settings are not lost", async () => {
        const mgr = buildManager();
        await mgr.createSession();
        const shutdown = holdNextBackendShutdown();

        const first = mgr.restartBackend("opencode", "byok save #1");
        await shutdown.started;
        const second = mgr.restartBackend("opencode", "byok save #2");
        shutdown.release();
        await Promise.all([first, second]);
        await flushTimers();

        expect(mockBackendShutdown).toHaveBeenCalledTimes(2);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/121 keeps a queued privacy-boundary restart non-deferrable", async () => {
        const mgr = buildManager();
        await mgr.createSession();
        sessionCreateSpy.mockImplementationOnce((opts) => {
          const replacement = makeMockSession({
            internalId: opts.internalId,
            chatInputId: opts.chatInputId,
            backendId: opts.backendId,
            projectId: opts.projectId,
          });
          getSessionTestHandle(replacement).setStatus("running");
          return replacement;
        });
        const shutdown = holdNextBackendShutdown();

        const ordinaryRestart = mgr.restartBackend("opencode", "managed env changed");
        await shutdown.started;
        const privacyRestart = mgr.restartBackend("opencode", "Miyo Search scope changed", {
          deferWhileBusy: false,
        });
        shutdown.release();
        await Promise.all([ordinaryRestart, privacyRestart]);
        await flushTimers();

        expect(mockBackendShutdown).toHaveBeenCalledTimes(2);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/561 restarts after the failed turn settles and keeps its user message and clear error", async () => {
        const mgr = buildManagerWithReplay();
        const first = await mgr.createSession();
        const firstHandle = getSessionTestHandle(first);
        firstHandle.setStatus("running");

        mockUnhealthyHandler?.();
        expect(mockBackendShutdown).not.toHaveBeenCalled();

        const failedTurn = [
          { message: "Summarize this note" },
          {
            message: "OpenCode's internal service stopped. Please try again.",
            isErrorMessage: true,
          },
        ];
        firstHandle.setMessages(failedTurn, true);
        firstHandle.setStatus("error");
        await flushTimers();

        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
        expect(mgr.getActiveSession()).not.toBe(first);
        expect(
          mgr
            .getActiveSession()
            ?.store.getDisplayMessages()
            .map((m) => m.message)
        ).toEqual(failedTurn.map((m) => m.message));
        expect(mgr.getActiveSession()?.store.getDisplayMessages().at(-1)?.isErrorMessage).toBe(
          true
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/561 keeps failed turns from two chats sharing the same OpenCode process", async () => {
        const mgr = buildManagerWithReplay();
        const first = await mgr.createSession();
        const second = await mgr.createSession();
        getSessionTestHandle(first).setStatus("running");
        getSessionTestHandle(second).setStatus("running");

        mockUnhealthyHandler?.();
        const firstMessages = [
          { message: "First question" },
          { message: "Internal error: Internal service failure", isErrorMessage: true },
        ];
        const secondMessages = [
          { message: "Second question" },
          {
            message: "OpenCode's internal service stopped. Please try again.",
            isErrorMessage: true,
          },
        ];
        getSessionTestHandle(first).setMessages(firstMessages);
        getSessionTestHandle(first).setStatus("error");
        expect(mockBackendShutdown).not.toHaveBeenCalled();
        getSessionTestHandle(second).setMessages(secondMessages);
        getSessionTestHandle(second).setStatus("error");
        await flushTimers();

        const replaced = mgr.getSessions();
        expect(mockBackendShutdown).toHaveBeenCalledTimes(1);
        expect(
          replaced
            .find((s) => s.chatInputId === first.chatInputId)
            ?.store.getDisplayMessages()
            .map((m) => m.message)
        ).toEqual(firstMessages.map((m) => m.message));
        expect(
          replaced
            .find((s) => s.chatInputId === second.chatInputId)
            ?.store.getDisplayMessages()
            .map((m) => m.message)
        ).toEqual(secondMessages.map((m) => m.message));
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/561 leaves ordinary restarts to replay the backend transcript", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        getSessionTestHandle(first).setMessages([{ message: "Local draft transcript" }]);

        await mgr.restartBackend("opencode", "models changed");

        expect(mgr.getActiveSession()?.store.getDisplayMessages()).toEqual([]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/561 keeps a fresh fallback free of messages the new backend never received", async () => {
        const mgr = buildManager();
        const first = await mgr.createSession();
        const handle = getSessionTestHandle(first);
        handle.setStatus("running");
        mockUnhealthyHandler?.();
        handle.setMessages([
          { message: "Unsaved prompt" },
          { message: "OpenCode's internal service stopped. Please try again." },
        ]);
        handle.setStatus("error");
        await flushTimers();

        expect(mgr.getActiveSession()?.getBackendSessionId()).not.toBe(first.getBackendSessionId());
        expect(mgr.getActiveSession()?.store.getDisplayMessages()).toEqual([]);
      });

      it("keeps the shown chat without a sent message open while a restart rebuilds it beside a chat the user sent a message in for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const mgr = buildManager();
        const shown = await mgr.createSession();
        const setShownDraft = (input: string) =>
          mgr.drafts.update(shown.chatInputId, (draft) => ({ ...draft, input }));
        setShownDraft("keeps the chat open while the next one is created");
        const worked = await createWorkedSession(mgr);
        mgr.setActiveSession(shown.internalId);
        setShownDraft("");

        await expect(mgr.restartBackend("opencode", "skills changed")).resolves.toBe(true);

        const rebuilt = mgr.getSessions();
        expect(rebuilt.map((s) => s.chatInputId)).toEqual([shown.chatInputId, worked.chatInputId]);
        expect(mgr.getActiveSession()?.chatInputId).toBe(shown.chatInputId);
      });
    });

    describe("onInstallStateChanged()", () => {
      function buildInstallStateManager(opts: {
        installState: InstallState;
        refreshResult?: Promise<void> | null;
      }) {
        let installState = opts.installState;
        const preloader = {
          preload: jest.fn(async () => undefined),
          refresh: jest.fn(() => opts.refreshResult ?? null),
          clearCached: jest.fn(),
        };
        const mgr = buildManager({
          descriptor: buildDescriptor({ getInstallState: jest.fn(() => installState) }),
          preloader,
        });
        return {
          mgr,
          preloader,
          setInstallState: (state: InstallState) => (installState = state),
        };
      }

      it("preloads a freshly-installed backend that was never probed", async () => {
        const { mgr, preloader } = buildInstallStateManager({
          installState: { kind: "ready", source: "custom" },
        });

        await mgr.onInstallStateChanged("opencode");

        expect(preloader.preload).toHaveBeenCalledWith("opencode");
        expect(preloader.clearCached).not.toHaveBeenCalled();
        expect(mockBackendShutdown).not.toHaveBeenCalled();
      });

      it("refreshes a warm probe against the new binary without a fresh preload", async () => {
        const { mgr, preloader } = buildInstallStateManager({
          installState: { kind: "ready", source: "custom" },
          refreshResult: Promise.resolve(),
        });

        await mgr.onInstallStateChanged("opencode");

        expect(preloader.refresh).toHaveBeenCalledWith("opencode");
        expect(preloader.preload).not.toHaveBeenCalled();
      });

      it("restarts a live backend against the new binary", async () => {
        const { mgr, preloader } = buildInstallStateManager({
          installState: { kind: "ready", source: "custom" },
        });
        await mgr.createSession();
        mockBackendShutdown.mockClear();
        preloader.preload.mockClear();

        await mgr.onInstallStateChanged("opencode");

        expect(mockBackendShutdown).toHaveBeenCalled();
        expect(preloader.preload).toHaveBeenCalledWith("opencode");
      });

      it.each([
        [
          "resuming them",
          {
            loadSession: jest.fn(async ({ sessionId }: { sessionId: string }) => ({
              sessionId,
              state: { model: null, mode: null },
            })),
          },
        ],
        ["starting them fresh", {}],
      ])(
        "keeps another agent's selected chat selected while the changed agent rebuilds its chats by %s (https://github.com/Brevilabs/obsidian-copilot-private/issues/877)",
        async (_, backendOverrides) => {
          const mgr = buildManager({
            descriptor: buildDescriptor({
              createBackendProcess: () => ({ ...makeMockBackendProcess(), ...backendOverrides }),
            }),
            otherDescriptors: [buildDescriptor({ id: "codex" })],
          });
          const rebuilt = await createWorkedSession(mgr, "opencode");
          const selectedChat = await createWorkedSession(mgr, "codex");
          const selected: (string | null)[] = [];
          mgr.subscribe(() => selected.push(mgr.getActiveSession()?.chatInputId ?? null));

          await mgr.onInstallStateChanged("opencode");

          expect(mockBackendShutdown).toHaveBeenCalled();
          expect(new Set(selected)).toEqual(new Set([selectedChat.chatInputId]));
          expect(mgr.getSessions().map((s) => s.chatInputId)).toContain(rebuilt.chatInputId);
        }
      );

      it("tears down and drops the warm probe when the binary is no longer available", async () => {
        const { mgr, preloader, setInstallState } = buildInstallStateManager({
          installState: { kind: "ready", source: "custom" },
        });
        await mgr.createSession();
        mockBackendShutdown.mockClear();
        sessionCreateSpy.mockClear();

        setInstallState({ kind: "absent" });
        await mgr.onInstallStateChanged("opencode");

        expect(mockBackendShutdown).toHaveBeenCalled();
        expect(sessionCreateSpy).not.toHaveBeenCalled();
        expect(preloader.clearCached).toHaveBeenCalledWith("opencode");
        expect(preloader.preload).not.toHaveBeenCalled();
      });

      it("clears a settled preload status when the backend becomes absent", async () => {
        const { mgr, setInstallState } = buildInstallStateManager({
          installState: { kind: "ready", source: "custom" },
        });
        mgr.registerPreload("opencode", Promise.resolve());
        await Promise.resolve();
        expect(mgr.getPreloadStatus("opencode")).toBe("ready");

        setInstallState({ kind: "absent" });
        await mgr.onInstallStateChanged("opencode");

        expect(mgr.getPreloadStatus("opencode")).toBe("absent");
      });

      it("keeps the preload status when the backend becomes incompatible", async () => {
        const { mgr, setInstallState } = buildInstallStateManager({
          installState: { kind: "ready", source: "custom" },
        });
        mgr.registerPreload("opencode", Promise.resolve());
        await Promise.resolve();

        setInstallState({
          kind: "incompatible",
          source: "custom",
          currentVersion: "1.0.0",
          minVersion: "2.0.0",
          message: "too old",
        });
        await mgr.onInstallStateChanged("opencode");

        expect(mgr.getPreloadStatus("opencode")).toBe("ready");
      });

      it("keeps live and warm backend state while a compatibility check is in flight", async () => {
        const { mgr, preloader } = buildInstallStateManager({
          installState: { kind: "checking", source: "custom" },
        });
        await mgr.createSession();
        mockBackendShutdown.mockClear();

        await mgr.onInstallStateChanged("opencode");

        expect(mockBackendShutdown).not.toHaveBeenCalled();
        expect(preloader.clearCached).not.toHaveBeenCalled();
        expect(preloader.refresh).not.toHaveBeenCalled();
        expect(preloader.preload).not.toHaveBeenCalled();
      });
    });

    describe("registerPreload()", () => {
      it("moves a backend from pending to ready once the preload resolves", async () => {
        const mgr = buildManager();
        let resolve!: () => void;
        const promise = new Promise<void>((res) => {
          resolve = res;
        });
        mgr.registerPreload("opencode", promise);
        expect(mgr.getPreloadStatus("opencode")).toBe("pending");
        expect(mgr.isPreloadReady("opencode")).toBe(false);
        resolve();
        await promise;
        await Promise.resolve();
        expect(mgr.getPreloadStatus("opencode")).toBe("ready");
        expect(mgr.isPreloadReady("opencode")).toBe(true);
      });

      it("moves a backend from pending to error when the preload rejects yet still reports ready so chat unblocks", async () => {
        const mgr = buildManager();
        mgr.registerPreload(
          "opencode",
          Promise.reject(new Error("preload failed")).catch((e) => {
            throw e;
          })
        );
        await flushTimers();
        expect(mgr.getPreloadStatus("opencode")).toBe("error");
        expect(mgr.isPreloadReady("opencode")).toBe(true);
      });
    });

    describe("isPreloadReady()", () => {
      it("treats a backend with no registered preload as ready", () => {
        expect(buildManager().isPreloadReady("opencode")).toBe(true);
      });
    });

    describe("getPreloadStatus()", () => {
      it("reports absent for a backend with no registered preload", () => {
        expect(buildManager().getPreloadStatus("opencode")).toBe("absent");
      });
    });

    describe("getCachedModelCatalog()", () => {
      it("returns the catalog owned by the preloader's probe", () => {
        const catalog = modelCatalog("catalog");
        const mgr = buildManager({ preloader: { getCachedModelCatalog: jest.fn(() => catalog) } });

        expect(mgr.getCachedModelCatalog("opencode")).toBe(catalog);
      });
    });

    describe("getModelCacheSignature()", () => {
      it("is stable when shared discovery is unchanged", () => {
        const catalog = modelCatalog("catalog");
        const first = buildManager({ preloader: { getCachedModelCatalog: () => catalog } });
        const second = buildManager({ preloader: { getCachedModelCatalog: () => catalog } });

        expect(first.getModelCacheSignature("opencode")).toBe(
          second.getModelCacheSignature("opencode")
        );
      });

      it("changes when shared model discovery changes", () => {
        const first = buildManager({
          preloader: { getCachedModelCatalog: () => modelCatalog("first-catalog") },
        });
        const second = buildManager({
          preloader: { getCachedModelCatalog: () => modelCatalog("second-catalog") },
        });

        expect(first.getModelCacheSignature("opencode")).not.toBe(
          second.getModelCacheSignature("opencode")
        );
      });
    });

    describe("getSeedSelection()", () => {
      function buildManagerWithOffered(
        offered:
          | readonly (string | { baseModelId: string; credentialState: "ok" | "missing_key" })[]
          | undefined,
        saved: { baseModelId: string; effort: string | null } | null,
        routesCopilotModels = false
      ): AgentSessionManager {
        mockSavedDefault(saved);
        return buildManager({
          descriptor: buildDescriptor(
            offered
              ? {
                  routesCopilotModels,
                  getEnabledModelEntries: () =>
                    offered.map((entry) =>
                      typeof entry === "string"
                        ? { baseModelId: entry, name: entry, credentialState: "ok" }
                        : { ...entry, name: entry.baseModelId }
                    ),
                }
              : {}
          ),
        });
      }

      it("returns null when nothing has been saved", () => {
        expect(
          buildManagerWithOffered(["copilot-plus/flash"], null).getSeedSelection("opencode")
        ).toBeNull();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 seeds the first enabled model with a working key when nothing is saved for a backend that may only run enabled models", () => {
        const mgr = buildManagerWithOffered(
          [
            { baseModelId: "byok/gpt-5.6", credentialState: "missing_key" },
            "copilot-plus/flash",
            "copilot-plus/glm-5.2",
          ],
          null,
          true
        );

        expect(mgr.getSeedSelection("opencode")).toEqual({
          baseModelId: "copilot-plus/flash",
          effort: null,
        });
        expect(Notice).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 seeds nothing, even from a saved default, when a backend that may only run enabled models has none enabled", () => {
        const mgr = buildManagerWithOffered(
          [],
          { baseModelId: "copilot-plus/glm-5.2", effort: null },
          true
        );

        expect(mgr.getSeedSelection("opencode")).toBeNull();
      });

      it("returns the saved selection while its model is still offered", () => {
        const saved = { baseModelId: "copilot-plus/glm-5.2", effort: "high" };

        expect(
          buildManagerWithOffered(
            ["copilot-plus/flash", "copilot-plus/glm-5.2"],
            saved
          ).getSeedSelection("opencode")
        ).toEqual(saved);
      });

      it.each([
        {
          name: "prefers a carried-over selection over the saved default while its model is offered",
          offered: ["copilot-plus/flash", "copilot-plus/glm-5.2"],
          saved: { baseModelId: "copilot-plus/flash", effort: "low" },
          preferred: { baseModelId: "copilot-plus/glm-5.2", effort: "high" },
          expected: { baseModelId: "copilot-plus/glm-5.2", effort: "high" },
        },
        {
          name: "falls back to the saved default when the carried-over model is no longer offered",
          offered: ["copilot-plus/flash"],
          saved: { baseModelId: "copilot-plus/flash", effort: "low" },
          preferred: { baseModelId: "copilot-plus/glm-5.2", effort: "high" },
          expected: { baseModelId: "copilot-plus/flash", effort: "low" },
        },
        {
          name: "stands in with an enabled model when the carried-over model was turned off and no saved default can replace it",
          offered: ["copilot-plus/flash"],
          saved: null,
          preferred: { baseModelId: "copilot-plus/glm-5.2", effort: "high" },
          expected: { baseModelId: "copilot-plus/flash", effort: null },
        },
        {
          name: "returns null when there is neither a carried-over selection nor a saved default",
          offered: ["copilot-plus/flash"],
          saved: null,
          preferred: undefined,
          expected: null,
        },
      ] as {
        name: string;
        offered: string[];
        saved: { baseModelId: string; effort: string } | null;
        preferred: { baseModelId: string; effort: string } | undefined;
        expected: { baseModelId: string; effort: string | null } | null;
      }[])("$name (https://github.com/logancyang/obsidian-copilot/issues/3319)", (testCase) => {
        const mgr = buildManagerWithOffered(testCase.offered, testCase.saved);

        expect(mgr.getSeedSelection("opencode", testCase.preferred)).toEqual(testCase.expected);
      });

      it("seeds the first enabled model when the saved one is no longer offered, so no prompt goes to the agent's own fallback (https://github.com/Brevilabs/obsidian-copilot-private/issues/474)", () => {
        const mgr = buildManagerWithOffered(["copilot-plus/flash", "copilot-plus/glm-5.2"], {
          baseModelId: "copilot-plus/minimax-m2.7",
          effort: "high",
        });

        expect(mgr.getSeedSelection("opencode")).toEqual({
          baseModelId: "copilot-plus/flash",
          effort: null,
        });
      });

      it("uses a credential-ready fallback and reports the substitution when the saved model has no key (https://github.com/Brevilabs/obsidian-copilot-private/issues/474)", () => {
        const mgr = buildManagerWithOffered(
          [{ baseModelId: "byok/gpt-5.6", credentialState: "missing_key" }, "copilot-plus/flash"],
          { baseModelId: "byok/gpt-5.6", effort: "high" }
        );

        expect(mgr.getSeedSelection("opencode")).toEqual({
          baseModelId: "copilot-plus/flash",
          effort: null,
        });
        expect((Notice as unknown as jest.Mock).mock.calls.at(-1)?.[0]).toBe(
          "opencode couldn't use gpt-5.6. Using copilot-plus/flash instead."
        );
      });

      it("returns null and reports the unavailable selection when no enabled model is runnable (https://github.com/Brevilabs/obsidian-copilot-private/issues/474)", () => {
        const mgr = buildManagerWithOffered(
          [{ baseModelId: "byok/gpt-5.6", credentialState: "missing_key" }],
          { baseModelId: "copilot-plus/minimax-m2.7", effort: null }
        );

        expect(mgr.getSeedSelection("opencode")).toBeNull();
        expect(noticeMock.mock.calls.at(-1)?.[0]).toBe(
          "opencode couldn't use minimax-m2.7. Enable a model opencode can run."
        );
      });

      it("reports an unavailable model once, not on every selection read (https://github.com/Brevilabs/obsidian-copilot-private/issues/474)", () => {
        const mgr = buildManagerWithOffered(["copilot-plus/flash"], {
          baseModelId: "copilot-plus/minimax-m2.7",
          effort: null,
        });

        mgr.getSeedSelection("opencode");
        mgr.getSeedSelection("opencode");

        expect(Notice).toHaveBeenCalledTimes(1);
        expect(noticeMock.mock.calls[0][0]).toContain("minimax-m2.7");
        expect(noticeMock.mock.calls[0][0]).toContain("copilot-plus/flash");
      });

      it("reports each unavailable model once (https://github.com/Brevilabs/obsidian-copilot-private/issues/474)", () => {
        const mgr = buildManagerWithOffered(["copilot-plus/flash"], {
          baseModelId: "copilot-plus/model-a",
          effort: null,
        });
        mgr.getSeedSelection("opencode");
        expect(noticeMock.mock.calls.at(-1)?.[0]).toContain("model-a");

        mockSavedDefault({ baseModelId: "copilot-plus/model-b", effort: null });
        mgr.getSeedSelection("opencode");

        expect(Notice).toHaveBeenCalledTimes(2);
        expect(noticeMock.mock.calls.at(-1)?.[0]).toContain("model-b");
      });

      it("reports when a restarted chat falls back to the saved default (https://github.com/logancyang/obsidian-copilot/issues/3319)", () => {
        const saved = { baseModelId: "copilot-plus/flash", effort: "low" };
        const mgr = buildManagerWithOffered([saved.baseModelId], saved);

        expect(
          mgr.getSeedSelection("opencode", {
            baseModelId: "copilot-plus/minimax-m2.7",
            effort: "high",
          })
        ).toEqual(saved);
        expect((Notice as unknown as jest.Mock).mock.calls.at(-1)?.[0]).toBe(
          "opencode couldn't use minimax-m2.7. Using copilot-plus/flash instead."
        );
      });

      it("reports the same unavailable model only once across open-chat and saved-default reads (https://github.com/logancyang/obsidian-copilot/issues/3319)", () => {
        const mgr = buildManagerWithOffered(["copilot-plus/flash"], null);
        const unavailable = {
          baseModelId: "copilot-plus/minimax-m2.7",
          effort: null,
        };
        mgr.getSeedSelection("opencode", unavailable);

        mockSavedDefault(unavailable);
        mgr.getSeedSelection("opencode");

        expect(Notice).toHaveBeenCalledTimes(1);
      });

      it("returns null when the enabled list is empty rather than reapplying the model the user just disabled (https://github.com/logancyang/obsidian-copilot/issues/3319)", () => {
        const saved = { baseModelId: "copilot-plus/glm-5.2", effort: null };
        const mgr = buildManagerWithOffered([], saved);

        expect(mgr.getSeedSelection("opencode")).toBeNull();
        expect(Notice).toHaveBeenCalledTimes(1);
      });

      it("keeps the saved selection when the backend publishes no enabled-model list (https://github.com/Brevilabs/obsidian-copilot-private/issues/474)", () => {
        const saved = { baseModelId: "copilot-plus/glm-5.2", effort: null };
        const mgr = buildManagerWithOffered(undefined, saved);

        expect(mgr.getSeedSelection("opencode")).toEqual(saved);
        expect(Notice).not.toHaveBeenCalled();
      });

      it("leaves the saved preference on disk so settings can still clear it (https://github.com/Brevilabs/obsidian-copilot-private/issues/474)", () => {
        const saved = { baseModelId: "copilot-plus/minimax-m2.7", effort: null };
        const mgr = buildManagerWithOffered(["copilot-plus/flash"], saved);

        expect(mgr.getSeedSelection("opencode")).toEqual({
          baseModelId: "copilot-plus/flash",
          effort: null,
        });
        expect(mgr.getDefaultSelection("opencode")).toEqual(saved);
      });
    });

    describe("applySelection()", () => {
      it("no-ops when no session is active", async () => {
        const mgr = buildManager();
        await expect(
          mgr.applySelection({ effort: "high" }, { expectBackendId: "opencode" })
        ).resolves.toBeUndefined();
      });

      it("no-ops when the active session is on a different backend", async () => {
        const mgr = buildManager();
        await mgr.createSession();
        await expect(
          mgr.applySelection({ effort: "high" }, { expectBackendId: "claude" })
        ).resolves.toBeUndefined();
      });

      it("delegates dispatch to descriptor.applySelection with the resolved selection", async () => {
        const applySelection = jest.fn(async () => {});
        const mgr = buildManager({ descriptor: buildApplySelectionDescriptor(applySelection) });
        const entry = {
          baseModelId: "anthropic/sonnet",
          name: "Sonnet",
          provider: "anthropic",
          effortOptions: [
            { value: null, label: "Default" },
            { value: "high", label: "High" },
          ],
        };
        sessionCreateSpy.mockImplementationOnce((opts) => {
          const s = makeMockSession({ internalId: opts.internalId, backendId: opts.backendId });
          (s as unknown as { getState: () => unknown }).getState = () => ({
            model: {
              current: { baseModelId: entry.baseModelId, effort: null },
              availableModels: [entry],
            },
            mode: null,
          });
          return s;
        });
        const session = await mgr.createSession();

        setSettingsMock.mockClear();
        await mgr.applySelection({ effort: "high" }, { expectBackendId: "opencode" });
        expect(applySelection).toHaveBeenCalledWith(session, {
          baseModelId: "anthropic/sonnet",
          effort: "high",
        });
        expect(readPersistedDefault(setSettingsMock, "opencode")).toBeUndefined();

        applySelection.mockClear();
        setSettingsMock.mockClear();
        await mgr.applySelection({ baseModelId: "anthropic/opus", effort: null });
        expect(applySelection).toHaveBeenCalledWith(session, {
          baseModelId: "anthropic/opus",
          effort: null,
        });
        expect(readPersistedDefault(setSettingsMock, "opencode")).toBeUndefined();
      });
    });

    describe("applyMode()", () => {
      function buildModeManager(
        getModeMapping: BackendDescriptor["getModeMapping"]
      ): AgentSessionManager {
        return buildManager({
          descriptor: buildDescriptor({ id: "claude", displayName: "Claude", getModeMapping }),
        });
      }

      it("refreshes a state-independent native mapping before dispatch", async () => {
        const manager = buildModeManager(() => ({
          kind: "setMode",
          canonical: { default: "default", plan: "plan", auto: "auto" },
        }));
        const session = await manager.createSession("claude");

        await manager.applyMode("claude", "auto", {
          kind: "setMode",
          nativeId: "bypassPermissions",
        });

        expect(session.setMode).toHaveBeenCalledWith("auto");
      });

      it("uses the translated spec when the mapping requires live backend state", async () => {
        const manager = buildModeManager((modeState) =>
          modeState
            ? {
                kind: "setMode",
                canonical: { default: "default", plan: "plan", auto: "full-access" },
              }
            : null
        );
        const session = await manager.createSession("claude");

        await manager.applyMode("claude", "auto", {
          kind: "setMode",
          nativeId: "cached-auto",
        });

        expect(session.setMode).toHaveBeenCalledWith("cached-auto");
      });

      it("preserves Codex approval mode ids without an inventory (https://github.com/logancyang/obsidian-copilot/issues/2916)", async () => {
        const manager = buildModeManager(buildCodexModeMapping);
        const session = await manager.createSession("claude");

        for (const [mode, nativeId] of [
          ["default", "read-only"],
          ["auto", "agent"],
        ] as const) {
          await manager.applyMode("claude", mode, { kind: "setMode", nativeId });
        }

        expect(session.setMode).toHaveBeenNthCalledWith(1, "read-only");
        expect(session.setMode).toHaveBeenNthCalledWith(2, "agent");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/551 applies both Codex Plan settings without replacing the translated choice", async () => {
        const manager = buildModeManager(buildCodexModeMapping);
        const session = await manager.createSession("claude");

        await manager.applyMode("claude", "plan", {
          kind: "sequence",
          steps: [
            { kind: "setMode", nativeId: "agent" },
            { kind: "setConfigOption", configId: "collaboration_mode", value: "plan" },
          ],
        });

        expect(session.setMode).toHaveBeenCalledWith("agent");
        expect(session.setConfigOption).toHaveBeenCalledWith("collaboration_mode", "plan");
      });
    });

    describe("saveActiveSession()", () => {
      it(`writes the time of the chat's last reply into its note, even when the reply's text was saved before its turn ended (${ISSUE_1135})`, async () => {
        const { mgr, saveSession } = savedNoteFixture(true);
        const session = await mgr.createSession();
        const handle = getSessionTestHandle(session);
        handle.setMessages([{ message: "Question" }, { message: "Answer" }]);
        await mgr.saveActiveSession();
        const repliedAt = 1_760_000_000_000;
        jest.setSystemTime(repliedAt);

        endTurn(session);
        await jest.advanceTimersByTimeAsync(2000);

        expect(saveSession).toHaveBeenLastCalledWith(
          expect.anything(),
          session.backendId,
          expect.objectContaining({ lastReplyAt: repliedAt })
        );
      });

      it("persists the active chat's messages and returns the saved note path", async () => {
        const { mgr, saveSession } = savedNoteFixture();
        const session = await mgr.createSession();
        const messages = [{ message: "Question" }, { message: "Answer" }];
        getSessionTestHandle(session).setMessages(messages);

        await expect(mgr.saveActiveSession()).resolves.toEqual({ path: "chats/saved.md" });

        expect(saveSession).toHaveBeenCalledWith(messages, session.backendId, expect.anything());
      });

      it("records the custom agent the chat runs as in its note", async () => {
        const { mgr, saveSession } = savedNoteFixture();
        const session = await mgr.createSession(
          undefined,
          GLOBAL_SCOPE,
          undefined,
          undefined,
          "coco"
        );
        getSessionTestHandle(session).setMessages([{ message: "What do you handle?" }]);

        await mgr.saveActiveSession();

        expect(saveSession).toHaveBeenCalledWith(
          expect.anything(),
          session.backendId,
          expect.objectContaining({ agent: "coco" })
        );
      });

      it("saves again when the last reply gains a tool call without new text, so its note lists that tool (https://github.com/Brevilabs/obsidian-copilot-private/issues/906)", async () => {
        const { mgr, saveSession } = savedNoteFixture();
        const session = await mgr.createSession();
        const handle = getSessionTestHandle(session);
        handle.setMessages([{ message: "Question" }, { message: "Answer" }]);
        await mgr.saveActiveSession();
        const withTool = [
          { message: "Question" },
          {
            message: "Answer",
            parts: [{ kind: "tool_call", id: "tc1", title: "Edit a.md", status: "completed" }],
          },
        ];
        handle.setMessages(withTool);

        await mgr.saveActiveSession();

        expect(saveSession).toHaveBeenCalledTimes(2);
        expect(saveSession).toHaveBeenLastCalledWith(
          withTool,
          session.backendId,
          expect.anything()
        );
        await mgr.shutdown();
      });

      it("saves again when the last reply gains the rules a custom agent saved after its text, so its note keeps the save lines (https://github.com/Brevilabs/obsidian-copilot-private/issues/942)", async () => {
        const { mgr, saveSession } = savedNoteFixture();
        const session = await mgr.createSession();
        const handle = getSessionTestHandle(session);
        handle.setMessages([{ message: "Remember this." }, { message: "Got it." }]);
        await mgr.saveActiveSession();
        const withSave = [
          { message: "Remember this." },
          {
            message: "Got it.",
            memorySaves: [
              {
                agentName: "Coco",
                memoryPath: "copilot/teammates/coco/MEMORY.md",
                rule: "Be brief.",
              },
            ],
          },
        ];
        handle.setMessages(withSave);

        await mgr.saveActiveSession();

        expect(saveSession).toHaveBeenCalledTimes(2);
        expect(saveSession).toHaveBeenLastCalledWith(
          withSave,
          session.backendId,
          expect.anything()
        );
        await mgr.shutdown();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/941 saves the chat's card states with its note, and saves again when only a card's state changes", async () => {
        const { mgr, saveSession } = savedNoteFixture();
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([
          { message: "Draft one." },
          { message: "Here." },
        ]);
        const shown = { "teammate-draft": { draft: { name: "Nora" } } };
        jest.mocked(session.getNoteChatStates).mockReturnValue(shown);
        await mgr.saveActiveSession();
        jest.mocked(session.getNoteChatStates).mockReturnValue(NO_SAVED_CHAT_STATES);

        await mgr.saveActiveSession();

        expect(saveSession).toHaveBeenCalledTimes(2);
        expect(saveSession).toHaveBeenNthCalledWith(
          1,
          expect.anything(),
          session.backendId,
          expect.objectContaining({ chatStates: shown })
        );
        expect(saveSession).toHaveBeenLastCalledWith(
          expect.anything(),
          session.backendId,
          expect.objectContaining({ chatStates: NO_SAVED_CHAT_STATES })
        );
        await mgr.shutdown();
      });

      it("saves again when an earlier message's @-mentioned agent finishes, so its note keeps the run's status (https://github.com/Brevilabs/obsidian-copilot-private/issues/944)", async () => {
        const { mgr, saveSession } = savedNoteFixture();
        const session = await mgr.createSession();
        const handle = getSessionTestHandle(session);
        const working = { id: "m1", agent: "maya", name: "Maya", status: "working", startedAt: 1 };
        const asked = { message: "@Maya review", agentMentions: [working] };
        handle.setMessages([asked, { message: "Asked Maya." }, { message: "Unrelated" }]);
        await mgr.saveActiveSession();
        const finished = [
          { ...asked, agentMentions: [{ ...working, status: "finished" }] },
          { message: "Asked Maya." },
          { message: "Unrelated" },
        ];
        handle.setMessages(finished);

        await mgr.saveActiveSession();

        expect(saveSession).toHaveBeenCalledTimes(2);
        expect(saveSession).toHaveBeenLastCalledWith(
          finished,
          session.backendId,
          expect.anything()
        );
        await mgr.shutdown();
      });

      it("persists changes during the first manual save for https://github.com/logancyang/obsidian-copilot/issues/3225", async () => {
        const { mgr, saveSession } = savedNoteFixture();
        let finishSave!: (result: { path: string }) => void;
        saveSession.mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              finishSave = resolve;
            })
        );
        const session = await mgr.createSession();
        const handle = getSessionTestHandle(session);
        handle.setMessages([{ message: "Question" }, { message: "Partial answer" }], true);
        const saving = mgr.saveActiveSession();
        await jest.advanceTimersByTimeAsync(0);
        expect(saveSession).toHaveBeenCalledTimes(1);
        const completed = [{ message: "Question" }, { message: "Completed answer" }];
        handle.setMessages(completed, true);
        finishSave({ path: "chats/saved.md" });
        await saving;
        await jest.advanceTimersByTimeAsync(2000);
        expect(saveSession).toHaveBeenCalledTimes(2);
        expect(saveSession).toHaveBeenLastCalledWith(
          completed,
          session.backendId,
          expect.objectContaining({ existingPath: "chats/saved.md" })
        );
        await mgr.shutdown();
      });

      describe("a saved chat whose note title changes", () => {
        const NOTE = "chats/agent__saved.md";

        async function savedChat() {
          const note: FakeFrontmatter = { epoch: 1_000, backendId: "opencode" };
          const harness = buildHistoryHarness({ files: { [NOTE]: note } });
          const session = await harness.manager.createSession("opencode");
          session.restoreLabel("Agent title", "agent");
          const handle = getSessionTestHandle(session);
          handle.setMessages([{ message: "Question" }]);
          await harness.manager.saveActiveSession();
          note.topic = "Agent title";
          handle.setMessages([{ message: "Question" }, { message: "Answer" }]);
          return { ...harness, note, session };
        }

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/815 takes the title edited in the note's Properties instead of overwriting it with the chat's stale title", async () => {
          const { manager, note, session } = await savedChat();
          note.topic = "Edited in Properties";

          await manager.saveActiveSession();

          expect(session.setLabel).toHaveBeenCalledWith("Edited in Properties");
        });

        it("takes the title edited in the note's Properties after the chat was opened from that note", async () => {
          const note: FakeFrontmatter = { epoch: 1_000, backendId: "opencode", topic: "Saved" };
          const { manager, persistence } = buildHistoryHarness({ files: { [NOTE]: note } });
          Object.assign(persistence, {
            loadFile: jest.fn(async () => ({
              backendId: "opencode",
              projectId: GLOBAL_SCOPE,
              label: "Saved",
              messages: [{ sender: USER_SENDER, message: "Question", isVisible: true }],
            })),
          });
          const session = await manager.loadSessionFromHistory(new MockTFile(NOTE));
          note.topic = "Edited in Properties";

          await manager.saveActiveSession();

          expect(session.setLabel).toHaveBeenLastCalledWith("Edited in Properties");
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/815 keeps a tab rename made after the chat was opened from its note instead of reverting to the note's title", async () => {
          const note: FakeFrontmatter = { epoch: 1_000, backendId: "opencode", topic: "Saved" };
          const { manager, persistence } = buildHistoryHarness({ files: { [NOTE]: note } });
          Object.assign(persistence, {
            loadFile: jest.fn(async () => ({
              backendId: "opencode",
              projectId: GLOBAL_SCOPE,
              label: "Saved",
              messages: [{ sender: USER_SENDER, message: "Question", isVisible: true }],
            })),
          });
          const session = await manager.loadSessionFromHistory(new MockTFile(NOTE));
          jest.mocked(session.setLabel).mockClear();
          session.restoreLabel("Tab rename", "user");

          await manager.saveActiveSession();

          expect(session.setLabel).not.toHaveBeenCalled();
          expect(persistence.saveSession).toHaveBeenLastCalledWith(
            expect.anything(),
            "opencode",
            expect.objectContaining({ label: "Tab rename" })
          );
        });

        it("writes a newer agent title over the one the chat saved before", async () => {
          const { manager, persistence, session } = await savedChat();
          session.restoreLabel("Newer agent title", "agent");

          await manager.saveActiveSession();

          expect(session.setLabel).not.toHaveBeenCalled();
          expect(persistence.saveSession).toHaveBeenLastCalledWith(
            expect.anything(),
            "opencode",
            expect.objectContaining({ label: "Newer agent title" })
          );
        });
      });

      it("writes the sidecar beside the note when a task-only change autosaves, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.deleteTaskSidecar).toHaveBeenCalledWith("chats/agent__saved.md");

        getSessionTestHandle(session).setTaskState(savedState());
        await jest.advanceTimersByTimeAsync(2000);
        await mgr.whenSidecarTailDrains(session.internalId);

        expect(persistence.saveSession).toHaveBeenCalledTimes(2);
        expect(persistence.writeTaskSidecar).toHaveBeenCalledWith(
          "chats/agent__saved.md",
          expect.stringContaining("Count words")
        );
      });

      it("retries a failed sidecar write on the next save even when nothing else changed, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        persistence.writeTaskSidecar.mockResolvedValue(false);
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        await mgr.saveActiveSession();
        getSessionTestHandle(session).setTaskState(savedState());
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).toHaveBeenCalledTimes(1);

        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).toHaveBeenCalledTimes(2);
      });

      it("a newer capture supersedes an armed retry instead of letting the stale json fire, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        persistence.writeTaskSidecar.mockResolvedValueOnce(false);
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        getSessionTestHandle(session).setTaskState(savedState());
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).toHaveBeenCalledTimes(1);

        const second = savedState();
        second.tasks[0].description = "Second capture";
        getSessionTestHandle(session).setTaskState(second);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).toHaveBeenCalledTimes(2);
        expect(persistence.writeTaskSidecar.mock.calls[1][1]).toContain("Second capture");

        // Unchanged save: the superseded retry must stay disarmed.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).toHaveBeenCalledTimes(2);
      });

      it("a stale retry armed behind a newer in-flight write never lands over it, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        persistence.writeTaskSidecar.mockResolvedValueOnce(false);
        let releaseHeld!: (ok: boolean) => void;
        persistence.writeTaskSidecar.mockImplementationOnce(
          () => new Promise<boolean>((resolve) => (releaseHeld = resolve))
        );
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        // Write #1 fails, arming the retry for the first capture's json.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        getSessionTestHandle(session).setTaskState(savedState());
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        // Write #2 (second capture) queues and is held in flight.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        const second = savedState();
        second.tasks[0].description = "Second capture";
        getSessionTestHandle(session).setTaskState(second);
        await mgr.saveActiveSession();

        // An unchanged save while write #2 is in flight must not chain the stale retry
        // behind it: the newer capture already superseded it.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await mgr.saveActiveSession();
        releaseHeld(true);
        await mgr.whenSidecarTailDrains(session.internalId);

        expect(persistence.writeTaskSidecar).toHaveBeenCalledTimes(2);
        expect(persistence.writeTaskSidecar.mock.calls[1][1]).toContain("Second capture");
      });

      it("never writes an oversized sidecar for a changed capture and fires nothing on an unchanged save, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        const huge = savedState();
        huge.taskContent["tool-0"][0].message = "x".repeat(MAX_SIDECAR_CHARS + 1);
        getSessionTestHandle(session).setTaskState(huge);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).not.toHaveBeenCalled();

        // An unchanged save fires nothing either.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).not.toHaveBeenCalled();
      });

      it("preserves the sidecar when the open's read failed and a later save sees an empty store, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = unreadableOpenFixture();
        const session = await mgr.loadSessionFromHistory(new MockTFile("chats/unreadable.md"));

        expect(session.getTasks()).toEqual([]);
        // Change the chat so the save actually runs: an unchanged save exits at the
        // signature gate and would prove nothing about the delete branch.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        getSessionTestHandle(session).setMessages(
          [{ sender: USER_SENDER, message: "Question" }, { message: "Reply" }],
          true
        );
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        expect(persistence.saveSession).toHaveBeenCalledTimes(1);
        expect(persistence.deleteTaskSidecar).not.toHaveBeenCalled();
        expect(persistence.writeTaskSidecar).not.toHaveBeenCalled();
      });

      it("trashes the unread sidecar before writing over it, then deletes it once the store is truly empty, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence, NOTE } = unreadableOpenFixture();
        const session = await mgr.loadSessionFromHistory(new MockTFile(NOTE));

        getSessionTestHandle(session).setTaskState(savedState());
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.trashTaskSidecar).toHaveBeenCalledWith(NOTE);
        expect(persistence.writeTaskSidecar).toHaveBeenCalledWith(
          NOTE,
          expect.stringContaining("Count words")
        );

        getSessionTestHandle(session).setTaskState({ version: 1, tasks: [], taskContent: {} });
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.deleteTaskSidecar).toHaveBeenCalledWith(NOTE);
      });

      it("preserves the sidecar when the open refused it and a later save sees an empty store, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = rejectedOpenFixture();
        const session = await mgr.loadSessionFromHistory(new MockTFile("chats/refused.md"));

        expect(session.getTasks()).toEqual([]);
        // Change the chat so the save actually runs: an unchanged save exits at the
        // signature gate and would prove nothing about the delete branch.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        getSessionTestHandle(session).setMessages(
          [{ sender: USER_SENDER, message: "Question" }, { message: "Reply" }],
          true
        );
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        expect(persistence.saveSession).toHaveBeenCalledTimes(1);
        expect(persistence.deleteTaskSidecar).not.toHaveBeenCalled();
        expect(persistence.writeTaskSidecar).not.toHaveBeenCalled();
        expect(persistence.trashTaskSidecar).not.toHaveBeenCalled();
      });

      it("trashes a refused sidecar before writing a new capture over it, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence, NOTE } = rejectedOpenFixture();
        const session = await mgr.loadSessionFromHistory(new MockTFile(NOTE));

        getSessionTestHandle(session).setTaskState(savedState());
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        expect(persistence.trashTaskSidecar).toHaveBeenCalledWith(NOTE);
        expect(persistence.writeTaskSidecar).toHaveBeenCalledWith(
          NOTE,
          expect.stringContaining("Count words")
        );
      });

      it("keeps the prior sidecar and re-arms the capture when trashing fails, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence, NOTE } = rejectedOpenFixture();
        persistence.trashTaskSidecar.mockResolvedValue(false);
        const session = await mgr.loadSessionFromHistory(new MockTFile(NOTE));

        getSessionTestHandle(session).setTaskState(savedState());
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).not.toHaveBeenCalled();

        // The re-armed replace runs trash-then-write again once the trash can land.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        persistence.trashTaskSidecar.mockResolvedValue(true);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).toHaveBeenCalledWith(
          NOTE,
          expect.stringContaining("Count words")
        );
        // The retry re-runs the trash step before it writes, so the prior file
        // is never overwritten while its recoverable copy is still in hand.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        expect(persistence.trashTaskSidecar).toHaveBeenCalledTimes(2);
        expect(persistence.trashTaskSidecar.mock.invocationCallOrder[1]).toBeLessThan(
          persistence.writeTaskSidecar.mock.invocationCallOrder[0]
        );
      });

      it("clears the unvouchable mark when a re-armed replace lands, so a later empty store deletes it, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence, NOTE } = rejectedOpenFixture();
        persistence.trashTaskSidecar.mockResolvedValue(false);
        const session = await mgr.loadSessionFromHistory(new MockTFile(NOTE));

        // The first replace fails at the trash, arming the retry.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        getSessionTestHandle(session).setTaskState(savedState());
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).not.toHaveBeenCalled();

        // The retry lands once the trash can.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        persistence.trashTaskSidecar.mockResolvedValue(true);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.writeTaskSidecar).toHaveBeenCalledTimes(1);

        // An emptied store is real evidence again, so the delete branch may run.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        getSessionTestHandle(session).setTaskState({ version: 1, tasks: [], taskContent: {} });
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);
        expect(persistence.deleteTaskSidecar).toHaveBeenCalledWith(NOTE);
      });

      it("never trashes a sidecar whose prior state was trusted, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = sidecarSaveFixture();
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "hi" }], true);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        getSessionTestHandle(session).setTaskState(savedState());
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        expect(persistence.writeTaskSidecar).toHaveBeenCalledTimes(1);
        const trash = (persistence as unknown as { trashTaskSidecar: jest.Mock }).trashTaskSidecar;
        expect(trash).not.toHaveBeenCalled();
      });

      it("refuses an oversized capture without touching a refused prior sidecar, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { mgr, persistence } = rejectedOpenFixture();
        const session = await mgr.loadSessionFromHistory(new MockTFile("chats/refused.md"));

        const huge = savedState();
        huge.taskContent["tool-0"][0].message = "x".repeat(MAX_SIDECAR_CHARS + 1);
        getSessionTestHandle(session).setTaskState(huge);
        await mgr.saveActiveSession();
        await mgr.whenSidecarTailDrains(session.internalId);

        expect(persistence.trashTaskSidecar).not.toHaveBeenCalled();
        expect(persistence.writeTaskSidecar).not.toHaveBeenCalled();
        expect(persistence.deleteTaskSidecar).not.toHaveBeenCalled();
      });
    });

    describe("getSessionSourcePath()", () => {
      it("keeps unsaved sessions independent of a saved session and follows its file rename https://github.com/Brevilabs/obsidian-copilot-private/issues/539", async () => {
        const file = mockTFile({ path: "chat/Conversation.md" });
        const app = buildApp();
        jest.mocked(app.vault.getAbstractFileByPath).mockReturnValue(file);
        const saveSession = jest.fn().mockResolvedValue({ path: file.path });
        const mgr = buildManager({ app, persistence: { saveSession } });
        const first = await mgr.createSession();
        getSessionTestHandle(first).sendPrompt();
        expect(mgr.getSessionSourcePath(first.internalId)).toBe("");
        getSessionTestHandle(first).setMessages([{ message: "Hello" }]);
        const listener = jest.fn();
        mgr.subscribe(listener);
        await mgr.saveActiveSession();
        expect(listener).toHaveBeenCalledTimes(1);
        expect(mgr.getSessionSourcePath(first.internalId)).toBe(file.path);
        file.path = "archive/Conversation.md";
        expect(mgr.getSessionSourcePath(first.internalId)).toBe(file.path);
        expect(await mgr.saveActiveSession()).toEqual({ path: file.path });
        const second = await createWorkedSession(mgr);
        expect(mgr.getSessionSourcePath(second.internalId)).toBe("");
        mgr.setActiveSession(first.internalId);
        getSessionTestHandle(first).setMessages([{ message: "Changed" }]);
        saveSession.mockResolvedValue(null);
        await mgr.saveActiveSession();
        expect(mgr.getSessionSourcePath(first.internalId)).toBe(file.path);
        expect(saveSession).toHaveBeenLastCalledWith(
          expect.anything(),
          first.backendId,
          expect.objectContaining({ existingPath: file.path })
        );
      });

      it("uses the loaded conversation file before any save https://github.com/Brevilabs/obsidian-copilot-private/issues/539", async () => {
        const file = mockTFile({ path: "chat/Loaded.md" });
        const loadFile = jest.fn().mockResolvedValue({
          backendId: "opencode",
          projectId: GLOBAL_SCOPE,
          messages: [{ message: "Loaded" }],
        });
        const mgr = buildManager({ persistence: { loadFile } });
        const loaded = await mgr.loadSessionFromHistory(file);
        expect(mgr.getSessionSourcePath(loaded.internalId)).toBe(file.path);
        file.path = "archive/Loaded.md";
        expect(mgr.getSessionSourcePath(loaded.internalId)).toBe(file.path);
      });
    });

    describe("getChatHistoryItems()", () => {
      it("lists the first user message before a continuous stream lets the autosave timer fire (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", async () => {
        const { mgr } = buildIndexedManager();
        const session = await mgr.createSession();
        const handle = getSessionTestHandle(session);
        const indexed = untilHistoryChanged(mgr);
        handle.setMessages([{ sender: USER_SENDER, message: "Find my June notes" }]);
        handle.sendPrompt();
        handle.setStatus("running");
        await indexed;
        expect(await listedChat(mgr, session)).toMatchObject({
          lastMessage: { text: "Find my June notes" },
          reply: undefined,
        });
      });

      it("lists a pending question separately from the last completed reply and updates the preview on late text (https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)", async () => {
        const { mgr } = buildIndexedManager();
        const { background } = await finishBackgroundReply(mgr);
        const handle = getSessionTestHandle(background);
        const messages = [
          { sender: AI_SENDER, message: "The budget is $8k." },
          { sender: USER_SENDER, message: "How about June?" },
        ];
        handle.setStatus("running");
        handle.setMessages(messages, true);
        await jest.advanceTimersByTimeAsync(2000);
        expect(await listedChat(mgr, background)).toMatchObject({
          lastMessage: { text: "How about June?" },
          reply: { text: "The budget is $8k." },
        });
        handle.setStatus("idle");
        handle.setMessages([...messages, { sender: AI_SENDER, message: "June is $9k." }], true);
        await jest.advanceTimersByTimeAsync(2000);
        expect((await listedChat(mgr, background))?.lastMessage?.text).toBe("June is $9k.");
      });

      it(`lists a chat whose turn ended while the user was on another chat as unread with its reply, also after Copilot restarts (${ISSUE_1059})`, async () => {
        const storage = makeIndexStorage();
        const { mgr, index } = buildIndexedManager(storage);
        const { background } = await finishBackgroundReply(mgr);
        const landedAt = Date.now() - 2000;
        await index.flush();

        const restarted = buildIndexedManager(storage).mgr;
        const item = (await restarted.getChatHistoryItems()).find(
          (chat) => chat.id === nativeIdOf(background)
        );

        expect(item).toMatchObject({
          unread: true,
          lastReplyAt: landedAt,
          reply: { kind: "reply", text: "The budget is $8k.", images: [] },
        });
      });

      it(`lists the files every unread turn of a background chat edited or created, also after Copilot restarts, and none once the chat is opened (${ISSUE_1064})`, async () => {
        const storage = makeIndexStorage();
        const { mgr, index } = buildIndexedManager(storage);
        const { background } = await createActiveAndBackgroundSessions(mgr);
        const handle = getSessionTestHandle(background);
        const drafted = {
          message: "Drafted the plan.",
          fileChanges: [turnChange("Launch/Plan.md")],
        };
        handle.setMessages([drafted]);
        endTurn(background);
        await jest.advanceTimersByTimeAsync(2000);
        handle.setMessages([
          drafted,
          { message: "Updated the budget.", fileChanges: [turnChange("Budget.md", "$6k")] },
        ]);
        endTurn(background);
        await jest.advanceTimersByTimeAsync(2000);
        await index.flush();

        const restarted = buildIndexedManager(storage).mgr;
        expect((await listedChat(restarted, background))?.changedFiles).toEqual([
          { path: "Budget.md", status: "modified" },
          { path: "Launch/Plan.md", status: "created" },
        ]);

        await restarted.markRead(nativeIdOf(background));
        expect((await listedChat(restarted, background))?.changedFiles).toBeUndefined();
      });

      it(`lists the files of every reply a chat ended while its subagents kept it busy, not only the last reply's (${ISSUE_1064})`, async () => {
        const { mgr } = buildIndexedManager();
        const { background } = await createActiveAndBackgroundSessions(mgr);
        const handle = getSessionTestHandle(background);
        handle.setStatus("running");
        handle.setMessages([
          { message: "Started two researchers.", fileChanges: [turnChange("Research/Plan.md")] },
          { message: "Both researchers finished." },
        ]);
        handle.setStatus("idle");
        await jest.advanceTimersByTimeAsync(2000);

        expect((await listedChat(mgr, background))?.changedFiles).toEqual([
          { path: "Research/Plan.md", status: "created" },
        ]);
      });

      it(`lists a file a Claude subagent edited once, though its edits are kept in the subagent's own messages (${ISSUE_1064})`, async () => {
        const { mgr } = buildIndexedManager();
        const { background } = await createActiveAndBackgroundSessions(mgr);
        const handle = getSessionTestHandle(background);
        handle.setTaskStatuses(["completed"]);
        handle.setTaskMessages("tool-0", [
          { message: "Appended the line.", fileChanges: [turnChange("Work/Plan.md", "Plan")] },
        ]);
        handle.setMessages([{ message: "The subagent added the line to Work/Plan.md." }]);
        endTurn(background);
        await jest.advanceTimersByTimeAsync(2000);
        endTurn(background);
        await jest.advanceTimersByTimeAsync(2000);

        expect((await listedChat(mgr, background))?.changedFiles).toEqual([
          { path: "Work/Plan.md", status: "modified" },
        ]);
      });

      it(`lists the files a stopped reply reads after the chat is already idle (${ISSUE_1064})`, async () => {
        const { mgr } = buildIndexedManager();
        const { background } = await createActiveAndBackgroundSessions(mgr);
        const handle = getSessionTestHandle(background);
        const closeReply = handle.holdReplyClose();
        handle.setStatus("running");
        handle.setMessages([{ message: "Updating the budget" }]);
        handle.setStatus("idle");
        await jest.advanceTimersByTimeAsync(2000);
        expect((await listedChat(mgr, background))?.changedFiles).toBeUndefined();

        handle.setMessages([
          { message: "Updating the budget", fileChanges: [turnChange("Budget.md", "$6k")] },
        ]);
        closeReply();
        await jest.advanceTimersByTimeAsync(0);

        expect((await listedChat(mgr, background))?.changedFiles).toEqual([
          { path: "Budget.md", status: "modified" },
        ]);
      });

      it(`lists the reply of the chat the user is on as read (${ISSUE_1059})`, async () => {
        const { mgr } = buildIndexedManager();
        const { active } = await createActiveAndBackgroundSessions(mgr);
        getSessionTestHandle(active).setMessages([{ message: "Here you go." }], true);

        endTurn(active);
        await jest.advanceTimersByTimeAsync(2000);

        const item = (await mgr.getChatHistoryItems()).find(
          (chat) => chat.id === nativeIdOf(active)
        );
        expect(item?.unread).toBeUndefined();
        expect(item?.reply).toMatchObject({ kind: "reply", text: "Here you go." });
      });

      it(`lists the late end of a reply that arrives after its turn ended, still unread (${ISSUE_1059})`, async () => {
        const { mgr } = buildIndexedManager();
        const { background } = await finishBackgroundReply(mgr);
        const before = (await mgr.getChatHistoryItems()).find(
          (chat) => chat.id === nativeIdOf(background)
        );

        getSessionTestHandle(background).setMessages(
          [{ message: "The budget is $8k. It covers the launch video." }],
          true
        );
        await jest.advanceTimersByTimeAsync(2000);

        const item = (await mgr.getChatHistoryItems()).find(
          (chat) => chat.id === nativeIdOf(background)
        );
        expect(item).toMatchObject({
          unread: true,
          lastReplyAt: before?.lastReplyAt,
          reply: { kind: "reply", text: "The budget is $8k. It covers the launch video." },
        });
      });

      it(`lists a chat left waiting on a permission as unread with the request, also after Copilot restarts (${ISSUE_1059})`, async () => {
        const storage = makeIndexStorage();
        const { mgr, index } = buildIndexedManager(storage);
        const { active, background } = await createActiveAndBackgroundSessions(mgr);
        mgr.setActiveSession(active.internalId);
        getSessionTestHandle(background).setPendingPermissionCount(1);
        getSessionTestHandle(background).setMessages([{ message: "I'll run it." }], true);
        endTurn(background, "awaiting_permission");
        await jest.advanceTimersByTimeAsync(2000);
        const live = (await mgr.getChatHistoryItems()).find((c) => c.id === nativeIdOf(background));
        await index.flush();

        const restarted = buildIndexedManager(storage).mgr;
        const after = (await restarted.getChatHistoryItems()).find(
          (c) => c.id === nativeIdOf(background)
        );

        expect(live).toMatchObject({
          unread: true,
          reply: { kind: "waiting", text: "Run step 0" },
        });
        expect(after).toMatchObject({
          unread: true,
          reply: { kind: "waiting", text: "Run step 0" },
        });
      });

      it("merges markdown and native entries, de-duplicated on backend session id", async () => {
        const { manager, index } = buildHistoryHarness({
          files: {
            "chats/agent__a.md": {
              epoch: 1_000,
              topic: "Saved chat",
              backendId: "opencode",
              sessionId: "s1",
              lastAccessedAt: 2_000,
            },
          },
        });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Saved chat",
          createdAtMs: 1_000,
          lastAccessedAtMs: 5_000,
        });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s2",
          title: "Native only chat",
          createdAtMs: 3_000,
          lastAccessedAtMs: 4_000,
        });

        const items = await manager.getChatHistoryItems();
        expect(items).toHaveLength(2);
        const markdown = items.find((i) => i.id === "chats/agent__a.md");
        expect(markdown).toBeDefined();
        expect(markdown?.lastAccessedAt.getTime()).toBe(5_000);
        const native = items.find((i) => i.id !== "chats/agent__a.md");
        expect(native?.id).toBe(buildNativeChatId("opencode", "s2"));
        expect(native?.title).toBe("Native only chat");
        expect(native?.backendId).toBe("opencode");
      });

      it("dates a saved chat by when it was last opened this run, from the last-accessed tracker the manager is given", async () => {
        const chatHistoryLastAccessedAt = new RecentUsageManager<string>({ nowMs: () => 9_000 });
        chatHistoryLastAccessedAt.touch("chats/agent__a.md");
        const { manager } = buildHistoryHarness({
          files: {
            "chats/agent__a.md": { epoch: 1_000, topic: "Saved chat", lastAccessedAt: 2_000 },
          },
          chatHistoryLastAccessedAt,
        });

        const [item] = await manager.getChatHistoryItems();

        expect(item.lastAccessedAt.getTime()).toBe(9_000);
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/3195 reports when saved chats were pinned, including notes in hidden folders outside the metadata cache", async () => {
        const { manager } = buildHistoryHarness({
          files: {
            "chats/agent__pinned.md": { epoch: 1_000, backendId: "opencode", pinnedAt: 4_000 },
            "chats/agent__unpinned.md": { epoch: 1_000, backendId: "opencode" },
          },
          hiddenFiles: {
            ".copilot/chats/agent__hidden.md":
              "---\nepoch: 1000\nmode: agent\nbackendId: opencode\npinnedAt: 5000\n---\n\n**user**: hi",
          },
        });

        const items = await manager.getChatHistoryItems();

        expect(Object.fromEntries(items.map((item) => [item.id, item.pinnedAt]))).toEqual({
          "chats/agent__pinned.md": 4_000,
          "chats/agent__unpinned.md": undefined,
          ".copilot/chats/agent__hidden.md": 5_000,
        });
      });

      it(`gives each chat its coding agent's chat id, from the note or the index, so an agent's list can name the chat that asked it (${ISSUE_980})`, async () => {
        const { manager, index } = buildHistoryHarness({
          files: {
            "chats/agent__a.md": { epoch: 1_000, backendId: "opencode", sessionId: "s1" },
            "chats/agent__no-ref.md": { epoch: 1_000, backendId: "opencode" },
          },
        });
        await index.recordSession({
          backendId: "claude",
          sessionId: "s2",
          title: "Native only chat",
          createdAtMs: 3_000,
          lastAccessedAtMs: 4_000,
        });

        const items = await manager.getChatHistoryItems();

        expect(Object.fromEntries(items.map((item) => [item.id, item.sessionId]))).toEqual({
          "chats/agent__a.md": "s1",
          "chats/agent__no-ref.md": undefined,
          [buildNativeChatId("claude", "s2")]: "s2",
        });
      });

      it(`lists none of the conversations agents were asked into, in Recent chats, a project's chats or an agent's profile, even with the index's section of them full (${ISSUE_980})`, async () => {
        const { manager, index } = buildHistoryHarness();
        await index.recordSession({
          backendId: "claude",
          sessionId: "coco-chat",
          title: "Launch plan",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
          teammate: "coco",
        });
        for (let i = 0; i < 100; i++) {
          await index.updateAskedConversation("claude", `maya-hidden-${i}`, () => ({
            backendId: "claude",
            sessionId: `maya-hidden-${i}`,
            agent: "maya",
            askedBy: "coco",
            askedIn: { backendId: "claude", sessionId: "coco-chat" },
            firstAtMs: 1_000,
            lastAtMs: 3_000 + i,
            asks: 1,
            firstAsk: "Is $8k right for the launch?",
          }));
        }

        const recent = await manager.getChatHistoryItems();
        const inProject = await manager.getChatHistoryItems(HISTORY_PROJECT_ID);
        const mayaProfile = await listAgentChats(manager, "maya");

        expect(recent.map((item) => item.title)).toEqual(["Launch plan"]);
        expect(inProject).toEqual([]);
        expect(mayaProfile).toEqual([]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 reports when saved chats were archived and treats chats saved before archiving existed as not archived", async () => {
        const { manager } = buildHistoryHarness({
          files: {
            "chats/agent__archived.md": { epoch: 1_000, backendId: "opencode", archivedAt: 6_000 },
            "chats/agent__legacy.md": { epoch: 1_000, backendId: "opencode" },
          },
        });

        const items = await manager.getChatHistoryItems();

        expect(Object.fromEntries(items.map((item) => [item.id, item.archivedAt]))).toEqual({
          "chats/agent__archived.md": 6_000,
          "chats/agent__legacy.md": undefined,
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/806 hides every chat of an archived project, pinned ones included, from the global view but not from the project's own view", async () => {
        seedProjectRecords([{ id: "shelved", archivedAt: 9_000 }, { id: "active" }]);
        const { manager, index } = buildHistoryHarness({
          files: {
            "chats/agent__global.md": { epoch: 1_000, topic: "Global chat", backendId: "opencode" },
            "chats/agent__active.md": {
              epoch: 1_000,
              topic: "Active project chat",
              backendId: "opencode",
              projectId: "active",
            },
            "chats/agent__shelved.md": {
              epoch: 1_000,
              topic: "Shelved project chat",
              backendId: "opencode",
              projectId: "shelved",
            },
            "chats/agent__shelved-pinned.md": {
              epoch: 1_000,
              topic: "Shelved pinned chat",
              backendId: "opencode",
              projectId: "shelved",
              pinnedAt: 4_000,
            },
          },
        });
        await index.recordSession({
          backendId: "codex",
          sessionId: "shelved-native",
          title: "Shelved native chat",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
          projectId: "shelved",
        });

        const globalTitles = (await manager.getChatHistoryItems()).map((item) => item.title);
        const shelvedTitles = (await manager.getChatHistoryItems("shelved")).map(
          (item) => item.title
        );

        expect(globalTitles.sort()).toEqual(["Active project chat", "Global chat"]);
        expect(shelvedTitles.sort()).toEqual([
          "Shelved native chat",
          "Shelved pinned chat",
          "Shelved project chat",
        ]);
      });

      it(`lists every chat, archived projects' chats included, for the every-chat scope (${ISSUE_1134})`, async () => {
        seedProjectRecords([{ id: "shelved", archivedAt: 9_000 }]);
        const { manager } = buildHistoryHarness({
          files: {
            "chats/agent__global.md": { epoch: 1_000, topic: "Global chat", backendId: "opencode" },
            "chats/agent__shelved.md": {
              epoch: 1_000,
              topic: "Shelved project chat",
              backendId: "opencode",
              projectId: "shelved",
            },
          },
        });

        const titles = (await manager.getChatHistoryItems(EVERY_CHAT_SCOPE)).map((i) => i.title);

        expect(titles.sort()).toEqual(["Global chat", "Shelved project chat"]);
      });

      it(`lists the reply time that a chat's note carries, as another device wrote it (${ISSUE_1135})`, async () => {
        const { manager } = buildHistoryHarness({
          files: {
            "chats/agent__synced.md": {
              epoch: 1_000,
              backendId: "opencode",
              lastAccessedAt: 9_000,
              lastReplyAt: 5_000,
            },
          },
        });

        const [item] = await manager.getChatHistoryItems(EVERY_CHAT_SCOPE);

        expect(item).toMatchObject({ lastReplyAt: 5_000 });
      });

      it(`lists a chat whose note has no reply time, as 4.1.2 left it, by the note's last-active time, and one with neither by none (${ISSUE_1135})`, async () => {
        const { manager } = buildHistoryHarness({
          files: {
            "chats/agent__opened.md": {
              epoch: 1_000,
              backendId: "opencode",
              lastAccessedAt: 3_000,
            },
            "chats/agent__never-opened.md": { epoch: 1_000, backendId: "opencode" },
          },
        });

        const items = await manager.getChatHistoryItems(EVERY_CHAT_SCOPE);

        expect(items.map((item) => [item.id, item.lastReplyAt])).toEqual([
          ["chats/agent__opened.md", 3_000],
          ["chats/agent__never-opened.md", undefined],
        ]);
      });

      it(`leaves out a chat whose project was deleted for the every-chat scope, since it cannot be opened, and keeps it in the global list (${ISSUE_1145})`, async () => {
        seedProjectRecords([{ id: "launch" }]);
        const { manager, index } = buildHistoryHarness({
          files: {
            "chats/agent__global.md": { epoch: 1_000, topic: "Global chat", backendId: "opencode" },
            "chats/agent__launch.md": {
              epoch: 1_000,
              topic: "Launch plan",
              backendId: "opencode",
              projectId: "launch",
            },
            "chats/agent__fall.md": {
              epoch: 1_000,
              topic: "Fall campaign",
              backendId: "opencode",
              projectId: "deleted-fall",
            },
          },
        });
        await index.recordSession({
          backendId: "codex",
          sessionId: "fall-native",
          title: "Fall budget",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
          projectId: "deleted-fall",
        });

        const every = (await manager.getChatHistoryItems(EVERY_CHAT_SCOPE)).map((i) => i.title);
        const global = (await manager.getChatHistoryItems()).map((i) => i.title);

        expect(every.sort()).toEqual(["Global chat", "Launch plan"]);
        expect(global.sort()).toEqual([
          "Fall budget",
          "Fall campaign",
          "Global chat",
          "Launch plan",
        ]);
      });

      it(`lists the time of a chat's last message, sent or replied, and not when it was last opened (${ISSUE_1134})`, async () => {
        const { mgr } = buildIndexedManager();
        const { active, background } = await createActiveAndBackgroundSessions(mgr);
        getSessionTestHandle(background).setMessages(
          [
            { message: "What is the launch budget?", timestamp: { epoch: 3_000 } },
            { message: "The budget is $8k.", timestamp: { epoch: 4_000 } },
          ],
          true
        );
        await jest.advanceTimersByTimeAsync(2000);

        mgr.setActiveSession(background.internalId);
        mgr.setActiveSession(active.internalId);
        await jest.advanceTimersByTimeAsync(2000);

        const item = (await mgr.getChatHistoryItems()).find(
          (chat) => chat.id === nativeIdOf(background)
        );
        expect(item?.lastMessageAt).toBe(4_000);
      });

      it("de-duplicates hidden-folder chats via the adapter frontmatter fallback", async () => {
        const { manager, index } = buildHistoryHarness({
          hiddenFiles: {
            ".copilot/chats/agent__hidden.md":
              '---\nepoch: 1000\nmode: agent\nbackendId: opencode\nsessionId: "s1"\n---\n\n**user**: hi',
          },
        });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Hidden twin",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });
        const items = await manager.getChatHistoryItems();
        expect(items).toHaveLength(1);
        expect(items[0]?.id).toBe(".copilot/chats/agent__hidden.md");
      });

      it("scopes a project view's native entries by the index's recorded projectId", async () => {
        const { manager, index } = buildHistoryHarness();
        await index.recordSession({
          backendId: "codex",
          sessionId: "in-project",
          title: "Project chat",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
          projectId: HISTORY_PROJECT_ID,
        });
        await index.recordSession({
          backendId: "codex",
          sessionId: "global-chat",
          title: "Global chat",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });

        const projectItems = await manager.getChatHistoryItems(HISTORY_PROJECT_ID);
        expect(projectItems).toHaveLength(1);
        expect(projectItems[0]?.id).toBe(buildNativeChatId("codex", "in-project"));

        expect(await manager.getChatHistoryItems()).toHaveLength(2);
      });

      describe("overlapping loads", () => {
        const issue = "https://github.com/Brevilabs/obsidian-copilot-private/issues/808";

        function holdFirstScan() {
          const harness = buildHistoryHarness({
            files: { "chats/agent__a.md": { epoch: 1_000, topic: "A", backendId: "opencode" } },
          });
          const scan = harness.persistence.getAgentChatHistoryFiles;
          const realScan = scan.getMockImplementation()!;
          const release = deferred();
          const started = deferred();
          scan.mockImplementationOnce(async () => {
            started.resolve();
            await release.promise;
            return realScan();
          });
          return { ...harness, scan, release, started };
        }

        it(`${issue} runs one scan at a time and answers every request that arrives meanwhile with one follow-up scan`, async () => {
          const { manager, scan, release, started } = holdFirstScan();

          const first = manager.getChatHistoryItems();
          await started.promise;
          const during = [
            manager.getChatHistoryItems(),
            manager.getChatHistoryItems(),
            manager.getChatHistoryItems(),
          ];
          expect(scan).toHaveBeenCalledTimes(1);
          release.resolve();
          const results = await Promise.all([first, ...during]);

          expect(scan).toHaveBeenCalledTimes(2);
          expect(results.map((items) => items.map((i) => i.title))).toEqual([
            ["A"],
            ["A"],
            ["A"],
            ["A"],
          ]);
        });

        it(`${issue} reads notes only after a request that arrives mid-scan, so a change made meanwhile is listed`, async () => {
          const { manager, release, started, persistence } = holdFirstScan();
          const first = manager.getChatHistoryItems();
          await started.promise;

          const follow = manager.getChatHistoryItems();
          persistence.getAgentChatHistoryFiles.mockResolvedValue([]);
          release.resolve();

          expect(await first).toHaveLength(1);
          expect(await follow).toHaveLength(0);
        });

        it(`${issue} scans again for a request made after the previous scan finished`, async () => {
          const { manager, persistence } = buildHistoryHarness();

          await manager.getChatHistoryItems();
          await manager.getChatHistoryItems();

          expect(persistence.getAgentChatHistoryFiles).toHaveBeenCalledTimes(2);
        });

        it(`${issue} keeps serving requests after a scan fails`, async () => {
          const { manager, persistence } = buildHistoryHarness();
          persistence.getAgentChatHistoryFiles.mockRejectedValueOnce(
            new Error("vault read failed")
          );

          await expect(manager.getChatHistoryItems()).rejects.toThrow("vault read failed");

          expect(await manager.getChatHistoryItems()).toEqual([]);
        });
      });

      it("lists nothing for a new chat that has no message yet (https://github.com/Brevilabs/obsidian-copilot-private/issues/803)", async () => {
        const { manager } = buildHistoryHarness();
        await manager.createSession();

        expect(await manager.getChatHistoryItems()).toHaveLength(0);
      });

      it(`lists only the chats Copilot recorded, leaving out the other OpenCode sessions in the vault folder (${ISSUE_977})`, async () => {
        const listSessions = jest.fn(async () => ({
          sessions: [
            { sessionId: "recorded", cwd: "/vault", title: "Recorded chat", updatedAt: null },
            {
              sessionId: "outside-copilot",
              cwd: "/vault",
              title: "Started in a terminal",
              updatedAt: new Date(7_000).toISOString(),
            },
          ],
        }));
        const { manager, index } = buildHistoryHarness({ listSessions });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "recorded",
          title: "Recorded chat",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });
        await manager.createSession("opencode");

        expect((await manager.getChatHistoryItems()).map((i) => i.id)).toEqual([
          buildNativeChatId("opencode", "recorded"),
        ]);
      });
    });

    describe("deleteChatHistory()", () => {
      it("removes a native entry without touching persistence", async () => {
        const { manager, index, persistence } = buildHistoryHarness();
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Doomed",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });
        await manager.deleteChatHistory(buildNativeChatId("opencode", "s1"));
        expect(await manager.getChatHistoryItems()).toHaveLength(0);
        expect(await index.getEntry("opencode", "s1")).toBeNull();
        expect(persistence.deleteFile).not.toHaveBeenCalled();
      });

      it(`forgets the conversations a deleted chat asked agents into, whether it had a note or not, and writes that before it resolves (${ISSUE_980})`, async () => {
        const indexStorage = makeIndexStorage();
        const { manager, index } = buildHistoryHarness({
          indexStorage,
          files: { "chats/agent__coco.md": { epoch: 1_000, backendId: "claude", sessionId: "s1" } },
        });
        for (const [hidden, askedIn] of [
          ["maya-1", "s1"],
          ["maya-2", "s2"],
          ["maya-3", "s3"],
        ]) {
          await index.updateAskedConversation("claude", hidden, () => ({
            backendId: "claude",
            sessionId: hidden,
            agent: "maya",
            askedIn: { backendId: "claude", sessionId: askedIn },
            firstAtMs: 1_000,
            lastAtMs: 2_000,
            asks: 1,
            firstAsk: "Is $8k right for the launch?",
          }));
        }

        await manager.deleteChatHistory("chats/agent__coco.md");
        await manager.deleteChatHistory(buildNativeChatId("claude", "s2"));

        const reloaded = new AgentSessionIndex(indexStorage, "plugins/copilot/index.json");
        expect((await reloaded.getAskedConversations()).map((c) => c.sessionId)).toEqual([
          "maya-3",
        ]);
      });

      it(`keeps a deleted chat off the list after a reload while OpenCode still has the session (${ISSUE_977})`, async () => {
        const indexStorage = makeIndexStorage();
        const { manager, index } = buildHistoryHarness({ indexStorage });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Doomed",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });
        await manager.deleteChatHistory(buildNativeChatId("opencode", "s1"));

        const listSessions = jest.fn(async () => ({
          sessions: [{ sessionId: "s1", cwd: "/vault", title: "Doomed", updatedAt: null }],
        }));
        const reloaded = buildHistoryHarness({ indexStorage, listSessions });
        await reloaded.manager.createSession("opencode");

        expect(await reloaded.manager.getChatHistoryItems()).toEqual([]);
      });

      it("deletes a markdown chat and also removes its native twin", async () => {
        const { manager, index, persistence } = buildHistoryHarness({
          files: {
            "chats/agent__a.md": {
              epoch: 1_000,
              backendId: "opencode",
              sessionId: "s1",
            },
          },
        });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Twin",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });
        await manager.deleteChatHistory("chats/agent__a.md");
        expect(persistence.deleteFile).toHaveBeenCalledWith("chats/agent__a.md");
        expect(await index.getEntry("opencode", "s1")).toBeNull();
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/2888 touches only Copilot's own copy of the chat", async () => {
        const { manager, index, persistence } = buildHistoryHarness({
          files: { "chats/agent__a.md": { epoch: 1_000, backendId: "opencode", sessionId: "s1" } },
        });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Doomed",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });

        await manager.deleteChatHistory("chats/agent__a.md");

        expect(persistence.deleteFile).toHaveBeenCalledTimes(1);
        expect(persistence.deleteFile).toHaveBeenCalledWith("chats/agent__a.md");
        expect(await index.getEntry("opencode", "s1")).toBeNull();
      });

      async function persistedNoteFixture() {
        const notePath = "chats/agent__a.md";
        const content =
          "---\nbackendId: opencode\nsessionId: s1\nepoch: 1000\n---\nSaved conversation";
        const notes: Record<string, string> = { [notePath]: content };
        const indexStorage = makeIndexStorage();
        const reload = () => {
          const harness = buildHistoryHarness({ hiddenFiles: notes, indexStorage });
          harness.persistence.deleteFile.mockImplementation(async () => {
            delete notes[notePath];
            harness.persistence.getAgentChatHistoryFiles.mockResolvedValue([]);
            return undefined;
          });
          return harness;
        };
        const harness = reload();
        await harness.index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Saved conversation",
          createdAtMs: 1000,
          lastAccessedAtMs: 2000,
        });
        await harness.index.flushOrThrow();
        return { ...harness, notePath, content, notes, indexStorage, reload };
      }

      it("https://github.com/logancyang/obsidian-copilot/issues/2888 preserves the note while the index write is pending or fails, keeps it visible after reload, and allows retry", async () => {
        const { manager, persistence, notePath, content, notes, indexStorage, reload } =
          await persistedNoteFixture();
        let rejectWrite!: (error: Error) => void;
        let signalWriteStarted!: () => void;
        const writeStarted = new Promise<void>((resolve) => {
          signalWriteStarted = resolve;
        });
        jest.spyOn(indexStorage, "write").mockImplementationOnce(() => {
          signalWriteStarted();
          return new Promise<void>((_resolve, reject) => {
            rejectWrite = reject;
          });
        });

        const deleting = manager.deleteChatHistory(notePath);
        const failed = expect(deleting).rejects.toThrow("disk full");
        await writeStarted;
        try {
          expect(persistence.deleteFile).not.toHaveBeenCalled();
          expect(notes[notePath]).toBe(content);
        } finally {
          rejectWrite(new Error("disk full"));
          await failed;
        }
        expect(persistence.deleteFile).not.toHaveBeenCalled();
        expect(notes[notePath]).toBe(content);
        expect((await manager.getChatHistoryItems()).map((item) => item.id)).toContain(notePath);

        const reloaded = reload();
        expect(await reloaded.index.getEntry("opencode", "s1")).not.toBeNull();
        expect((await reloaded.manager.getChatHistoryItems()).map((item) => item.id)).toContain(
          notePath
        );
        await reloaded.manager.deleteChatHistory(notePath);
        expect(notes[notePath]).toBeUndefined();
        expect(await reload().manager.getChatHistoryItems()).toEqual([]);
        expect(await reload().index.getEntry("opencode", "s1")).toBeNull();
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/2888 keeps a note visible after file-removal failure and reload despite its removed index entry, and allows retry", async () => {
        const { manager, persistence, notePath, content, notes, reload } =
          await persistedNoteFixture();
        persistence.deleteFile.mockRejectedValueOnce(new Error("locked"));

        await expect(manager.deleteChatHistory(notePath)).rejects.toThrow("locked");
        expect(notes[notePath]).toBe(content);
        expect((await manager.getChatHistoryItems()).map((item) => item.id)).toContain(notePath);
        const reloaded = reload();
        expect(await reloaded.index.getEntry("opencode", "s1")).toBeNull();
        expect((await reloaded.manager.getChatHistoryItems()).map((item) => item.id)).toContain(
          notePath
        );

        await reloaded.manager.deleteChatHistory(notePath);
        expect(notes[notePath]).toBeUndefined();
        expect(await reload().manager.getChatHistoryItems()).toEqual([]);
      });

      describe("when the chat is open", () => {
        const issue = "https://github.com/logancyang/obsidian-copilot/issues/2888";

        async function openChat() {
          const harness = buildHistoryHarness();
          const session = await harness.manager.createSession("opencode");
          const sessionId = session.getBackendSessionId()!;
          await harness.index.recordSession({
            backendId: "opencode",
            sessionId,
            title: "Open",
            createdAtMs: 1_000,
            lastAccessedAtMs: 2_000,
          });
          return {
            ...harness,
            session,
            sessionId,
            chatId: buildNativeChatId("opencode", sessionId),
          };
        }

        it(`${issue} closes the live session before it deletes the history entry`, async () => {
          const { manager, index, sessionId, chatId } = await openChat();

          await manager.deleteChatHistory(chatId);

          expect(manager.getSessions()).toEqual([]);
          expect(await index.getEntry("opencode", sessionId)).toBeNull();
        });

        it.each(["a held autosave", "a held earlier autosave", "a held manual save"])(
          `${issue} deletes the note %s writes after delete starts`,
          async (scenario) => {
            // Resolving in the same turn lets the save finish before delete reads the path, so the test would pass without the fix. https://github.com/logancyang/obsidian-copilot/issues/2888
            const { setImmediate: nextLoopTurn } =
              jest.requireActual<typeof import("timers")>("timers");
            jest.useFakeTimers();
            getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: true });
            const { manager, persistence, session, chatId } = await openChat();
            let finishSave!: (saved: { path: string }) => void;
            let heldSaveDone = false;
            persistence.saveSession.mockImplementationOnce(
              () => new Promise((resolve) => (finishSave = resolve))
            );
            getSessionTestHandle(session).setMessages([{ message: "First turn" }], true);
            let manualSave: Promise<unknown> | undefined;
            if (scenario === "a held manual save") {
              manualSave = manager.saveActiveSession();
            } else {
              await jest.advanceTimersByTimeAsync(2000);
              if (scenario === "a held earlier autosave") {
                persistence.saveSession.mockResolvedValueOnce({ path: "chats/new.md" });
                getSessionTestHandle(session).setMessages([{ message: "Second turn" }], true);
                await jest.advanceTimersByTimeAsync(2000);
              }
            }
            let heldSaveDoneAtDelete: boolean | undefined;
            persistence.deleteFile.mockImplementationOnce(async () => {
              heldSaveDoneAtDelete = heldSaveDone;
            });

            const deleting = manager.deleteChatHistory(chatId);
            nextLoopTurn(() => {
              heldSaveDone = true;
              finishSave({ path: "chats/new.md" });
            });
            await deleting;
            await manualSave;

            expect(persistence.deleteFile).toHaveBeenCalledWith("chats/new.md");
            expect(heldSaveDoneAtDelete).toBe(true);
          }
        );

        it(`${issue} leaves an open chat alone when another note shares its session`, async () => {
          const sharedSessionId = `backend-${nextBackendSessionId}`;
          const { manager, persistence } = buildHistoryHarness({
            files: {
              "chats/duplicate.md": {
                epoch: 1_000,
                backendId: "opencode",
                sessionId: sharedSessionId,
              },
            },
          });
          const session = await manager.createSession("opencode");
          expect(session.getBackendSessionId()).toBe(sharedSessionId);
          getSessionTestHandle(session).setMessages([{ message: "First turn" }], true);
          await manager.saveActiveSession();

          await manager.deleteChatHistory("chats/duplicate.md");

          expect(manager.getSessions()).toEqual([session]);
          expect(persistence.deleteFile).toHaveBeenCalledTimes(1);
          expect(persistence.deleteFile).toHaveBeenCalledWith("chats/duplicate.md");
        });

        it(`${issue} never saves a pending autosave while it deletes the chat`, async () => {
          jest.useFakeTimers();
          getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: true });
          const { manager, persistence, session, chatId } = await openChat();
          getSessionTestHandle(session).setMessages([{ message: "First turn" }], true);

          await manager.deleteChatHistory(chatId);

          expect(persistence.saveSession).not.toHaveBeenCalled();
          expect(persistence.deleteFile).not.toHaveBeenCalled();
        });
      });

      it("trashes the sidecar beside a deleted chat's note, so restoring the note also restores its transcript, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const { manager, persistence } = buildHistoryHarness({
          files: { "chats/gone.md": { epoch: 1_000, backendId: "opencode" } },
        });

        await manager.deleteChatHistory("chats/gone.md");

        const sidecarTrash = (persistence as unknown as { trashTaskSidecar: jest.Mock })
          .trashTaskSidecar;
        expect(persistence.deleteFile).toHaveBeenCalledWith("chats/gone.md");
        expect(sidecarTrash).toHaveBeenCalledWith("chats/gone.md");
      });
    });

    describe("updateChatTitle()", () => {
      it("updates the index title of a native entry", async () => {
        const { manager, index } = buildHistoryHarness();
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Old title",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });
        await manager.updateChatTitle(buildNativeChatId("opencode", "s1"), "New title");
        expect((await index.getEntry("opencode", "s1"))?.title).toBe("New title");
      });

      it("matches the live session by backend, not session id alone", async () => {
        const { manager, index } = buildHistoryHarness();
        const live = await manager.createSession("opencode");
        const liveId = live.getBackendSessionId()!;
        await index.recordSession({
          backendId: "codex",
          sessionId: liveId,
          title: "Codex entry",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });

        await manager.updateChatTitle(buildNativeChatId("codex", liveId), "Codex renamed");
        expect((await index.getEntry("codex", liveId))?.title).toBe("Codex renamed");
        expect(live.setLabel).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/815 renames an open saved chat's note and its session, so its header and tab show the new title", async () => {
        const { manager, persistence } = buildHistoryHarness();
        const live = await manager.createSession("opencode");
        getSessionTestHandle(live).setMessages([{ message: "hi" }]);
        await manager.saveActiveSession();
        const other = await manager.createSession("opencode");

        await manager.updateChatTitle("chats/agent__saved.md", "Renamed");

        expect(persistence.updateTopic).toHaveBeenCalledWith("chats/agent__saved.md", "Renamed");
        expect(live.setLabel).toHaveBeenCalledWith("Renamed");
        expect(other.setLabel).not.toHaveBeenCalled();
      });
    });

    describe("ensureChatNote()", () => {
      it("returns the note path of a saved chat without saving it again", async () => {
        const { manager, persistence } = buildHistoryHarness({
          files: { "chats/agent__a.md": { epoch: 1_000, backendId: "opencode" } },
        });

        await expect(manager.ensureChatNote("chats/agent__a.md")).resolves.toBe(
          "chats/agent__a.md"
        );
        expect(persistence.saveSession).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/694 saves a live chat that has no note yet and returns the new note's path", async () => {
        const { mgr, saveSession } = savedNoteFixture(false);
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "Unsaved question" }]);

        await expect(mgr.ensureChatNote(nativeIdOf(session))).resolves.toBe("chats/saved.md");
        expect(saveSession).toHaveBeenCalledWith(
          [{ message: "Unsaved question" }],
          session.backendId,
          expect.anything()
        );
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/3195 saves a closed chat that has no note without opening it or leaving it open", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "closed question", "u1"));
          },
        });
        const { manager, persistence } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });

        await expect(manager.ensureChatNote(buildNativeChatId("opencode", "closed"))).resolves.toBe(
          "chats/agent__saved.md"
        );

        expect(persistence.saveSession).toHaveBeenCalledWith(
          [expect.objectContaining({ sender: USER_SENDER, message: "closed question" })],
          "opencode",
          expect.objectContaining({ sessionId: "closed" })
        );
        expect(manager.getActiveSession()).toBeNull();
        expect(manager.getSessions()).toEqual([]);
      });

      it(`writes the reply time this device recorded into the new note of a closed chat, so a device without that record lists the chat by its last reply and not by when it began (${ISSUE_1135})`, async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "closed question", "u1"));
          },
        });
        const { manager, persistence, index } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "closed",
          title: "Launch budget",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });
        const reply = { kind: "reply" as const, text: "Done.", images: [] };
        await index.recordReply("opencode", "closed", reply, false, 5_000);

        await manager.ensureChatNote(buildNativeChatId("opencode", "closed"));

        expect(persistence.saveSession).toHaveBeenCalledWith(
          expect.anything(),
          "opencode",
          expect.objectContaining({ lastReplyAt: 5_000 })
        );
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/3195 keeps a closed chat open when the user opens it while it is being saved", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "closed question", "u1"));
          },
        });
        const { manager, persistence } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });
        const saveGate = deferred<{ path: string }>();
        persistence.saveSession.mockImplementationOnce(() => saveGate.promise);

        const saving = manager.ensureChatNote(buildNativeChatId("opencode", "closed"));
        const opened = await manager.loadNativeSessionFromHistory("opencode", "closed");
        saveGate.resolve({ path: "chats/agent__saved.md" });

        await expect(saving).resolves.toBe("chats/agent__saved.md");
        expect(manager.getActiveSession()).toBe(opened);
        expect(manager.getSessions()).toEqual([opened]);
      });

      it("rejects without saving when a chat with no note cannot be loaded from its backend", async () => {
        const replay = buildReplayingBackend({
          loadSession: jest.fn(async () => {
            throw new Error("backend is not installed");
          }),
        });
        const { manager, persistence } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });

        await expect(
          manager.ensureChatNote(buildNativeChatId("opencode", "unreachable"))
        ).rejects.toThrow();
        expect(persistence.saveSession).not.toHaveBeenCalled();
      });
    });

    describe("setChatPinned()", () => {
      const PINNED_AT = 1_760_000_000_000;
      let nowSpy: jest.SpyInstance | undefined;
      const freezeNow = () => {
        nowSpy = jest.spyOn(Date, "now").mockReturnValue(PINNED_AT);
      };

      afterEach(() => {
        nowSpy?.mockRestore();
        nowSpy = undefined;
      });

      it("pins a saved chat by writing the current time to its note and returns the pinned row", async () => {
        const { manager, persistence } = buildHistoryHarness({
          files: { "chats/agent__a.md": { epoch: 1_000, backendId: "opencode" } },
        });
        freezeNow();

        const pinned = await manager.setChatPinned("chats/agent__a.md", true);

        expect(pinned).toEqual({ id: "chats/agent__a.md", pinnedAt: PINNED_AT });
        expect(persistence.setPinnedAt).toHaveBeenCalledWith("chats/agent__a.md", PINNED_AT);
      });

      it("pins a saved chat at the given time instead of now for https://github.com/Brevilabs/obsidian-copilot-private/issues/811", async () => {
        const { manager, persistence } = buildHistoryHarness({
          files: { "chats/agent__a.md": { epoch: 1_000, backendId: "opencode", pinnedAt: 4_000 } },
        });
        freezeNow();

        const pinned = await manager.setChatPinned("chats/agent__a.md", true, 2_500);

        expect(pinned).toEqual({ id: "chats/agent__a.md", pinnedAt: 2_500 });
        expect(persistence.setPinnedAt).toHaveBeenCalledWith("chats/agent__a.md", 2_500);
      });

      it("unpins a saved chat by clearing the pin from its note", async () => {
        const { manager, persistence } = buildHistoryHarness({
          files: { "chats/agent__a.md": { epoch: 1_000, backendId: "opencode", pinnedAt: 4_000 } },
        });

        const unpinned = await manager.setChatPinned("chats/agent__a.md", false);

        expect(unpinned).toEqual({ id: "chats/agent__a.md", pinnedAt: undefined });
        expect(persistence.setPinnedAt).toHaveBeenCalledWith("chats/agent__a.md", null);
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/3195 saves a live chat that has no note yet and pins the new note instead of the unsaved chat", async () => {
        const { mgr, saveSession, setPinnedAt } = savedNoteFixture(false);
        freezeNow();
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "Unsaved question" }]);

        const pinned = await mgr.setChatPinned(nativeIdOf(session), true);

        expect(saveSession).toHaveBeenCalledWith(
          [{ message: "Unsaved question" }],
          session.backendId,
          expect.anything()
        );
        expect(setPinnedAt).toHaveBeenCalledWith("chats/saved.md", PINNED_AT);
        expect(pinned).toEqual({ id: "chats/saved.md", pinnedAt: PINNED_AT });
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/3195 loads a closed chat that has no note through its backend and saves it before pinning the note", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "closed question", "u1"));
            emit(replayChunk("agent_message_chunk", "closed answer", "a1"));
          },
        });
        const { manager, persistence } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });
        freezeNow();

        const pinned = await manager.setChatPinned(buildNativeChatId("opencode", "closed"), true);

        expect(persistence.saveSession).toHaveBeenCalledWith(
          [
            expect.objectContaining({ sender: USER_SENDER, message: "closed question" }),
            expect.objectContaining({ sender: AI_SENDER, message: "closed answer" }),
          ],
          "opencode",
          expect.objectContaining({ sessionId: "closed" })
        );
        expect(persistence.setPinnedAt).toHaveBeenCalledWith("chats/agent__saved.md", PINNED_AT);
        expect(pinned).toEqual({ id: "chats/agent__saved.md", pinnedAt: PINNED_AT });
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/3195 pins nothing and rejects when a chat with no note cannot be loaded from its backend", async () => {
        const replay = buildReplayingBackend({
          loadSession: jest.fn(async () => {
            throw new Error("backend is not installed");
          }),
        });
        const { manager, persistence } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });

        await expect(
          manager.setChatPinned(buildNativeChatId("opencode", "unreachable"), true)
        ).rejects.toThrow();

        expect(persistence.saveSession).not.toHaveBeenCalled();
        expect(persistence.setPinnedAt).not.toHaveBeenCalled();
      });
    });

    describe("setChatArchived()", () => {
      const ARCHIVED_AT = 1_760_000_000_000;
      let nowSpy: jest.SpyInstance | undefined;

      beforeEach(() => {
        nowSpy = jest.spyOn(Date, "now").mockReturnValue(ARCHIVED_AT);
      });

      afterEach(() => {
        nowSpy?.mockRestore();
        nowSpy = undefined;
      });

      it("archives a saved chat by writing the current time to its note and returns the archived row", async () => {
        const { manager, persistence } = buildHistoryHarness({
          files: { "chats/agent__a.md": { epoch: 1_000, backendId: "opencode" } },
        });

        const archived = await manager.setChatArchived("chats/agent__a.md", true);

        expect(archived).toEqual({ id: "chats/agent__a.md", archivedAt: ARCHIVED_AT });
        expect(persistence.setArchivedAt).toHaveBeenCalledWith("chats/agent__a.md", ARCHIVED_AT);
      });

      it("marks chat history changed once the archive is written, so a list watching chat history reloads without the chat https://github.com/Brevilabs/obsidian-copilot-private/issues/1062", async () => {
        const { manager } = buildHistoryHarness({
          files: { "chats/agent__a.md": { epoch: 1_000, backendId: "opencode" } },
        });
        const before = manager.getHistoryRevision();

        await manager.setChatArchived("chats/agent__a.md", true);

        expect(manager.getHistoryRevision()).toBe(before + 1);
      });

      it("unarchives a saved chat by clearing the archive time from its note", async () => {
        const { manager, persistence } = buildHistoryHarness({
          files: {
            "chats/agent__a.md": { epoch: 1_000, backendId: "opencode", archivedAt: 4_000 },
          },
        });

        const restored = await manager.setChatArchived("chats/agent__a.md", false);

        expect(restored).toEqual({ id: "chats/agent__a.md", archivedAt: undefined });
        expect(persistence.setArchivedAt).toHaveBeenCalledWith("chats/agent__a.md", null);
      });

      it("saves a live chat that has no note yet and archives the new note instead of the unsaved chat", async () => {
        jest.useFakeTimers();
        jest.spyOn(Date, "now").mockReturnValue(ARCHIVED_AT);
        getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: false });
        const saveSession = jest.fn(async () => ({ path: "chats/saved.md" }));
        const setArchivedAt = jest.fn(async () => undefined);
        const mgr = buildManager({ persistence: { saveSession, setArchivedAt } });
        const session = await mgr.createSession();
        getSessionTestHandle(session).setMessages([{ message: "Unsaved question" }]);

        const archived = await mgr.setChatArchived(nativeIdOf(session), true);

        expect(setArchivedAt).toHaveBeenCalledWith("chats/saved.md", ARCHIVED_AT);
        expect(archived).toEqual({ id: "chats/saved.md", archivedAt: ARCHIVED_AT });
      });
    });

    describe("archived chat that receives a message", () => {
      const ARCHIVED_NOTE = "chats/agent__saved.md";

      async function openSavedChat(archivedAt?: number) {
        const harness = buildHistoryHarness({
          files: { [ARCHIVED_NOTE]: { epoch: 1_000, backendId: "opencode", archivedAt } },
        });
        const session = await harness.manager.createSession();
        getSessionTestHandle(session).setMessages([{ message: "Earlier question" }]);
        await harness.manager.ensureChatNote(nativeIdOf(session));
        return { ...harness, handle: getSessionTestHandle(session) };
      }

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 is unarchived when the user sends a message in it", async () => {
        const { manager, persistence, handle } = await openSavedChat(4_000);

        handle.sendPrompt();
        await manager.saveActiveSession();

        expect(persistence.setArchivedAt).toHaveBeenCalledWith(ARCHIVED_NOTE, null);
      });

      it(`stays archived when a late reply arrives (${ISSUE_1135})`, async () => {
        const { manager, persistence, handle } = await openSavedChat(4_000);

        handle.setStatus("running");
        handle.setStatus("idle");
        await manager.saveActiveSession();

        expect(persistence.setArchivedAt).not.toHaveBeenCalled();
      });

      it("leaves a chat that was never archived untouched when the user sends a message in it", async () => {
        const { manager, persistence, handle } = await openSavedChat();

        handle.sendPrompt();
        await manager.saveActiveSession();

        expect(persistence.setArchivedAt).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/806 unarchives an archived project when the user sends a message in one of its chats, and leaves an active project untouched", async () => {
        seedProjectRecords([{ id: "shelved", archivedAt: 9_000 }, { id: "active" }]);
        mockSetProjectArchived.mockClear();
        const { manager } = buildHistoryHarness();
        const shelved = await manager.createSession(undefined, "shelved");
        const active = await manager.createSession(undefined, "active");

        getSessionTestHandle(active).sendPrompt();
        getSessionTestHandle(shelved).sendPrompt();

        expect(mockSetProjectArchived.mock.calls).toEqual([["shelved", false]]);
      });
    });

    describe("loadSessionFromHistory()", () => {
      it("keeps an empty chat holding unsent text when a saved chat is opened from it, which would otherwise take its place and discard the text, for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const loadFile = jest.fn().mockResolvedValue({
          backendId: "opencode",
          projectId: GLOBAL_SCOPE,
          messages: [{ message: "Loaded" }],
        });
        const mgr = buildManager({ persistence: { loadFile } });
        const drafted = await mgr.createSession();
        mgr.drafts.update(drafted.chatInputId, (draft) => ({ ...draft, input: "half-written" }));

        await mgr.loadSessionFromHistory(mockTFile({ path: "chat/Loaded.md" }));

        expect(closedSessions()).toEqual([]);
        expect(mgr.getSessions()).toContain(drafted);
        expect(mgr.drafts.get(drafted.chatInputId)?.input).toBe("half-written");
      });

      const savedAt = formatDateTime(new Date("2026-01-02T03:04:05Z"));
      const savedChat = (messages: AgentChatMessage[]) =>
        jest.fn().mockResolvedValue({
          backendId: "opencode",
          sessionId: "native-1",
          projectId: GLOBAL_SCOPE,
          messages,
        });
      const savedTurn: AgentChatMessage[] = [
        {
          id: "s1",
          sender: USER_SENDER,
          message: "saved question",
          isVisible: true,
          timestamp: savedAt,
        },
        {
          id: "s2",
          sender: AI_SENDER,
          message: "saved answer",
          isVisible: true,
          timestamp: savedAt,
        },
      ];
      const openSavedChat = (
        replay: ReturnType<typeof buildReplayingBackend>,
        messages: AgentChatMessage[] = savedTurn
      ) =>
        buildManager({
          persistence: { loadFile: savedChat(messages) },
          descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
        }).loadSessionFromHistory(mockTFile({ path: "chat/Saved.md" }));

      it("reopens a chat note recorded with a custom agent as that agent, loading the backend session with the agent's part", async () => {
        const replay = buildReplayingBackend();
        const session = await buildManager({
          persistence: {
            loadFile: jest.fn().mockResolvedValue({
              backendId: "opencode",
              sessionId: "native-1",
              projectId: GLOBAL_SCOPE,
              messages: savedTurn,
              agent: "coco",
            }),
          },
          descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
        }).loadSessionFromHistory(mockTFile({ path: "chat/Saved.md" }));

        expect(replay.backend.loadSession).toHaveBeenCalledWith(
          expect.objectContaining({ sessionId: "native-1", agent: COCO_AGENT })
        );
        expect(session.agentSlug).toBe("coco");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/941 restores the card states its note keeps, so a card the user can still act on comes back with the chat", async () => {
        const replay = buildReplayingBackend();
        const chatStates = { "teammate-draft": { draft: { name: "Nora" } } };
        const draftCard: ChatStateKey<unknown> = { id: "teammate-draft", initial: null };
        const session = await buildManager({
          chatExtensions: [defineChatExtension({ key: draftCard, readFromNote: (saved) => saved })],
          persistence: {
            loadFile: jest.fn().mockResolvedValue({
              backendId: "opencode",
              sessionId: "native-1",
              projectId: GLOBAL_SCOPE,
              messages: savedTurn,
              chatStates,
            }),
          },
          descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
        }).loadSessionFromHistory(mockTFile({ path: "chat/Saved.md" }));

        expect(session.readChatState(draftCard)).toEqual({ draft: { name: "Nora" } });
      });

      it("reopens a chat note whose custom agent cannot load, because custom agents are locked or its folder was removed, as a Copilot chat that still records the agent (https://github.com/Brevilabs/obsidian-copilot-private/issues/937)", async () => {
        const replay = buildReplayingBackend();
        const session = await buildManager({
          persistence: {
            loadFile: jest.fn().mockResolvedValue({
              backendId: "opencode",
              sessionId: "native-1",
              projectId: GLOBAL_SCOPE,
              messages: savedTurn,
              agent: "removed-agent",
            }),
          },
          descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
        }).loadSessionFromHistory(mockTFile({ path: "chat/Saved.md" }));

        expect(replay.backend.loadSession.mock.calls[0][0].agent).toBeUndefined();
        expect(session.agentSlug).toBe("removed-agent");
      });

      it("saves a chat left without a sent message into its own note when it is reopened while still closing for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        jest.useFakeTimers();
        getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: true });
        const file = mockTFile({ path: "chat/Saved.md" });
        const saveSession = jest.fn(async () => ({ path: file.path }));
        const mgr = buildManager({
          persistence: { loadFile: savedChat(savedTurn), saveSession },
        });
        const left = await mgr.loadSessionFromHistory(file);
        getSessionTestHandle(left).setMessages([{ message: "Renamed while open" }], true);
        const cancelled = deferred<undefined>();
        mockSessionCancel.mockImplementationOnce(() => cancelled.promise);
        await mgr.createSession();
        const closed = untilClosed(mgr, left);

        const reopening = mgr.loadSessionFromHistory(file);
        cancelled.resolve(undefined);
        await Promise.all([closed, reopening]);

        expect(saveSession).toHaveBeenCalledWith(
          [{ message: "Renamed while open" }],
          left.backendId,
          expect.objectContaining({ existingPath: file.path })
        );
      });

      it(`hands a chat reopened from its note to onChatReopened after the note's @ runs are on its messages, so the note's runs are the ones kept (${REOPENED_ISSUE})`, async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "saved question", "u1"));
            emit(replayChunk("agent_message_chunk", "replayed answer", "a1"));
          },
        });
        const run = {
          id: "m1",
          agent: "maya",
          name: "Maya",
          status: "stopped" as const,
          startedAt: 1,
        };
        const seen: unknown[] = [];
        const onChatReopened = jest.fn((chat: AgentSession) =>
          seen.push(chat.getDisplayMessages()[0].agentMentions)
        );

        await buildManager({
          persistence: {
            loadFile: savedChat([{ ...savedTurn[0], agentMentions: [run] }, savedTurn[1]]),
          },
          descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
          onChatReopened,
        }).loadSessionFromHistory(mockTFile({ path: "chat/Saved.md" }));

        expect(seen).toEqual([[run]]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/671 shows the replayed chat with its tool calls instead of the note's text when the session reattaches, and drops frames that arrive after the load response", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "replayed question", "u1"));
            emit({
              sessionUpdate: "tool_call",
              toolCallId: "tool-read",
              title: "Read note.md",
              kind: "read",
              status: "completed",
            });
            emit(replayChunk("agent_message_chunk", "replayed answer", "a1"));
          },
        });

        const session = await openSavedChat(replay);
        replay.emit("native-1", replayChunk("agent_message_chunk", "late replayed answer", "a1"));

        expect(senderAndText(session)).toEqual([
          [USER_SENDER, "replayed question"],
          [AI_SENDER, "replayed answer"],
        ]);
        expect(session.store.getDisplayMessages()[1].parts?.map((p) => p.kind)).toEqual([
          "tool_call",
          "text",
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/671 gives replayed messages without send times the note's times so the next autosave keeps them", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "saved question", "u1"));
            emit(replayChunk("agent_message_chunk", "replayed answer", "a1"));
          },
        });

        const session = await openSavedChat(replay);

        expect(session.store.getDisplayMessages().map((m) => [m.message, m.timestamp])).toEqual([
          ["saved question", savedAt],
          ["replayed answer", savedAt],
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/908 shows a continued chat's carried messages as text followed by its replayed turns with their tool cards when its session reattaches, keeps the earlier chats' notes for history it sends again, and leaves the carried count its note holds", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "what was the codeword?", "u1"));
            emit({
              sessionUpdate: "tool_call",
              toolCallId: "tool-read",
              title: "Read note.md",
              kind: "read",
              status: "completed",
            });
            emit(replayChunk("agent_message_chunk", "HERON", "a1"));
          },
        });
        const saveSession = jest.fn(async () => ({ path: "chat/Saved.md" }));
        const manager = buildManager({
          persistence: {
            loadFile: jest.fn().mockResolvedValue({
              backendId: "opencode",
              sessionId: "native-1",
              projectId: GLOBAL_SCOPE,
              carriedMessages: 2,
              continuedFrom: ["chats/original.md"],
              messages: [
                ...savedTurn,
                { ...savedTurn[0], id: "s3", message: "what was the codeword?" },
                { ...savedTurn[1], id: "s4", message: "HERON" },
              ],
            }),
            saveSession,
          },
          descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
        });

        const continuedFrom = jest.spyOn(AgentSession.prototype, "setContinuedFrom");
        const session = await manager.loadSessionFromHistory(mockTFile({ path: "chat/Saved.md" }));
        await manager.saveActiveSession();

        expect(senderAndText(session)).toEqual([
          [USER_SENDER, "saved question"],
          [AI_SENDER, "saved answer"],
          [USER_SENDER, "what was the codeword?"],
          [AI_SENDER, "HERON"],
        ]);
        expect(session.store.getDisplayMessages()[3].parts?.map((p) => p.kind)).toEqual([
          "tool_call",
          "text",
        ]);
        expect(continuedFrom).toHaveBeenCalledWith(["chats/original.md"]);
        continuedFrom.mockRestore();
        expect(saveSession).toHaveBeenLastCalledWith(
          expect.anything(),
          "opencode",
          expect.objectContaining({ sessionId: "native-1", carriedMessages: undefined })
        );
      });

      describe("a reattached chat whose replay matches its note", () => {
        const issue = "https://github.com/Brevilabs/obsidian-copilot-private/issues/921";
        const embed = `![[copilot-image-${"b".repeat(64)}.png]]`;
        const noteTurn: AgentChatMessage[] = [
          {
            id: "s1",
            sender: USER_SENDER,
            message: `look at this\n\n${embed}`,
            isVisible: true,
            timestamp: savedAt,
            context: {
              notes: [],
              urls: [],
              webTabs: [{ url: "https://example.com/", title: "Example" }],
            },
          },
          {
            id: "s2",
            sender: AI_SENDER,
            message: "read it",
            isVisible: true,
            timestamp: savedAt,
            toolsUsed: ["Read (read): note.md"],
          },
        ];
        const replayOf = (...extra: ReplayFrame[]) =>
          buildReplayingBackend({
            onLoad: (emit) => {
              emit(replayChunk("user_message_chunk", "look at this", "u1"));
              emit({
                sessionUpdate: "tool_call",
                toolCallId: "tool-read",
                title: "Read /vault/note.md",
                kind: "read",
                status: "completed",
              });
              emit(replayChunk("agent_message_chunk", "read it", "a1"));
              for (const frame of extra) emit(frame);
            },
          });
        async function reopenAndWait(replay: ReturnType<typeof buildReplayingBackend>) {
          jest.useFakeTimers();
          getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: true });
          const saveSession = jest.fn(async () => ({ path: "chat/Saved.md" }));
          const session = await buildManager({
            persistence: {
              loadFile: jest.fn().mockResolvedValue({
                backendId: "opencode",
                sessionId: "native-1",
                projectId: GLOBAL_SCOPE,
                label: "Look at this",
                usage: { usedTokens: 10, updatedAt: 5 },
                messages: noteTurn,
              }),
              saveSession,
            },
            descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
          }).loadSessionFromHistory(mockTFile({ path: "chat/Saved.md" }));
          await jest.advanceTimersByTimeAsync(5000);
          return { session, saveSession };
        }

        it(`${issue} shows the replayed tool steps with the note's times, the image and context saved under the message and the reply's saved tools-used list`, async () => {
          const { session } = await reopenAndWait(replayOf());

          const [question, reply] = session.store.getDisplayMessages();
          expect([question.message, question.timestamp, question.context]).toEqual([
            `look at this\n\n${embed}`,
            savedAt,
            noteTurn[0].context,
          ]);
          expect([reply.message, reply.timestamp, reply.toolsUsed]).toEqual([
            "read it",
            savedAt,
            ["Read (read): note.md"],
          ]);
          expect(reply.parts?.map((p) => p.kind)).toEqual(["tool_call", "text"]);
        });

        it(`${issue} gives a replayed message that Codex sent with its image as a data URL the note's time and image embed, and leaves the note unwritten`, async () => {
          const codexReplay = buildReplayingBackend({
            onLoad: (emit) => {
              emit(
                replayChunk(
                  "user_message_chunk",
                  "look at this[@image](data:image/png;base64,iVBORw0KGgo=)",
                  "u1"
                )
              );
              emit(replayChunk("agent_message_chunk", "read it", "a1"));
            },
          });

          const { session, saveSession } = await reopenAndWait(codexReplay);

          const [question, reply] = session.store.getDisplayMessages();
          expect([question.message, question.timestamp, reply.timestamp]).toEqual([
            `look at this\n\n${embed}`,
            savedAt,
            savedAt,
          ]);
          expect(saveSession).not.toHaveBeenCalled();
        });

        it(`${issue} leaves the note unwritten when the chat is reopened and left unchanged`, async () => {
          const { saveSession } = await reopenAndWait(replayOf());

          expect(saveSession).not.toHaveBeenCalled();
        });

        it(`${issue} saves the chat when its replay holds a turn the note lacks`, async () => {
          const { saveSession } = await reopenAndWait(
            replayOf(
              replayChunk("user_message_chunk", "later question", "u2"),
              replayChunk("agent_message_chunk", "later answer", "a2")
            )
          );

          expect(saveSession).toHaveBeenCalledTimes(1);
        });
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/3643 opens a fresh session that sends the note's turns to the agent when the backend's store does not know the saved session", async () => {
        const replay = buildReplayingBackend({
          loadSession: jest.fn(async () => {
            throw new Error("Invalid params: session not found: native-1");
          }),
        });

        const session = await openSavedChat(replay);

        expect(session.getBackendSessionId()).not.toBe("native-1");
        expect(senderAndText(session)).toEqual([
          [USER_SENDER, "saved question"],
          [AI_SENDER, "saved answer"],
        ]);
        expect(session.resendSavedHistoryOnNextTurn).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/3643 does not resend the note's turns when the saved session reattaches", async () => {
        const resend = jest.spyOn(AgentSession.prototype, "resendSavedHistoryOnNextTurn");
        const replay = buildReplayingBackend({
          loadSession: jest.fn(async () => {
            throw new MethodUnsupportedError("session/load");
          }),
        });

        const session = await openSavedChat(replay);

        expect(session.getBackendSessionId()).toBe("native-1");
        expect(resend).not.toHaveBeenCalled();
        resend.mockRestore();
      });

      const ISSUE_1118 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1118";
      async function reopenTitledChat(noteTitle: string, indexTitle: string) {
        const index = new AgentSessionIndex(makeIndexStorage(), "plugins/copilot/index.json");
        await index.recordSession({
          backendId: "opencode",
          sessionId: "native-1",
          title: indexTitle,
          titleSource: "agent",
          createdAtMs: 1_000,
          lastAccessedAtMs: 1_000,
        });
        const replay = buildReplayingBackend();
        return buildManager({
          persistence: {
            loadFile: jest.fn().mockResolvedValue({
              backendId: "opencode",
              sessionId: "native-1",
              projectId: GLOBAL_SCOPE,
              messages: savedTurn,
              label: noteTitle,
            }),
          },
          sessionIndex: index,
          descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
        }).loadSessionFromHistory(mockTFile({ path: "chat/Saved.md" }));
      }

      it(`${ISSUE_1118} keeps a title the agent chose as the agent's when the index still has that title, so the agent can retitle the reopened chat`, async () => {
        const session = await reopenTitledChat("Nile", "Nile");

        expect(session.getLabel()).toBe("Nile");
        expect(session.getLabelSource()).toBe("agent");
      });

      it(`${ISSUE_1118} keeps the note's title as the user's when it differs from the agent's title in the index, since the user renamed the chat while it was closed`, async () => {
        const session = await reopenTitledChat("My river pick", "Nile");

        expect(session.getLabel()).toBe("My river pick");
        expect(session.getLabelSource()).toBe("user");
      });

      describe("a saved chat with no resumable session", () => {
        const issue = "https://github.com/Brevilabs/obsidian-copilot-private/issues/814";
        const NOTE = "chats/agent__browsed.md";

        async function openBrowsedChat(goneSessionId?: string, unreadReply?: ChatReply) {
          jest.useFakeTimers();
          getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: true });
          const files: Record<string, FakeFrontmatter> = {
            [NOTE]: { epoch: 1_000, topic: "Browsed", backendId: "opencode" },
          };
          if (goneSessionId) files[NOTE].sessionId = goneSessionId;
          const { backend } = buildReplayingBackend({
            loadSession: jest.fn(async () => {
              throw new Error(`Invalid params: session not found: ${goneSessionId}`);
            }),
          });
          const harness = buildHistoryHarness({
            files,
            createBackendProcess: jest.fn(() => backend),
          });
          if (goneSessionId) {
            await harness.index.recordSession({
              backendId: "opencode",
              sessionId: goneSessionId,
              title: "Browsed",
              createdAtMs: 1_000,
              lastAccessedAtMs: 1_000,
            });
            if (unreadReply) {
              await harness.index.recordReply("opencode", goneSessionId, unreadReply, true, 1_000);
            }
          }
          Object.assign(harness.persistence, {
            loadFile: jest.fn(async () => ({
              backendId: "opencode",
              sessionId: goneSessionId,
              projectId: GLOBAL_SCOPE,
              messages: savedTurn,
            })),
          });
          (harness.persistence.saveSession as jest.Mock).mockImplementation(
            async (_messages, _backendId, options: { sessionId?: string | null }) => {
              if (options.sessionId) files[NOTE].sessionId = options.sessionId;
              return { path: NOTE };
            }
          );
          const session = await harness.manager.loadSessionFromHistory(new MockTFile(NOTE));
          return { ...harness, files, session };
        }

        async function autosave(session: AgentSession) {
          getSessionTestHandle(session).setMessages(savedTurn, true);
          await jest.advanceTimersByTimeAsync(2000);
        }

        it(`${issue} leaves its note's session and the session index untouched when it is opened and left before a message is sent`, async () => {
          const { manager, index, files, session } = await openBrowsedChat();
          await autosave(session);

          const closed = untilClosed(manager, session);
          await manager.createSession();
          await closed;

          expect(files[NOTE].sessionId).toBeUndefined();
          expect(await index.getEntries()).toEqual([]);
          expect((await manager.getChatHistoryItems()).map((i) => i.id)).toEqual([NOTE]);
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/908 records every saved message as told to the agent as history once a message is sent in the new session", async () => {
          const { persistence, session } = await openBrowsedChat();
          getSessionTestHandle(session).sendPrompt();
          await autosave(session);

          expect((persistence.saveSession as jest.Mock).mock.lastCall?.[2]).toMatchObject({
            sessionId: session.getBackendSessionId(),
            carriedMessages: savedTurn.length,
          });
        });

        it(`${issue} saves its new session into the note once a message is sent in it`, async () => {
          const { manager, files, session } = await openBrowsedChat();
          getSessionTestHandle(session).sendPrompt();
          await autosave(session);

          expect(files[NOTE].sessionId).toBe(session.getBackendSessionId());
          expect((await manager.getChatHistoryItems()).map((i) => i.id)).toEqual([NOTE]);
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/902 lists the chat once in history and forgets its unresumable session once a message is sent in the session that replaced it", async () => {
          const { manager, index, session } = await openBrowsedChat("gone-1");
          getSessionTestHandle(session).sendPrompt();
          await autosave(session);

          expect((await index.getEntries()).map((e) => e.sessionId)).toEqual([
            session.getBackendSessionId(),
          ]);
          expect((await manager.getChatHistoryItems()).map((i) => i.id)).toEqual([NOTE]);
        });

        it(`clears the unread state the chat has under its unresumable session when it is opened (${ISSUE_1059})`, async () => {
          const reply = { kind: "reply" as const, text: "Done.", images: [] };
          const { manager, index } = await openBrowsedChat("gone-1", reply);

          expect(await index.getEntry("opencode", "gone-1")).toMatchObject({
            unread: undefined,
            reply,
          });
          expect((await manager.getChatHistoryItems())[0]).toMatchObject({ id: NOTE, reply });
          expect((await manager.getChatHistoryItems())[0].unread).toBeUndefined();
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/902 keeps its unresumable session in the session index when it is opened and left before a message is sent", async () => {
          const { manager, index, session } = await openBrowsedChat("gone-1");
          await autosave(session);

          expect((await index.getEntries()).map((e) => e.sessionId)).toEqual(["gone-1"]);
          expect((await manager.getChatHistoryItems()).map((i) => i.id)).toEqual([NOTE]);
        });
      });

      it("keeps the chat shown and its project until a chat from another project has loaded, so nothing starts a chat in that project meanwhile, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", async () => {
        seedProjects("proj-fall");
        const mgr = buildManager({
          persistence: {
            loadFile: jest.fn().mockResolvedValue({
              backendId: "opencode",
              projectId: "proj-fall",
              messages: savedTurn,
            }),
          },
        });
        const shown = await createWorkedSession(mgr, undefined, GLOBAL_SCOPE);
        const loadStarted = deferred();
        const loadReleased = deferred();
        ensureAgentsFileForDiscoverySpy.mockImplementationOnce(async () => {
          loadStarted.resolve();
          await loadReleased.promise;
        });

        const loading = mgr.loadSessionFromHistory(mockTFile({ path: "chat/Fall.md" }));
        await loadStarted.promise;

        expect(mgr.getActiveProjectId()).toBe(GLOBAL_SCOPE);
        expect(mgr.getActiveSession()).toBe(shown);
        loadReleased.resolve();
        const loaded = await loading;
        expect(mgr.getActiveSession()).toBe(loaded);
        expect(mgr.getActiveProjectId()).toBe("proj-fall");
      });

      it("reattaches a project chat to its project scope", async () => {
        seedProjects("proj-ctx");
        const replay = buildReplayingBackend();

        await buildManager({
          persistence: {
            loadFile: jest.fn().mockResolvedValue({
              backendId: "opencode",
              sessionId: "native-1",
              projectId: "proj-ctx",
              messages: savedTurn,
            }),
          },
          descriptor: buildDescriptor({ createBackendProcess: () => replay.backend }),
        }).loadSessionFromHistory(mockTFile({ path: "chat/Saved.md" }));

        expect(replay.backend.loadSession).toHaveBeenCalledWith(
          expect.objectContaining({ sessionId: "native-1", projectId: "proj-ctx" })
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/635 keeps the replayed chat when the note also holds a /compact turn that the agent's replay omits", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "replayed question", "u1"));
            emit({
              sessionUpdate: "tool_call",
              toolCallId: "tool-read",
              title: "Read note.md",
              kind: "read",
              status: "completed",
            });
            emit(replayChunk("agent_message_chunk", "replayed answer", "a1"));
          },
        });

        const session = await openSavedChat(replay, [
          ...savedTurn,
          { id: "s3", sender: USER_SENDER, message: "/compact", isVisible: true, timestamp: null },
        ]);

        expect(senderAndText(session)).toEqual([
          [USER_SENDER, "replayed question"],
          [AI_SENDER, "replayed answer"],
        ]);
        expect(session.store.getDisplayMessages()[1].parts?.map((p) => p.kind)).toEqual([
          "tool_call",
          "text",
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/671 shows the note's messages when the reattached session replays nothing", async () => {
        const replay = buildReplayingBackend({
          loadSession: jest.fn(async () => {
            throw new MethodUnsupportedError("session/load");
          }),
        });

        const session = await openSavedChat(replay);

        expect(senderAndText(session)).toEqual([
          [USER_SENDER, "saved question"],
          [AI_SENDER, "saved answer"],
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/671 shows the note's messages when the note holds a fanout turn the agent's own session never saw", async () => {
        const fanoutBody = [
          "<!--copilot:multi-agent v=1-->",
          "<!--copilot:summary-->",
          "### Summary",
          "the summary",
          '<!--copilot:agent id="codex" name="codex" status="done"-->',
          "### codex",
          "codex answer",
          "<!--copilot:multi-agent-end-->",
        ].join("\n");
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "replayed question", "u1"));
            emit(replayChunk("agent_message_chunk", "replayed answer", "a1"));
          },
        });

        const session = await openSavedChat(replay, [
          ...savedTurn,
          { id: "s3", sender: USER_SENDER, message: "ask both", isVisible: true, timestamp: null },
          { id: "s4", sender: AI_SENDER, message: fanoutBody, isVisible: true, timestamp: null },
        ]);

        expect(senderAndText(session)).toEqual([
          [USER_SENDER, "saved question"],
          [AI_SENDER, "saved answer"],
          [USER_SENDER, "ask both"],
          [AI_SENDER, fanoutBody],
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/638 keeps the replayed chat and its compaction row when the note also holds the /compact turn the replay never repeats", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "replayed question", "u1"));
            emit(replayChunk("agent_message_chunk", "replayed answer", "a1"));
            emit({ sessionUpdate: "compaction", id: "c1", status: "completed", trigger: "manual" });
          },
        });

        const session = await openSavedChat(replay, [
          ...savedTurn,
          { id: "s3", sender: USER_SENDER, message: "/compact", isVisible: true, timestamp: null },
          { id: "s4", sender: AI_SENDER, message: "", isVisible: true, timestamp: null },
        ]);

        expect(senderAndText(session)).toEqual([
          [USER_SENDER, "replayed question"],
          [AI_SENDER, "replayed answer"],
        ]);
        expect(
          session.store
            .getDisplayMessages()
            .flatMap((m) => m.parts ?? [])
            .filter((p) => p.kind === "compaction")
        ).toHaveLength(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/671 shows the note's messages when the note holds a refused turn that never reached the agent", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "replayed question", "u1"));
            emit(replayChunk("agent_message_chunk", "replayed answer", "a1"));
          },
        });
        const refusal = "This chat's model isn't enabled. Pick an enabled model to continue.";

        const session = await openSavedChat(replay, [
          ...savedTurn,
          { id: "s3", sender: USER_SENDER, message: "try again", isVisible: true, timestamp: null },
          { id: "s4", sender: AI_SENDER, message: refusal, isVisible: true, timestamp: null },
        ]);

        expect(senderAndText(session)).toEqual([
          [USER_SENDER, "saved question"],
          [AI_SENDER, "saved answer"],
          [USER_SENDER, "try again"],
          [AI_SENDER, refusal],
        ]);
      });

      it("reopens a chat with the sidecar snapshot restored onto the session, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const NOTE = "chats/reopened.md";
        const state = savedState();
        const { manager, persistence } = buildHistoryHarness({
          files: { [NOTE]: { epoch: 1_000, backendId: "opencode", topic: "Saved" } },
        });
        Object.assign(persistence, {
          loadFile: jest.fn(async () => ({
            backendId: "opencode",
            projectId: GLOBAL_SCOPE,
            label: "Saved",
            messages: [{ sender: USER_SENDER, message: "Question", isVisible: true }],
            taskState: state,
          })),
        });

        const session = await manager.loadSessionFromHistory(new MockTFile(NOTE));

        expect(jest.mocked(session.restoreTaskPersistence).mock.calls[0]).toEqual([state]);
      });
    });

    describe("loadNativeSessionFromHistory()", () => {
      it("keeps the chat shown and its project until a chat from another project has loaded, so nothing starts a chat in that project meanwhile, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1132", async () => {
        seedProjects("proj-fall");
        const { manager, index } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => buildReplayingBackend().backend),
        });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "fall-chat",
          title: "Launch video plan",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
          projectId: "proj-fall",
        });
        const shown = await createWorkedSession(manager, "opencode", GLOBAL_SCOPE);
        const loadStarted = deferred();
        const loadReleased = deferred();
        ensureAgentsFileForDiscoverySpy.mockImplementationOnce(async () => {
          loadStarted.resolve();
          await loadReleased.promise;
        });

        const loading = manager.loadNativeSessionFromHistory("opencode", "fall-chat");
        await loadStarted.promise;

        expect(manager.getActiveProjectId()).toBe(GLOBAL_SCOPE);
        expect(manager.getActiveSession()).toBe(shown);
        loadReleased.resolve();
        const loaded = await loading;
        expect(manager.getActiveSession()).toBe(loaded);
        expect(manager.getActiveProjectId()).toBe("proj-fall");
      });

      it(`clears the saved unread state of a chat opened after Copilot restarted, and keeps the summary saved before the restart as its messages load (${ISSUE_1059})`, async () => {
        jest.useFakeTimers();
        getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: false });
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "Run echo hi.", "u1"));
            emit(replayChunk("agent_message_chunk", "I'll run echo hi.", "a1"));
          },
        });
        const { manager, index } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });
        await index.recordSession({
          backendId: "opencode",
          sessionId: "s1",
          title: "Launch budget",
          createdAtMs: 1_000,
          lastAccessedAtMs: 2_000,
        });
        const reply = { kind: "waiting" as const, text: "Run echo hi", images: [] };
        await index.recordReply("opencode", "s1", reply, true, 3_000);

        const reopened = await manager.loadNativeSessionFromHistory("opencode", "s1");
        await jest.advanceTimersByTimeAsync(2000);

        expect(senderAndText(reopened)).toEqual([
          [USER_SENDER, "Run echo hi."],
          [AI_SENDER, "I'll run echo hi."],
        ]);

        expect(await index.getEntry("opencode", "s1")).toMatchObject({ unread: undefined, reply });
      });

      it("reopens a custom agent chat that has no note as the agent its chat index records", async () => {
        jest.useFakeTimers();
        getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: false });
        const replay = buildReplayingBackend();
        const { manager } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });
        const chat = await manager.createSession(
          "opencode",
          GLOBAL_SCOPE,
          undefined,
          undefined,
          "coco"
        );
        const sessionId = chat.getBackendSessionId()!;
        getSessionTestHandle(chat).setMessages([{ message: "What do you handle?" }], true);
        await jest.advanceTimersByTimeAsync(2000);
        await manager.closeChatSession(buildNativeChatId("opencode", sessionId));

        const reopened = await manager.loadNativeSessionFromHistory("opencode", sessionId);

        expect(replay.backend.loadSession).toHaveBeenCalledWith(
          expect.objectContaining({ sessionId, agent: COCO_AGENT })
        );
        expect(reopened.agentSlug).toBe("coco");
      });

      it("reopens a shut-down chat on the model and effort it last ran instead of the agent's default (https://github.com/logancyang/obsidian-copilot/issues/4274)", async () => {
        jest.useFakeTimers();
        getSettingsMock.mockReturnValue({ ...getSettingsMock(), autosaveChat: false });
        const state = (baseModelId: string, effort: string): BackendState => ({
          model: {
            current: { baseModelId, effort },
            availableModels: [],
            apply: { kind: "setModel" },
          },
          mode: null,
        });
        const replay = buildReplayingBackend({
          loadSession: jest.fn(async ({ sessionId }: { sessionId: string }) => ({
            sessionId,
            state: state("sonnet", "high"),
          })),
        });
        const backend = {
          ...replay.backend,
          setSessionModel: jest.fn(async ({ modelId }: { modelId: string }) => {
            const selection = JSON.parse(modelId);
            return state(selection.baseModelId, selection.effort);
          }),
        };
        const { manager } = buildHistoryHarness({
          backendId: "claude",
          createBackendProcess: jest.fn(() => backend),
          applySelection: async (session, selection) =>
            session.applyModelWireId(JSON.stringify(selection)),
        });
        const chat = await manager.createSession("claude");
        const sessionId = chat.getBackendSessionId()!;
        jest.spyOn(chat, "getState").mockReturnValue(state("opus", "high"));
        getSessionTestHandle(chat).setMessages([{ message: "Read the PNG" }], true);
        await jest.advanceTimersByTimeAsync(2000);
        await manager.closeChatSession(buildNativeChatId("claude", sessionId));

        const reopened = await manager.loadNativeSessionFromHistory("claude", sessionId);

        expect(reopened).not.toBe(chat);
        expect(reopened.getState()?.model?.current).toEqual({
          baseModelId: "opus",
          effort: "high",
        });
      });

      it(`hands a chat reopened without a note to onChatReopened once its history is replayed, so the chat's @ runs can be read back from it (${REOPENED_ISSUE})`, async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "@Maya review the plan", "u1"));
            emit(replayChunk("agent_message_chunk", "Asked Maya.", "a1"));
          },
        });
        const replayed: string[] = [];
        const onChatReopened = jest.fn((chat: AgentSession) =>
          replayed.push(...chat.getDisplayMessages().map((m) => m.message))
        );
        const { manager } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
          onChatReopened,
        });

        const session = await manager.loadNativeSessionFromHistory("opencode", "saved-chat");

        expect(onChatReopened).toHaveBeenCalledTimes(1);
        expect(onChatReopened).toHaveBeenCalledWith(session);
        expect(replayed).toEqual(["@Maya review the plan", "Asked Maya."]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/602 keeps the frames replayed before the load response as history bubbles and drops out-of-turn frames that arrive after it", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "test", "u1"));
            emit(replayChunk("agent_message_chunk", "first ", "a1"));
          },
        });
        const { manager } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });

        const session = await manager.loadNativeSessionFromHistory("opencode", "saved-chat");
        replay.emit("saved-chat", replayChunk("agent_message_chunk", "second", "a1"));

        expect(senderAndText(session)).toEqual([
          [USER_SENDER, "test"],
          [AI_SENDER, "first "],
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/643 shows a reopened Claude chat's thinking, tool call with its result, todo plan, and reply from the frames its backend replays during load", async () => {
        const replay = buildReplayingBackend({
          onLoad: (emit) => {
            emit(replayChunk("user_message_chunk", "rename the note", "u1"));
            emit({ sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "mv" } });
            emit({
              sessionUpdate: "tool_call",
              toolCallId: "tool-mv",
              title: "Bash: mv a.md b.md",
              kind: "execute",
              status: "in_progress",
            });
            emit({ sessionUpdate: "tool_call_update", toolCallId: "tool-mv", status: "completed" });
            emit({
              sessionUpdate: "plan",
              entries: [{ content: "Rename the note", status: "completed", priority: "medium" }],
            });
            emit(replayChunk("agent_message_chunk", "Renamed.", "a1"));
          },
        });
        const { manager } = buildHistoryHarness({
          backendId: "claude",
          createBackendProcess: jest.fn(() => replay.backend),
        });

        const session = await manager.loadNativeSessionFromHistory("claude", "saved-chat");

        const [user, reply] = session.store.getDisplayMessages();
        expect(session.store.getDisplayMessages()).toHaveLength(2);
        expect([user.sender, user.message]).toEqual([USER_SENDER, "rename the note"]);
        expect(reply.parts?.map((p) => p.kind)).toEqual(["thought", "tool_call", "plan", "text"]);
        expect(reply.parts?.find((p) => p.kind === "tool_call")).toMatchObject({
          id: "tool-mv",
          status: "completed",
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/602 registers the chat's handler before asking the backend to load the session", async () => {
        const replay = buildReplayingBackend();
        const { manager } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });

        await manager.loadNativeSessionFromHistory("opencode", "saved-chat");

        expect(replay.handlerCountAtOpen.load).toBe(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/602 registers the chat's handler before falling back to resumeSession when load is unsupported", async () => {
        const replay = buildReplayingBackend({
          loadSession: jest.fn(async () => {
            throw new MethodUnsupportedError("session/load");
          }),
        });
        const { manager } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });

        await manager.loadNativeSessionFromHistory("opencode", "saved-chat");

        expect(replay.backend.resumeSession).toHaveBeenCalledTimes(1);
        expect(replay.handlerCountAtOpen.resume).toBe(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/602 drops out-of-turn agent frames for a chat reopened through resumeSession, which replays nothing", async () => {
        const replay = buildReplayingBackend({
          loadSession: jest.fn(async () => {
            throw new MethodUnsupportedError("session/load");
          }),
        });
        const { manager } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });

        const session = await manager.loadNativeSessionFromHistory("opencode", "saved-chat");
        replay.emit("saved-chat", replayChunk("agent_message_chunk", "background", "a1"));

        expect(senderAndText(session)).toEqual([]);
      });

      it.each([
        ["load fails", new Error("load blew up"), undefined],
        [
          "load is unsupported and resume fails",
          new MethodUnsupportedError("session/load"),
          new Error("resume blew up"),
        ],
      ] as const)(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/602 disposes the attached chat and opens nothing when %s",
        async (_case, loadError, resumeError) => {
          const replay = buildReplayingBackend({
            loadSession: jest.fn(async () => {
              throw loadError;
            }),
            ...(resumeError
              ? {
                  resumeSession: jest.fn(async () => {
                    throw resumeError;
                  }),
                }
              : {}),
          });
          const { manager } = buildHistoryHarness({
            createBackendProcess: jest.fn(() => replay.backend),
          });

          await expect(
            manager.loadNativeSessionFromHistory("opencode", "saved-chat")
          ).rejects.toThrow("Could not resume");

          expect(replay.unregister).toHaveBeenCalledTimes(1);
          expect(manager.getSessions()).toEqual([]);
        }
      );

      it("matches live sessions by the (backendId, sessionId) pair, not session id alone", async () => {
        const { manager } = buildHistoryHarness();
        const session = await manager.createSession("opencode");
        const liveId = session.getBackendSessionId()!;

        await expect(manager.loadNativeSessionFromHistory("opencode", liveId)).resolves.toBe(
          session
        );

        await expect(manager.loadNativeSessionFromHistory("codex", liveId)).rejects.toThrow();
        expect(manager.getActiveSession()).toBe(session);
      });

      it("does not spawn or load history through an incompatible binary (https://github.com/Brevilabs/obsidian-copilot-private/issues/531)", async () => {
        const createBackendProcess = jest.fn(() => makeMockBackendProcess());
        const { manager } = buildHistoryHarness({
          installState: {
            kind: "incompatible",
            source: "custom",
            currentVersion: "1",
            minVersion: "2",
            message: "Update required",
          },
          createBackendProcess,
        });
        await expect(
          manager.loadNativeSessionFromHistory("opencode", "saved-chat")
        ).rejects.toThrow("Could not resume");
        expect(createBackendProcess).not.toHaveBeenCalled();
        expect(manager.getActiveSession()).toBeNull();
        expect(manager.getLastError()).toContain("Update required");
      });

      it("applies persisted backend config and mode before returning a resumed session", async () => {
        const backendState = (effort: string, mode: "default" | "auto"): BackendState => ({
          model: {
            current: { baseModelId: "sonnet", effort },
            availableModels: [],
            apply: { kind: "setModel" },
          },
          mode: {
            current: mode,
            options: [
              { value: "default", label: "Default" },
              { value: "auto", label: "Auto" },
            ],
            apply: {
              default: { kind: "setMode", nativeId: "default" },
              auto: { kind: "setMode", nativeId: "bypassPermissions" },
            },
          },
        });
        const setSessionConfigOption = jest.fn(async () => backendState("high", "default"));
        const setSessionMode = jest.fn(async () => backendState("high", "auto"));
        const backend = buildResumeOnlyBackend({
          resumeSession: jest.fn(async ({ sessionId }: { sessionId: string }) => ({
            sessionId,
            state: backendState("low", "default"),
          })),
          setSessionConfigOption,
          setSessionMode,
        });
        const applyStarted = deferred();
        const applyRelease = deferred();
        const applyInitialSessionConfig = jest.fn(async (session: AgentSession) => {
          applyStarted.resolve();
          await applyRelease.promise;
          await session.setConfigOption("effort", "high");
        });
        const { manager } = buildHistoryHarness({
          backendId: "claude",
          createBackendProcess: jest.fn(() => backend),
          applyInitialSessionConfig,
        });
        getSettingsMock.mockReturnValue({
          agentMode: {
            activeBackend: "claude",
            backends: { claude: { defaultMode: "auto" } },
          },
        });

        let returned = false;
        const loading = manager
          .loadNativeSessionFromHistory("claude", "saved-chat")
          .then((session) => {
            returned = true;
            return session;
          });
        await applyStarted.promise;
        await Promise.resolve();
        expect(returned).toBe(false);

        applyRelease.resolve();
        const session = await loading;

        expect(applyInitialSessionConfig).toHaveBeenCalledWith(
          session,
          expect.objectContaining({ agentMode: expect.any(Object) }),
          undefined
        );
        expect(setSessionConfigOption).toHaveBeenCalledWith({
          sessionId: "saved-chat",
          configId: "effort",
          value: "high",
        });
        expect(setSessionMode).toHaveBeenCalledWith({
          sessionId: "saved-chat",
          modeId: "bypassPermissions",
        });
        expect(session.getState()?.model?.current.effort).toBe("high");
        expect(session.getState()?.mode?.current).toBe("auto");
      });

      it("keeps focus on the most recently opened history row when resumes finish out of order", async () => {
        const backend = buildResumeOnlyBackend();
        const firstStarted = deferred();
        const firstRelease = deferred();
        const applyInitialSessionConfig = jest.fn(async (session: AgentSession) => {
          if (session.getBackendSessionId() !== "first-chat") return;
          firstStarted.resolve();
          await firstRelease.promise;
        });
        const { manager } = buildHistoryHarness({
          backendId: "claude",
          createBackendProcess: jest.fn(() => backend),
          applyInitialSessionConfig,
        });

        const firstLoading = manager.loadNativeSessionFromHistory("claude", "first-chat");
        await firstStarted.promise;
        const second = await manager.loadNativeSessionFromHistory("claude", "second-chat");
        expect(manager.getActiveSession()).toBe(second);

        firstRelease.resolve();
        const first = await firstLoading;

        expect(first).not.toBe(second);
        expect(manager.getSessions()).toHaveLength(2);
        expect(manager.getActiveSession()).toBe(second);
      });

      it("shares one in-flight resume when the same history row is opened twice", async () => {
        const backend = buildResumeOnlyBackend();
        const applyStarted = deferred();
        const applyRelease = deferred();
        const applyInitialSessionConfig = jest.fn(async () => {
          applyStarted.resolve();
          await applyRelease.promise;
        });
        const { manager } = buildHistoryHarness({
          backendId: "claude",
          createBackendProcess: jest.fn(() => backend),
          applyInitialSessionConfig,
        });

        const firstLoading = manager.loadNativeSessionFromHistory("claude", "saved-chat");
        await applyStarted.promise;
        const secondLoading = manager.loadNativeSessionFromHistory("claude", "saved-chat");
        applyRelease.resolve();
        const [first, second] = await Promise.all([firstLoading, secondLoading]);

        expect(first).toBe(second);
        expect(backend.resumeSession).toHaveBeenCalledTimes(1);
        expect(applyInitialSessionConfig).toHaveBeenCalledTimes(1);
        expect(manager.getSessions()).toEqual([first]);
        expect(manager.getActiveSession()).toBe(first);
      });

      it("keeps the chat shown and its project when a chat from another project fails to load", async () => {
        seedProjects("proj-rollback");
        const mgr = buildManager();
        await mgr.startNewProjectChat("proj-rollback");
        const projectSession = mgr.getActiveSession();
        expect(mgr.getActiveProjectId()).toBe("proj-rollback");

        await expect(mgr.loadNativeSessionFromHistory("codex", "missing")).rejects.toThrow();

        expect(mgr.getActiveProjectId()).toBe("proj-rollback");
        expect(mgr.getActiveSession()).toBe(projectSession);
      });

      it("reopens a chat left a moment ago in a new session once its old session has closed for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const liveSessionsAtLoad: AgentSession[][] = [];
        const replay = buildReplayingBackend({
          loadSession: jest.fn(async ({ sessionId }: { sessionId: string }) => {
            liveSessionsAtLoad.push(manager.getSessions());
            return { sessionId, state: { model: null, mode: null } };
          }),
        });
        const RELEASE_MS = 1_000;
        replay.backend.closeSession.mockImplementation(
          () => new Promise((resolve) => window.setTimeout(() => resolve(undefined), RELEASE_MS))
        );
        const { manager } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });
        const left = await manager.loadNativeSessionFromHistory("opencode", "saved-chat");
        jest.useFakeTimers();
        await manager.createSession();

        const reopening = manager.loadNativeSessionFromHistory("opencode", "saved-chat");
        await jest.advanceTimersByTimeAsync(RELEASE_MS);
        const reopened = await reopening;

        expect(reopened).not.toBe(left);
        expect(liveSessionsAtLoad).toHaveLength(2);
        expect(liveSessionsAtLoad[1]).not.toContain(left);
        expect(manager.getActiveSession()).toBe(reopened);
      });

      it("reopens the same session when the chat's Shut down fails while the chat is being reopened for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const replay = buildReplayingBackend();
        const { manager } = buildHistoryHarness({
          createBackendProcess: jest.fn(() => replay.backend),
        });
        const chat = await manager.loadNativeSessionFromHistory("opencode", "saved-chat");
        let failRelease!: (error: Error) => void;
        replay.backend.closeSession.mockImplementationOnce(
          () =>
            new Promise((_resolve, reject) => {
              failRelease = reject;
            })
        );

        const closing = manager.closeChatSession(nativeIdOf(chat));
        const reopening = manager.loadNativeSessionFromHistory("opencode", "saved-chat");
        failRelease(new Error("release failed"));

        await expect(closing).rejects.toThrow("release failed");
        await expect(reopening).resolves.toBe(chat);
        expect(manager.getSessions()).toEqual([chat]);
      });
    });

    describe("startNewProjectChat()", () => {
      const PROJECT_ID = "proj-enter";

      function makeRecord(contextSource: ProjectConfig["contextSource"]): ProjectFileRecord {
        return {
          project: {
            id: PROJECT_ID,
            name: PROJECT_ID,
            systemPrompt: "",
            contextSource,
            created: 0,
            UsageTimestamps: 0,
          },
          filePath: `Projects/${PROJECT_ID}/project.md`,
          folderName: PROJECT_ID,
        };
      }

      function publish(record: ProjectFileRecord): void {
        projectsState.updateCachedProjectRecords([record]);
      }

      beforeEach(() => seedProjects(PROJECT_ID));

      it("closes the chat left without a sent message when entering a project and keeps one the user sent a message in for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const mgr = buildManager();
        const worked = await createWorkedSession(mgr);
        getSessionTestHandle(worked).setHasUserVisibleMessages(true);
        await mgr.createSession();
        const landing = mgr.getActiveSession()!;
        const closed = untilClosed(mgr, landing);

        await mgr.startNewProjectChat(PROJECT_ID);
        await closed;

        expect(closedSessions()).toEqual([landing]);
        expect(mgr.getSessions()).toContain(worked);
      });

      it("opens a chat in the newly created project and records its use (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)", async () => {
        const mgr = buildManager();
        await mgr.startNewProjectChat(PROJECT_ID);
        expect(mgr.getActiveSession()?.projectId).toBe(PROJECT_ID);
        expect(ProjectFileManager.getInstance).toHaveBeenCalled();
        expect(mockTouchProjectLastUsed).toHaveBeenCalledWith(PROJECT_ID);
      });

      it("ensures vault-root instruction discovery before a project session, not just global", async () => {
        const mgr = buildManager();
        await mgr.startNewProjectChat(PROJECT_ID);
        expect(ensureAgentsFileForDiscoverySpy).toHaveBeenCalledWith(expect.anything(), "");
        expect(ensureAgentsFileForDiscoverySpy).toHaveBeenCalledWith(
          expect.anything(),
          `Projects/${PROJECT_ID}`
        );
      });

      it("does not touch when the spawn fails", async () => {
        const mgr = buildManager();
        mockBackendStart.mockRejectedValueOnce(new Error("spawn boom"));

        await expect(mgr.startNewProjectChat(PROJECT_ID)).rejects.toThrow();

        expect(mockTouchProjectLastUsed).not.toHaveBeenCalled();
      });

      it("touches only the current scope when another enter wins the spawn race", async () => {
        const OTHER_ID = "proj-other";
        seedProjects(PROJECT_ID, OTHER_ID);
        const mgr = buildManager();

        const enterStale = mgr.startNewProjectChat(PROJECT_ID);
        const enterWinner = mgr.startNewProjectChat(OTHER_ID);
        await Promise.all([enterStale, enterWinner]);

        expect(mockTouchProjectLastUsed).toHaveBeenCalledWith(OTHER_ID);
        expect(mockTouchProjectLastUsed).not.toHaveBeenCalledWith(PROJECT_ID);
      });

      it("rolls the entered scope back to the chat shown before, even one without a sent message, when its auto-spawn fails for https://github.com/Brevilabs/obsidian-copilot-private/issues/812", async () => {
        const OTHER_ID = "proj-other-fail";
        seedProjects(PROJECT_ID, OTHER_ID);
        const mgr = buildManager();
        await mgr.startNewProjectChat(PROJECT_ID);
        const projectSession = mgr.getActiveSession();
        expect(mgr.getActiveProjectId()).toBe(PROJECT_ID);

        sessionCreateSpy.mockImplementationOnce(() => {
          throw new Error("spawn boom");
        });
        await expect(mgr.startNewProjectChat(OTHER_ID)).rejects.toThrow();

        expect(mgr.getActiveProjectId()).toBe(PROJECT_ID);
        expect(mgr.getActiveSession()).toBe(projectSession);
      });

      it("leaves the first message without an update note, since its context block is built from the current vault", async () => {
        jest.useFakeTimers();
        publish(makeRecord({ inclusions: "Notes" }));
        const app = buildApp();
        const mgr = buildManager({ app });
        await mgr.startNewProjectChat(PROJECT_ID);
        const hooks = sessionCreateSpy.mock.calls.at(-1)![0];

        const onModify = (app.vault.on as jest.Mock).mock.calls.find(
          ([event]) => event === "modify"
        )![1];
        onModify(mockTFile({ path: "Notes/topic.md", extension: "md" }));

        hooks.getProjectContextBlock!();
        expect(hooks.getProjectContextUpdates!()).toBeNull();
      });

      it("hands a project session the update note once per change until it acknowledges the epoch", async () => {
        publish(makeRecord({ webUrls: "https://a.com" }));
        const mgr = buildManager();
        await mgr.startNewProjectChat(PROJECT_ID);
        await flushTimers();
        const hooks = sessionCreateSpy.mock.calls.at(-1)![0];
        expect(hooks.getProjectContextUpdates!()).toBeNull();

        publish(makeRecord({ webUrls: "https://a.com\nhttps://b.com" }));

        const update = hooks.getProjectContextUpdates!();
        expect(update?.block).toContain("<project_context_updates>");
        hooks.markProjectContextUpdatesDelivered!(update!.epoch);
        expect(hooks.getProjectContextUpdates!()).toBeNull();
      });
    });
  });
});
