/* eslint-disable obsidianmd/no-tfile-tfolder-cast -- test fixtures; not real TFiles */
jest.mock("obsidian", () => {
  const actual = jest.requireActual<Record<string, unknown>>("obsidian");
  const { StateField } =
    jest.requireActual<typeof import("@codemirror/state")>("@codemirror/state");
  return {
    ...actual,
    editorInfoField: StateField.define<unknown>({ create: () => null, update: (value) => value }),
    Plugin: class Plugin {},
    PluginSettingTab: class PluginSettingTab {},
    MarkdownView: class MarkdownView {},
    addIcon: jest.fn(),
  };
});
jest.mock("@/LLMProviders/chatModelManager", () => ({
  __esModule: true,
  default: { getInstance: jest.fn() },
}));

jest.mock("@/logger", () => ({
  logError: jest.fn(),
  logFatalError: jest.fn(),
  logInfo: jest.fn(),
  logWarn: jest.fn(),
}));
jest.mock("@/services/settingsPersistence", () => ({
  flushPersistence: jest.fn().mockResolvedValue(undefined),
  persistSettings: jest.fn(),
  loadSettingsWithKeychain: jest.fn(),
  resetPersistenceState: jest.fn(),
}));
jest.mock("@/logFileManager", () => ({
  logFileManager: {
    clear: jest.fn().mockResolvedValue(undefined),
    flush: jest.fn().mockResolvedValue(undefined),
    setApp: jest.fn(),
  },
}));
jest.mock("@/settings/migrations", () => ({ runSettingsMigrations: jest.fn() }));
jest.mock("@/settings/migrations/legacyIndexRemovalMigration", () => ({
  cleanupLegacyIndexArtifacts: jest.fn(),
}));
jest.mock("@/commands/migrator", () => ({
  ...jest.requireActual<typeof import("@/commands/migrator")>("@/commands/migrator"),
  migrateCommands: jest.fn(async () => null),
}));
jest.mock("@/system-prompts/migration", () => ({
  ...jest.requireActual<typeof import("@/system-prompts/migration")>("@/system-prompts/migration"),
  migrateSystemPromptsFromSettings: jest.fn(async () => null),
}));
jest.mock("@/openArtifacts/openArtifactsLedger", () => ({ migrateOpenArtifactsFolder: jest.fn() }));
jest.mock("@/state/vaultDataAtoms", () => ({
  VaultDataManager: { getInstance: jest.fn(() => ({ cleanup: jest.fn(), initialize: jest.fn() })) },
}));
jest.mock("@/services/webViewerService/webViewerServiceSingleton", () => ({
  getWebViewerService: jest.fn(() => ({ stopActiveWebTabTracking: jest.fn() })),
  startActiveWebTabTracking: jest.fn(),
}));
jest.mock("@/utils/desktopRuntime", () => ({ isDesktopRuntime: jest.fn(() => false) }));
jest.mock("@/utils/rendererEventsShim", () => ({ installRendererEventsShim: jest.fn() }));
jest.mock("@/utils/notificationSound", () => ({ disposeNotificationSound: jest.fn() }));
jest.mock("@/utils/chatDeepLink", () => ({
  ...jest.requireActual<typeof import("@/utils/chatDeepLink")>("@/utils/chatDeepLink"),
  findChatFileByDeepLinkId: jest.fn(),
}));
const mockSkillManagerDispose = jest.fn();
const mockSkillManagerHasInstance = jest.fn(() => true);
const mockHiddenAgentChats = {};
const mockNoteQuotesStart = jest.fn();
const mockNoteQuotesAddToChatAction = jest.fn();
const mockNoteQuoteHighlightSource = { quotes: jest.fn() };
jest.mock("@/agentMode", () => ({
  SkillManager: {
    hasInstance: () => mockSkillManagerHasInstance(),
    getInstance: () => ({ dispose: mockSkillManagerDispose }),
  },
  setFrameSinkVaultBasePath: jest.fn(),
  closeRestoredTurnDiffs: jest.fn(),
  registerTurnDiffCommands: jest.fn(),
  acpFrameSink: { narrowLegacyLogs: jest.fn(async () => undefined) },
  createAgentSessionManager: jest.fn(() => ({
    manager: {},
    hiddenAgentChats: mockHiddenAgentChats,
  })),
  CopilotAgentView: jest.fn(),
  copilotHomeFeatures: {},
  closeRetiredNavigatorLeaves: jest.fn(),
  PlanPreviewView: jest.fn(),
  TurnDiffView: jest.fn(),
  startCustomAgentChat: jest.fn(),
  MAX_PROVIDED_TOOL_NAME_LENGTH: 41,
  NoteQuotes: jest.fn(() => ({
    start: mockNoteQuotesStart,
    highlightSource: () => mockNoteQuoteHighlightSource,
    addToChatAction: mockNoteQuotesAddToChatAction,
  })),
}));
jest.mock("@/agentMode/agentModelDiscovery", () => ({ wireAgentModelDiscovery: jest.fn() }));
jest.mock("@/editor/noteQuoteHighlights", () => ({ watchNoteQuoteHighlights: jest.fn() }));
jest.mock("@/commands/contextMenu", () => ({ registerContextMenu: jest.fn() }));
jest.mock("@/connectors/connectionManager");
jest.mock("@/miyo/openCopilotSearch", () => ({
  openCopilotSearch: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/connectors/custom/customConnectors");

import CopilotPlugin from "@/main";
import {
  closeRetiredNavigatorLeaves,
  CopilotAgentView,
  createAgentSessionManager,
  NoteQuotes,
} from "@/agentMode";
import { BrevilabsClient } from "@/LLMProviders/brevilabsClient";
import * as obsidianModule from "obsidian";
import CopilotView from "@/components/CopilotView";
import { getSelectedTextContexts } from "@/selection/selectionStore";
import { ChatViewEventTarget } from "@/context";
import { DEFAULT_SETTINGS, EVENT_NAMES } from "@/constants";
import {
  APPLY_VIEW_TYPE,
  CHAT_AGENT_VIEWTYPE,
  CHAT_VIEWTYPE,
  PLAN_PREVIEW_VIEW_TYPE,
  MIYO_MAP_VIEWTYPE,
  RELEVANT_NOTES_VIEWTYPE,
  SESSIONS_SIDEBAR_VIEWTYPE,
  TURN_DIFF_VIEW_TYPE,
} from "@/constants";
import { StartupLoadingView } from "@/components/StartupLoadingView";
import { settingsAtom, settingsStore } from "@/settings/model";
import type { WebSelectionTrackingOptions } from "@/services/webViewerService/webViewerServiceSelection";

const mockStartSelectionTracker = jest.fn();
const mockSelectionTrackerOptions = jest.fn();
jest.mock("@/services/webViewerService/webViewerServiceSelection", () => ({
  ...jest.requireActual<typeof import("@/services/webViewerService/webViewerServiceSelection")>(
    "@/services/webViewerService/webViewerServiceSelection"
  ),
  WebSelectionTracker: class {
    constructor(options: WebSelectionTrackingOptions) {
      mockSelectionTrackerOptions(options);
    }
    start = mockStartSelectionTracker;
  },
}));
import { logError, logFatalError, logInfo, logWarn } from "@/logger";
import { migrateCommands } from "@/commands/migrator";
import { migrateSystemPromptsFromSettings } from "@/system-prompts/migration";
import { logFileManager } from "@/logFileManager";
import { flushPersistence, resetPersistenceState } from "@/services/settingsPersistence";
import { migrateOpenArtifactsFolder } from "@/openArtifacts/openArtifactsLedger";
import { startActiveWebTabTracking } from "@/services/webViewerService/webViewerServiceSingleton";
import { isDesktopRuntime } from "@/utils/desktopRuntime";
import { disposeNotificationSound } from "@/utils/notificationSound";
import { findChatFileByDeepLinkId } from "@/utils/chatDeepLink";
import { Notice, TFile, type MarkdownView, type WorkspaceLeaf } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { watchNoteQuoteHighlights } from "@/editor/noteQuoteHighlights";
import { registerContextMenu } from "@/commands/contextMenu";
import { ConnectionManager } from "@/connectors/connectionManager";
import { CustomAgentStore } from "@/agents/CustomAgentStore";
import { START_AGENT_CHAT_COMMAND_ID } from "@/agents/startAgentChatCommand";
import { ConnectorTools } from "@/connectors/connectorTools";
import { CustomConnectors } from "@/connectors/custom/customConnectors";
import { openCopilotSearch } from "@/miyo/openCopilotSearch";

function createPluginUnderTest(calls: string[]) {
  const plugin = Object.create(CopilotPlugin.prototype) as CopilotPlugin;

  Object.assign(plugin, {
    app: { workspace: { getLeavesOfType: jest.fn(() => []) } },
    agentModelDiscoveryUnsubscriber: jest.fn(() => calls.push("modelDiscovery")),
    agentSessionManager: {
      shutdown: jest.fn(async () => {
        calls.push("sessions");
      }),
    },
    customCommandRegister: { cleanup: jest.fn(() => calls.push("customCommands")) },
    systemPromptRegister: { cleanup: jest.fn(() => calls.push("systemPrompts")) },
    projectRegister: { cleanup: jest.fn(() => calls.push("projects")) },
    settingsUnsubscriber: jest.fn(() => calls.push("settings")),
    modelManagement: { dispose: jest.fn(() => calls.push("modelManagement")) },
    cleanupWebSelectionWatcher: jest.fn(),
  });

  return plugin;
}

async function flushTeardown(): Promise<void> {
  await Promise.resolve();
  await new Promise((resolve) => window.setTimeout(resolve, 0));
}

describe("main", () => {
  describe("CopilotPlugin", () => {
    describe("copyChatLink()", () => {
      beforeEach(() => jest.clearAllMocks());

      it("copies a markdown link titled by the chat topic that targets the note's epoch", async () => {
        const plugin = createPluginUnderTest([]);
        const frontmatter = { epoch: 1735732800000, topic: "Trip planning" };
        Object.assign(plugin, {
          app: {
            vault: {
              getName: () => "My Vault",
              getAbstractFileByPath: (path: string) =>
                new (TFile as unknown as new (path: string) => TFile)(path),
            },
            metadataCache: {
              getCache: () => ({ frontmatter }),
              getFileCache: () => ({ frontmatter }),
            },
          },
        });
        const writeText = jest.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

        await plugin.copyChatLink(async () => "Copilot/conversations/renamed.md");

        expect(writeText).toHaveBeenCalledWith(
          "[Trip planning](obsidian://copilot-chat?vault=My%20Vault&id=epoch%3A1735732800000)"
        );
      });

      it.each([
        ["returns no note", async () => ""],
        [
          "throws",
          async () => {
            throw new Error("disk full");
          },
        ],
      ])(
        "reports a failure and copies nothing when saving the chat %s https://github.com/Brevilabs/obsidian-copilot-private/issues/601",
        async (_, resolveNotePath) => {
          const plugin = createPluginUnderTest([]);
          const writeText = jest.fn().mockResolvedValue(undefined);
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText },
          });

          await plugin.copyChatLink(resolveNotePath);

          expect(writeText).not.toHaveBeenCalled();
          expect(Notice).toHaveBeenCalledWith("Could not copy chat link.");
        }
      );
    });

    describe("openCopilotSettings()", () => {
      it("opens Obsidian's settings on Copilot's Basic tab, from the chat header — https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
        const plugin = createPluginUnderTest([]);
        const setting = { open: jest.fn(), openTabById: jest.fn() };
        Object.assign(plugin, { app: { setting } });
        const ownerWindow = {
          requestAnimationFrame: (callback: () => void) => callback(),
        } as unknown as Window;

        plugin.openCopilotSettings(ownerWindow);

        expect(setting.open).toHaveBeenCalledTimes(1);
        expect(setting.openTabById).toHaveBeenCalledWith("copilot");
      });
    });

    describe("findInActiveChat()", () => {
      class AgentView {
        eventTarget = new ChatViewEventTarget();
      }
      const pluginShowing = (view: unknown) => {
        const plugin = createPluginUnderTest([]);
        Object.assign(plugin, { CopilotAgentView: AgentView });
        Object.assign(plugin.app.workspace, { getActiveViewOfType: jest.fn(() => view) });
        return plugin;
      };

      it("is offered while Copilot Chat is the active view and asks that chat to open find, https://github.com/logancyang/obsidian-copilot/issues/4867", () => {
        const view = new AgentView();
        const onFind = jest.fn();
        view.eventTarget.addEventListener(EVENT_NAMES.FIND_IN_CHAT, onFind);
        const plugin = pluginShowing(view);

        expect(plugin.findInActiveChat(true)).toBe(true);
        expect(onFind).not.toHaveBeenCalled();
        expect(plugin.findInActiveChat(false)).toBe(true);
        expect(onFind).toHaveBeenCalledTimes(1);
      });

      it("is not offered while another view is active", () => {
        const plugin = pluginShowing(null);

        expect(plugin.findInActiveChat(true)).toBe(false);
      });
    });

    describe("openCopilotSearch()", () => {
      beforeEach(() => jest.clearAllMocks());

      it("keeps notes-only search on mobile without desktop chat sources — https://github.com/Brevilabs/obsidian-copilot-private/issues/1110", async () => {
        const plugin = createPluginUnderTest([]);
        const brevilabsClient = { broca: jest.fn() };
        Object.assign(plugin, {
          brevilabsClient,
        });

        await plugin.openCopilotSearch();

        expect(openCopilotSearch).toHaveBeenCalledWith(plugin.app, brevilabsClient, null, "all");
      });

      function desktopSearch(chatOpen: boolean | null) {
        const plugin = createPluginUnderTest([]);
        const brevilabsClient = { broca: jest.fn() };
        const home = {
          chats: jest.fn(),
          actions: jest.fn(),
          teammates: jest.fn(),
          projects: jest.fn(),
        };
        Object.assign(plugin, {
          app: {
            workspace: {
              getLeavesOfType: jest.fn((type: string) =>
                type === CHAT_AGENT_VIEWTYPE && chatOpen !== null ? [{}] : []
              ),
            },
          },
          brevilabsClient,
          loadCopilotSearchHome: jest.fn().mockResolvedValue(home),
          agentSessionManager: {
            getActiveSession: () => ({ hasUserVisibleMessages: () => chatOpen === true }),
          },
        });
        return { plugin, brevilabsClient, home };
      }

      it.each([
        { where: "the home", chatOpen: false, type: "all" },
        { where: "Copilot Chat closed", chatOpen: null, type: "all" },
        { where: "a chat open", chatOpen: true, type: "chats" },
      ])(
        "opens Copilot search with the home's chats, actions, teammates and projects, with $type picked when opened with $where showing — https://github.com/Brevilabs/obsidian-copilot-private/issues/1142",
        async ({ chatOpen, type }) => {
          const { plugin, brevilabsClient, home } = desktopSearch(chatOpen);

          await plugin.openCopilotSearch();

          expect(openCopilotSearch).toHaveBeenCalledWith(plugin.app, brevilabsClient, home, type);
        }
      );

      it("opens Copilot search with the type its caller asks for, even while a chat is open — https://github.com/Brevilabs/obsidian-copilot-private/issues/1142", async () => {
        const { plugin, brevilabsClient, home } = desktopSearch(true);

        await plugin.openCopilotSearch("all");

        expect(openCopilotSearch).toHaveBeenCalledWith(plugin.app, brevilabsClient, home, "all");
      });
    });

    describe("openMiyoMap()", () => {
      it("opens the Map as a main tab, whatever area Copilot's own views open in — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", async () => {
        const leaf = { setViewState: jest.fn(async () => undefined) };
        const getLeaf = jest.fn(() => leaf);
        const revealLeaf = jest.fn();
        const plugin = createPluginUnderTest([]);
        Object.assign(plugin, {
          app: { workspace: { getLeavesOfType: jest.fn(() => []), getLeaf, revealLeaf } },
        });

        await plugin.openMiyoMap();

        expect(getLeaf).toHaveBeenCalledWith("tab");
        expect(leaf.setViewState).toHaveBeenCalledWith({ type: MIYO_MAP_VIEWTYPE, active: true });
        expect(revealLeaf).toHaveBeenCalledWith(leaf);
      });

      it("reveals the Map where the user left it instead of opening a second one — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", async () => {
        const leaf = {};
        const getLeaf = jest.fn();
        const revealLeaf = jest.fn();
        const plugin = createPluginUnderTest([]);
        Object.assign(plugin, {
          app: { workspace: { getLeavesOfType: jest.fn(() => [leaf]), getLeaf, revealLeaf } },
        });

        await plugin.openMiyoMap();

        expect(getLeaf).not.toHaveBeenCalled();
        expect(revealLeaf).toHaveBeenCalledWith(leaf);
      });
    });

    describe("openChatDeepLink()", () => {
      beforeEach(() => jest.clearAllMocks());

      it("loads the note resolved from an epoch id through the existing loader", async () => {
        const plugin = createPluginUnderTest([]);
        jest.mocked(findChatFileByDeepLinkId).mockResolvedValue({
          path: "Copilot/conversations/renamed.md",
        } as unknown as TFile);
        const load = jest.spyOn(plugin, "loadChatById").mockResolvedValue(undefined);

        await plugin.openChatDeepLink({ action: "copilot-chat", id: "epoch:1735732800000" });

        expect(findChatFileByDeepLinkId).toHaveBeenCalledWith(plugin.app, "epoch:1735732800000");
        expect(load).toHaveBeenCalledWith("Copilot/conversations/renamed.md");
      });

      it("resumes a native agent session id without looking for a note", async () => {
        const plugin = createPluginUnderTest([]);
        const load = jest.spyOn(plugin, "loadChatById").mockResolvedValue(undefined);

        await plugin.openChatDeepLink({ id: "copilot-agent-session://codex/abc" });

        expect(findChatFileByDeepLinkId).not.toHaveBeenCalled();
        expect(load).toHaveBeenCalledWith("copilot-agent-session://codex/abc");
      });

      it("does not load anything when the id resolves to no note", async () => {
        const plugin = createPluginUnderTest([]);
        jest.mocked(findChatFileByDeepLinkId).mockResolvedValue(null);
        const load = jest.spyOn(plugin, "loadChatById").mockResolvedValue(undefined);

        await plugin.openChatDeepLink({ id: "Copilot/conversations/private.md" });

        expect(load).not.toHaveBeenCalled();
      });
    });

    describe("initWebSelectionWatcher()", () => {
      it("enables desktop web selection tracking even when the retired preference was saved as false", () => {
        settingsStore.set(settingsAtom, {
          ...DEFAULT_SETTINGS,
          ...{ autoAddSelectionToContext: false, autoIncludeTextSelection: false },
        });
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        const plugin = Object.create(CopilotPlugin.prototype) as CopilotPlugin;
        Object.assign(plugin, { app: {} });

        plugin.initWebSelectionWatcher();

        const options = mockSelectionTrackerOptions.mock.calls.at(
          -1
        )![0] as WebSelectionTrackingOptions;
        expect(options.isEnabled()).toBe(true);
        expect(mockStartSelectionTracker).toHaveBeenCalled();
        (isDesktopRuntime as jest.Mock).mockReturnValue(false);
      });

      it("attaches a web tab's selection and clears it once the tab deselects it", () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        const plugin = Object.create(CopilotPlugin.prototype) as CopilotPlugin;
        Object.assign(plugin, { app: {} });
        plugin.initWebSelectionWatcher();
        const options = mockSelectionTrackerOptions.mock.calls.at(
          -1
        )![0] as WebSelectionTrackingOptions;
        const quote = {
          id: "web-1",
          content: "Quote",
          sourceType: "web" as const,
          title: "Page",
          url: "https://example.com/",
        };

        options.onSelectionChange(quote);
        expect(getSelectedTextContexts()).toEqual([quote]);

        options.onSelectionClear({ url: quote.url, reason: "selection-cleared" });
        expect(getSelectedTextContexts()).toEqual([]);
        (isDesktopRuntime as jest.Mock).mockReturnValue(false);
      });
    });

    describe("activateRelevantNotesView()", () => {
      it("reveals the open Relevant Notes pane and activates it with focus, so the keyboard lands in it and not on the page (https://github.com/Brevilabs/obsidian-copilot-private/issues/1139)", async () => {
        const leaf = {} as WorkspaceLeaf;
        const plugin = createPluginUnderTest([]);
        const revealLeaf = jest.fn();
        const setActiveLeaf = jest.fn();
        Object.assign(plugin, {
          app: { workspace: { getLeavesOfType: jest.fn(() => [leaf]), revealLeaf, setActiveLeaf } },
        });

        await expect(plugin.activateRelevantNotesView()).resolves.toBe(leaf);

        expect(revealLeaf).toHaveBeenCalledWith(leaf);
        expect(setActiveLeaf).toHaveBeenCalledWith(leaf, { focus: true });
      });
    });

    describe("newChat()", () => {
      function createNewChatPlugin(leaf: WorkspaceLeaf) {
        const plugin = createPluginUnderTest([]);
        const revealLeaf = jest.fn();
        const chatUIState = { clearMessages: jest.fn() };
        Object.assign(plugin, {
          chatUIState,
          app: { workspace: { getLeavesOfType: jest.fn(() => [leaf]), revealLeaf } },
        });
        return { plugin, revealLeaf, chatUIState };
      }

      beforeEach(() => {
        jest.clearAllMocks();
        settingsStore.set(settingsAtom, {
          ...DEFAULT_SETTINGS,
          autosaveChat: true,
        });
      });

      it("saves the open Quick Chat, stops its stream, clears it, and shows the empty chat", async () => {
        const view = Object.assign(Object.create(CopilotView.prototype) as CopilotView, {
          saveChat: jest.fn().mockResolvedValue(undefined),
          updateView: jest.fn(),
          eventTarget: { dispatchEvent: jest.fn() },
        });
        const leaf = { view } as unknown as WorkspaceLeaf;
        const { plugin, revealLeaf, chatUIState } = createNewChatPlugin(leaf);

        await plugin.newChat();

        expect(view.saveChat).toHaveBeenCalled();
        expect(view.eventTarget.dispatchEvent).toHaveBeenCalledWith(
          expect.objectContaining({ type: EVENT_NAMES.ABORT_STREAM })
        );
        expect(chatUIState.clearMessages).toHaveBeenCalled();
        expect(view.updateView).toHaveBeenCalled();
        expect(revealLeaf).toHaveBeenCalledWith(leaf);
      });

      it("shows a Quick Chat tab restored in the background, whose view is still deferred, instead of failing https://github.com/logancyang/obsidian-copilot/issues/3543", async () => {
        const leaf = { view: { getViewType: () => CHAT_VIEWTYPE } } as unknown as WorkspaceLeaf;
        const { plugin, revealLeaf, chatUIState } = createNewChatPlugin(leaf);

        await expect(plugin.newChat()).resolves.toBeUndefined();

        expect(chatUIState.clearMessages).toHaveBeenCalled();
        expect(revealLeaf).toHaveBeenCalledWith(leaf);
      });
    });

    describe("addNoteToAgentChat()", () => {
      class AgentView {
        eventTarget = { queueVisible: jest.fn() };
      }

      beforeEach(() => {
        jest.clearAllMocks();
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 reveals an existing Agent Chat and attaches the note to its active draft", async () => {
        const plugin = createPluginUnderTest([]);
        const leaf = { view: new AgentView() } as unknown as WorkspaceLeaf;
        const revealLeaf = jest.fn();
        const getRightLeaf = jest.fn();
        const addContextNoteToActiveChat = jest.fn().mockResolvedValue(undefined);
        Object.assign(plugin, {
          CopilotAgentView: AgentView,
          agentSessionManager: { addContextNoteToActiveChat },
          app: { workspace: { getLeavesOfType: jest.fn(() => [leaf]), revealLeaf, getRightLeaf } },
        });
        const note = Object.assign(new TFile(), { path: "Research.md" });

        await plugin.addNoteToAgentChat(note, true);

        expect(revealLeaf).toHaveBeenCalledWith(leaf);
        expect(getRightLeaf).not.toHaveBeenCalled();
        expect(addContextNoteToActiveChat).toHaveBeenCalledWith(note);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 opens Agent Chat in the right sidebar before attaching the note when none is open", async () => {
        const plugin = createPluginUnderTest([]);
        const leaf = {
          view: new AgentView(),
          setViewState: jest.fn().mockResolvedValue(undefined),
        } as unknown as WorkspaceLeaf;
        const getRightLeaf = jest.fn(() => leaf);
        const getLeaf = jest.fn();
        const revealLeaf = jest.fn();
        const addContextNoteToActiveChat = jest.fn().mockResolvedValue(undefined);
        Object.assign(plugin, {
          CopilotAgentView: AgentView,
          agentSessionManager: { addContextNoteToActiveChat },
          app: {
            workspace: { getLeavesOfType: jest.fn(() => []), getRightLeaf, getLeaf, revealLeaf },
          },
        });
        const note = Object.assign(new TFile(), { path: "Journal.md" });

        await plugin.addNoteToAgentChat(note, true);

        expect(getRightLeaf).toHaveBeenCalledWith(false);
        expect(getLeaf).not.toHaveBeenCalled();
        expect(leaf.setViewState).toHaveBeenCalledWith({ type: CHAT_AGENT_VIEWTYPE, active: true });
        expect(revealLeaf).toHaveBeenCalledWith(leaf);
        expect(addContextNoteToActiveChat).toHaveBeenCalledWith(note);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 reports a failed attachment without throwing", async () => {
        const plugin = createPluginUnderTest([]);
        const failure = new Error("backend missing");
        Object.assign(plugin, {
          CopilotAgentView: AgentView,
          agentSessionManager: {
            addContextNoteToActiveChat: jest.fn().mockRejectedValue(failure),
          },
          app: {
            workspace: {
              getLeavesOfType: jest.fn(() => [{ view: new AgentView() }]),
              revealLeaf: jest.fn(),
            },
          },
        });

        await expect(
          plugin.addNoteToAgentChat(Object.assign(new TFile(), { path: "Research.md" }))
        ).resolves.toBeUndefined();

        expect(logError).toHaveBeenCalledWith("Failed to add a note to Agent Chat.", failure);
        expect(Notice).toHaveBeenCalledWith(
          "Could not add the note to the chat. Check the Copilot log."
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 reports a failure to open the Agent Chat pane without throwing", async () => {
        const plugin = createPluginUnderTest([]);
        const failure = new Error("view state rejected");
        const addContextNoteToActiveChat = jest.fn();
        Object.assign(plugin, {
          CopilotAgentView: AgentView,
          agentSessionManager: { addContextNoteToActiveChat },
          app: {
            workspace: {
              getLeavesOfType: jest.fn(() => []),
              getRightLeaf: jest.fn(() => ({ setViewState: jest.fn().mockRejectedValue(failure) })),
            },
          },
        });

        await expect(
          plugin.addNoteToAgentChat(Object.assign(new TFile(), { path: "Research.md" }), true)
        ).resolves.toBeUndefined();

        expect(addContextNoteToActiveChat).not.toHaveBeenCalled();
        expect(logError).toHaveBeenCalledWith("Failed to add a note to Agent Chat.", failure);
        expect(Notice).toHaveBeenCalledWith(
          "Could not add the note to the chat. Check the Copilot log."
        );
      });
    });

    describe("initActiveLeafChangeHandler()", () => {
      function activate(viewType: string) {
        const plugin = createPluginUnderTest([]);
        let onLeafChange: (leaf: unknown) => void = () => {};
        Object.assign(plugin, {
          registerEvent: jest.fn(),
          app: {
            workspace: {
              on: (_name: string, handler: (leaf: unknown) => void) => (onLeafChange = handler),
            },
          },
        });
        const emitChatIsVisible = jest.spyOn(plugin, "emitChatIsVisible").mockImplementation();
        plugin.initActiveLeafChangeHandler();
        onLeafChange({ getViewState: () => ({ type: viewType }) });
        return emitChatIsVisible;
      }

      it("focuses the chat input when a chat becomes the active tab, and nothing for other tabs", () => {
        expect(activate(CHAT_AGENT_VIEWTYPE)).toHaveBeenCalledWith(CHAT_AGENT_VIEWTYPE);
        expect(activate(CHAT_VIEWTYPE)).toHaveBeenCalledWith(CHAT_VIEWTYPE);
        expect(activate("markdown")).not.toHaveBeenCalled();
      });
    });

    describe("addNoteToActiveChat()", () => {
      beforeEach(() => {
        jest.clearAllMocks();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 attaches the note to Agent Chat as context when Agent Chat is the target", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        const plugin = createPluginUnderTest([]);
        const addNoteToAgentChat = jest
          .spyOn(plugin, "addNoteToAgentChat")
          .mockResolvedValue(undefined);
        const note = Object.assign(new TFile(), { path: "Research.md" });

        await plugin.addNoteToActiveChat(note);

        expect(addNoteToAgentChat).toHaveBeenCalledWith(note);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/579 keeps inserting a wikilink into the legacy chat when it is the target", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(false);
        const plugin = createPluginUnderTest([]);
        const view = Object.assign(Object.create(CopilotView.prototype) as CopilotView, {
          eventTarget: { queueInsertText: jest.fn() },
        });
        const leaf = { view } as unknown as WorkspaceLeaf;
        const revealLeaf = jest.fn();
        Object.assign(plugin, {
          app: { workspace: { getLeavesOfType: jest.fn(() => [leaf]), revealLeaf } },
        });
        const note = Object.assign(new TFile(), {
          path: "Notes/Research.md",
          basename: "Research",
        });

        await plugin.addNoteToActiveChat(note);

        expect(revealLeaf).toHaveBeenCalledWith(leaf);
        expect(view.eventTarget.queueInsertText).toHaveBeenCalledWith("[[Research]]");
      });
    });

    describe("onload()", () => {
      const pendingTeardown = Symbol.for("obsidian-copilot:pending-teardown");

      beforeEach(() => {
        jest.clearAllMocks();
        delete (window as unknown as Record<symbol, unknown>)[pendingTeardown];
        (flushPersistence as jest.Mock).mockResolvedValue(undefined);
        (logFileManager.flush as jest.Mock).mockResolvedValue(undefined);
        (isDesktopRuntime as jest.Mock).mockReturnValue(false);
        (migrateOpenArtifactsFolder as jest.Mock).mockResolvedValue(undefined);
      });

      function createLoadingPlugin(loadSettings: () => Promise<void> = async () => undefined) {
        const plugin = createPluginUnderTest([]);
        const registrations = {
          register: jest.fn(),
          registerEvent: jest.fn(),
          registerDomEvent: jest.fn(),
          registerInterval: jest.fn(),
          registerView: jest.fn<void, [string, (leaf: WorkspaceLeaf) => unknown]>(),
          registerEditorExtension: jest.fn(),
          registerObsidianProtocolHandler: jest.fn(),
          addSettingTab: jest.fn(),
          addRibbonIcon: jest.fn(),
          addCommand: jest.fn(),
        };
        Object.assign(plugin, registrations, {
          app: {
            vault: {
              adapter: {},
              configDir: "config",
              on: jest.fn(),
              offref: jest.fn(),
              getRoot: jest.fn(),
              getAbstractFileByPath: jest.fn(() => null),
            },
            workspace: {
              getLeavesOfType: jest.fn(() => []),
              on: jest.fn(),
              onLayoutReady: jest.fn(),
              getActiveViewOfType: jest.fn(() => null),
            },
            metadataCache: { on: jest.fn() },
            loadLocalStorage: jest.fn(),
          },
          manifest: { version: "4.0.13" },
          pluginLifecycleActive: true,
          startedViewCreators: new Map(),
          unload: jest.fn(),
          loadSettings: jest.fn(loadSettings),
          openChatDeepLink: jest.fn(async () => undefined),
        });
        const finishStartup = () =>
          (plugin as unknown as { initialization: Promise<void> }).initialization;
        const openCopilotChatLink = (params: Record<string, string>) =>
          (
            registrations.registerObsidianProtocolHandler.mock.calls[0][1] as (
              params: Record<string, string>
            ) => void
          )(params);
        const openRegisteredView = (viewType: string) => {
          const call = registrations.registerView.mock.calls.find(([type]) => type === viewType);
          return call?.[1]({} as WorkspaceLeaf);
        };
        return { plugin, registrations, finishStartup, openCopilotChatLink, openRegisteredView };
      }

      function editorMenuHandler(plugin: CopilotPlugin) {
        type Handler = (menu: unknown, editor: unknown) => void;
        const on = plugin.app.workspace.on as unknown as jest.Mock<unknown, [string, Handler]>;
        return on.mock.calls.find(([event]) => event === "editor-menu")![1];
      }

      function deferred() {
        let resolve: () => void = () => undefined;
        const promise = new Promise<void>((done) => (resolve = done));
        return { promise, resolve };
      }

      it.each([
        ["Unknown", "4.0.16"],
        ["4.0.15", "4.0.17-beta.2+build.42"],
      ])(
        "sends the manifest version %s → %s before async startup completes",
        async (previous, version) => {
          const client = BrevilabsClient.getInstance();
          client.setPluginVersion(previous);
          const settings = deferred();
          const { plugin, finishStartup } = createLoadingPlugin(() => settings.promise);
          plugin.manifest.version = version;
          const request = jest.fn().mockResolvedValue({
            status: 503,
            headers: {},
            text: "",
            json: null,
            arrayBuffer: new ArrayBuffer(0),
          });

          const { __setRequestUrlImpl: setRequestUrlImpl } = obsidianModule as unknown as {
            __setRequestUrlImpl: (impl: unknown) => void;
          };
          setRequestUrlImpl(request);

          try {
            plugin.onload();
            await client.getModels();

            expect(request).toHaveBeenCalledWith(
              expect.objectContaining({
                method: "GET",
                headers: { "X-Client-Version": version },
              })
            );
          } finally {
            settings.resolve();
            await finishStartup();
            setRequestUrlImpl(jest.fn().mockResolvedValue({ status: 200 }));
          }
        }
      );

      it("returns before settings load so Obsidian can open the vault without waiting for Copilot https://github.com/logancyang/obsidian-copilot/issues/3518", () => {
        const settings = deferred();
        const { plugin, registrations } = createLoadingPlugin(() => settings.promise);

        expect(plugin.onload()).toBeUndefined();

        expect(registrations.registerObsidianProtocolHandler).toHaveBeenCalledWith(
          "copilot-chat",
          expect.any(Function)
        );
        expect(registrations.addCommand).not.toHaveBeenCalled();
        expect(plugin.isStarted()).toBe(false);
      });

      it("registers the settings tab and every Copilot view up front, opening restored tabs as a startup loading view https://github.com/logancyang/obsidian-copilot/issues/3518", () => {
        const settings = deferred();
        const { plugin, registrations, openRegisteredView } = createLoadingPlugin(
          () => settings.promise
        );

        plugin.onload();

        expect(registrations.addSettingTab).toHaveBeenCalledTimes(1);
        expect(registrations.registerView.mock.calls.map(([type]) => type)).toEqual([
          CHAT_VIEWTYPE,
          APPLY_VIEW_TYPE,
          RELEVANT_NOTES_VIEWTYPE,
          MIYO_MAP_VIEWTYPE,
        ]);
        expect(openRegisteredView(CHAT_VIEWTYPE)).toBeInstanceOf(StartupLoadingView);
      });

      it("also registers the Agent Chat, sessions sidebar, plan preview, and turn diff views up front on desktop https://github.com/logancyang/obsidian-copilot/issues/3518", () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        const settings = deferred();
        const { plugin, registrations } = createLoadingPlugin(() => settings.promise);

        plugin.onload();

        expect(registrations.registerView.mock.calls.map(([type]) => type)).toEqual([
          CHAT_VIEWTYPE,
          APPLY_VIEW_TYPE,
          RELEVANT_NOTES_VIEWTYPE,
          MIYO_MAP_VIEWTYPE,
          CHAT_AGENT_VIEWTYPE,
          SESSIONS_SIDEBAR_VIEWTYPE,
          PLAN_PREVIEW_VIEW_TYPE,
          TURN_DIFF_VIEW_TYPE,
        ]);
      });

      it("opens the real chat view and registers commands and the ribbon icons once startup finishes", async () => {
        const { plugin, registrations, finishStartup, openRegisteredView } = createLoadingPlugin();

        plugin.onload();

        await finishStartup();
        expect(plugin.isStarted()).toBe(true);
        expect(openRegisteredView(CHAT_VIEWTYPE)).toBeInstanceOf(CopilotView);
        expect(registrations.addCommand).toHaveBeenCalled();
        expect(registrations.addRibbonIcon.mock.calls.map(([, title]) => title as string)).toEqual([
          "Open Copilot Quick Chat",
          "Open Miyo Map",
        ]);
        expect(registrations.registerObsidianProtocolHandler).toHaveBeenCalledTimes(1);
      });

      it("closes the Copilot Navigator pane a workspace saved by an older version restores, once startup finishes on desktop, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1133", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        (startActiveWebTabTracking as jest.Mock).mockReturnValue({
          activeLeafRef: {},
          layoutRef: {},
        });
        const { plugin, finishStartup } = createLoadingPlugin();

        plugin.onload();
        await finishStartup();

        expect(closeRetiredNavigatorLeaves).toHaveBeenCalledWith(plugin.app.workspace);
      });

      it("keeps the active web tab when focus moves into Quick Chat or Agent Chat on desktop https://github.com/Brevilabs/obsidian-copilot-private/issues/667", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        (startActiveWebTabTracking as jest.Mock).mockReturnValue({
          activeLeafRef: {},
          layoutRef: {},
        });
        const { plugin, finishStartup } = createLoadingPlugin();

        plugin.onload();

        await finishStartup();
        expect(startActiveWebTabTracking).toHaveBeenCalledWith(plugin.app, {
          preserveOnViewTypes: [CHAT_VIEWTYPE, CHAT_AGENT_VIEWTYPE],
        });
      });

      it("starts the connection manager and its connector tools on desktop, checks connector logins once, and disposes the manager with the plugin", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        (startActiveWebTabTracking as jest.Mock).mockReturnValue({
          activeLeafRef: {},
          layoutRef: {},
        });
        const { plugin, registrations, finishStartup } = createLoadingPlugin();

        plugin.onload();
        await finishStartup();

        const manager = jest.mocked(ConnectionManager).mock.instances[0];
        expect(plugin.connectionManager).toBe(manager);
        expect(plugin.connectorTools).toBeInstanceOf(ConnectorTools);
        expect(manager.checkStatus).toHaveBeenCalledTimes(1);
        expect(manager.dispose).not.toHaveBeenCalled();
        for (const [cleanup] of registrations.register.mock.calls) (cleanup as () => void)();
        expect(manager.dispose).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/862 gives the plugin custom connectors on desktop and stops their servers when the plugin unloads", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        (startActiveWebTabTracking as jest.Mock).mockReturnValue({
          activeLeafRef: {},
          layoutRef: {},
        });
        const { plugin, registrations, finishStartup } = createLoadingPlugin();

        plugin.onload();
        await finishStartup();

        const custom = jest.mocked(CustomConnectors).mock.instances[0];
        expect(plugin.customConnectors).toBe(custom);
        expect(jest.mocked(ConnectionManager).mock.calls[0][0].custom).toBe(custom);
        expect(custom.dispose).not.toHaveBeenCalled();
        for (const [cleanup] of registrations.register.mock.calls) (cleanup as () => void)();
        expect(custom.dispose).toHaveBeenCalledTimes(1);
      });

      it("gives Agent Chat a running custom agent store on desktop, so a vault's agents show locked, and adds no agent command, while custom agents are locked (https://github.com/Brevilabs/obsidian-copilot-private/issues/950)", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        (startActiveWebTabTracking as jest.Mock).mockReturnValue({
          activeLeafRef: {},
          layoutRef: {},
        });
        const { plugin, registrations, finishStartup } = createLoadingPlugin();

        plugin.onload();
        await finishStartup();

        const store = jest.mocked(createAgentSessionManager).mock.lastCall?.[2];
        expect(store).toBeInstanceOf(CustomAgentStore);
        await expect(store?.loadForSession("coco")).resolves.toBeNull();
        expect(
          registrations.addCommand.mock.calls.map(([command]) => (command as { id: string }).id)
        ).not.toContain(START_AGENT_CHAT_COMMAND_ID);
      });

      it("hands the Agent Chat view the custom agent store and the asked agents' chats, since the plugin holds neither (https://github.com/Brevilabs/obsidian-copilot-private/issues/984)", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        (startActiveWebTabTracking as jest.Mock).mockReturnValue({
          activeLeafRef: {},
          layoutRef: {},
        });
        const { plugin, finishStartup, openRegisteredView } = createLoadingPlugin();

        plugin.onload();
        await finishStartup();
        openRegisteredView(CHAT_AGENT_VIEWTYPE);

        const store = jest.mocked(createAgentSessionManager).mock.lastCall?.[2];
        const agentViewArgs = jest.mocked(CopilotAgentView).mock.lastCall;
        expect(store).toBeInstanceOf(CustomAgentStore);
        expect(agentViewArgs?.[2]).toBe(store);
        expect(agentViewArgs?.[3]).toBe(mockHiddenAgentChats);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1100 starts note quotes on desktop, handing them a chat opener that reveals an open Agent Chat without focusing its composer or opens one without making it the active tab, and Quick Ask on a selection's editor", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        (startActiveWebTabTracking as jest.Mock).mockReturnValue({
          activeLeafRef: {},
          layoutRef: {},
        });
        const { plugin, finishStartup } = createLoadingPlugin();

        plugin.onload();
        await finishStartup();

        const [component, manager, host] = jest.mocked(NoteQuotes).mock.lastCall!;
        expect(component).toBe(plugin);
        expect(manager).toBe(plugin.agentSessionManager);
        expect(mockNoteQuotesStart).toHaveBeenCalledTimes(1);

        const view = { eventTarget: { queueVisible: jest.fn() } };
        const openLeaf = { view } as unknown as WorkspaceLeaf;
        const newLeaf = {
          setViewState: jest.fn().mockResolvedValue(undefined),
        } as unknown as WorkspaceLeaf;
        const getLeavesOfType = jest.fn(() => [openLeaf]);
        const revealLeaf = jest.fn();
        Object.assign(plugin.app.workspace, {
          getLeavesOfType,
          revealLeaf,
          getLeaf: () => newLeaf,
          getRightLeaf: () => newLeaf,
        });
        await expect(host.openChatView(false)).resolves.toBe(openLeaf);
        expect(revealLeaf).toHaveBeenCalledWith(openLeaf);
        expect(view.eventTarget.queueVisible).not.toHaveBeenCalled();

        getLeavesOfType.mockReturnValue([]);
        await expect(host.openChatView(false)).resolves.toBe(newLeaf);
        expect(newLeaf.setViewState).toHaveBeenCalledWith({
          type: CHAT_AGENT_VIEWTYPE,
          active: false,
        });

        const show = jest.spyOn(plugin.quickAskController, "show").mockImplementation();
        const noteView = {} as MarkdownView;
        const editor = {} as EditorView;
        host.quickAsk(noteView, editor);
        expect(show).toHaveBeenCalledWith(noteView, editor);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1101 highlights the note quotes' passages in notes on desktop, and lets a chat open a note quote's comment form over its passage in the note from the quote's badge", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        (startActiveWebTabTracking as jest.Mock).mockReturnValue({
          activeLeafRef: {},
          layoutRef: {},
        });
        const openAtPassage = jest.fn(() => true);
        jest.mocked(watchNoteQuoteHighlights).mockReturnValueOnce(openAtPassage);
        const { plugin, finishStartup } = createLoadingPlugin();

        plugin.onload();
        await finishStartup();

        expect(watchNoteQuoteHighlights).toHaveBeenCalledWith(plugin, mockNoteQuoteHighlightSource);
        expect(plugin.openNoteQuoteAtPassage?.("q1")).toBe(true);
        expect(openAtPassage).toHaveBeenCalledWith("q1");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1105 gives the editor's Copilot menu the note quotes' Add to chat for the editor's selection on desktop", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        (startActiveWebTabTracking as jest.Mock).mockReturnValue({
          activeLeafRef: {},
          layoutRef: {},
        });
        const addToChat = jest.fn();
        mockNoteQuotesAddToChatAction.mockReturnValue(addToChat);
        const { plugin, finishStartup } = createLoadingPlugin();

        plugin.onload();
        await finishStartup();
        const openMenu = editorMenuHandler(plugin);
        const menu = { id: "menu" };
        const editor = { id: "editor" };
        openMenu(menu, editor);

        expect(mockNoteQuotesAddToChatAction).toHaveBeenCalledWith(editor);
        expect(registerContextMenu).toHaveBeenCalledWith(menu, plugin.app, addToChat);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1105 leaves Add to chat out of the editor's Copilot menu and the command palette where agent chats cannot open, as on mobile", async () => {
        const { plugin, registrations, finishStartup } = createLoadingPlugin();

        plugin.onload();
        await finishStartup();
        const openMenu = editorMenuHandler(plugin);
        const menu = { id: "menu" };
        openMenu(menu, { id: "editor" });

        expect(registerContextMenu).toHaveBeenCalledWith(menu, plugin.app, undefined);
        expect(NoteQuotes).not.toHaveBeenCalled();
        expect(
          registrations.addCommand.mock.calls.map(([command]) => (command as { id: string }).id)
        ).not.toContain("add-selection-to-chat-context");
      });

      it("starts no connection manager on mobile, where connector logins cannot run", async () => {
        const { plugin, finishStartup } = createLoadingPlugin();

        plugin.onload();
        await finishStartup();

        expect(ConnectionManager).not.toHaveBeenCalled();
        expect(plugin.connectionManager).toBeUndefined();
        expect(plugin.connectorTools).toBeUndefined();
        expect(plugin.customConnectors).toBeUndefined();
      });

      it.each([
        ["settings load", "settings"],
        ["the .openartifacts folder move, its last startup step", "folder"],
      ] as const)(
        "registers no commands and keeps restored tabs loading after Obsidian unloads it during %s https://github.com/logancyang/obsidian-copilot/issues/3518",
        async (_step, pausedStep) => {
          const step = deferred();
          const { plugin, registrations, finishStartup, openRegisteredView } = createLoadingPlugin(
            pausedStep === "settings" ? () => step.promise : undefined
          );
          if (pausedStep === "folder") {
            (migrateOpenArtifactsFolder as jest.Mock).mockReturnValue(step.promise);
          }

          plugin.onload();
          plugin.onunload();
          step.resolve();

          await finishStartup();
          expect(registrations.register).not.toHaveBeenCalled();
          expect(registrations.addCommand).not.toHaveBeenCalled();
          expect(registrations.addRibbonIcon).not.toHaveBeenCalled();
          expect(plugin.isStarted()).toBe(false);
          expect(openRegisteredView(CHAT_VIEWTYPE)).toBeInstanceOf(StartupLoadingView);
        }
      );

      it("loads settings only after the previous copy finishes shutting down https://github.com/logancyang/obsidian-copilot/issues/3518", async () => {
        const calls: string[] = [];
        const previous = createPluginUnderTest(calls);
        (logFileManager.flush as jest.Mock).mockImplementation(async () => {
          calls.push("previousLogFlushed");
        });
        const next = createLoadingPlugin(async () => {
          calls.push("settingsLoaded");
        });

        previous.onunload();
        next.plugin.onload();

        await next.finishStartup();
        expect(calls.slice(-2)).toEqual(["previousLogFlushed", "settingsLoaded"]);
      });

      it("waits for every earlier copy's shutdown, not only the most recently unloaded one https://github.com/logancyang/obsidian-copilot/issues/3518", async () => {
        jest.useFakeTimers();
        try {
          const slow = createPluginUnderTest([]);
          Object.assign(slow.agentSessionManager as object, {
            shutdown: jest.fn(() => new Promise<void>(() => undefined)),
          });
          const abandoned = createLoadingPlugin();
          const next = createLoadingPlugin();

          slow.onunload();
          abandoned.plugin.onload();
          abandoned.plugin.onunload();
          next.plugin.onload();
          await jest.advanceTimersByTimeAsync(9_999);

          expect(next.plugin.loadSettings).not.toHaveBeenCalled();
        } finally {
          jest.useRealTimers();
        }
      });

      it("skips settings load when Obsidian unloads it while it waits for the previous copy's shutdown https://github.com/logancyang/obsidian-copilot/issues/3518", async () => {
        const previousTeardown = deferred();
        (window as unknown as Record<symbol, unknown>)[pendingTeardown] = previousTeardown.promise;
        const { plugin, finishStartup } = createLoadingPlugin();

        plugin.onload();
        plugin.onunload();
        previousTeardown.resolve();

        await finishStartup();
        expect(resetPersistenceState).not.toHaveBeenCalled();
        expect(plugin.loadSettings).not.toHaveBeenCalled();
      });

      it("keeps the next copy from loading settings until a copy unloaded mid-load settles https://github.com/logancyang/obsidian-copilot/issues/3518", async () => {
        jest.useFakeTimers();
        try {
          const previousSettingsStarted = deferred();
          const previousSettings = deferred();
          const previous = createLoadingPlugin(() => {
            previousSettingsStarted.resolve();
            return previousSettings.promise;
          });
          const next = createLoadingPlugin();

          previous.plugin.onload();
          await previousSettingsStarted.promise;
          previous.plugin.onunload();
          next.plugin.onload();
          await jest.advanceTimersByTimeAsync(9_999);
          expect(next.plugin.loadSettings).not.toHaveBeenCalled();
          previousSettings.resolve();

          await next.finishStartup();
          expect(next.plugin.loadSettings).toHaveBeenCalledTimes(1);
        } finally {
          jest.useRealTimers();
        }
      });

      it("starts anyway after 10 seconds when the previous copy's shutdown hangs https://github.com/logancyang/obsidian-copilot/issues/3518", async () => {
        jest.useFakeTimers();
        try {
          (window as unknown as Record<symbol, unknown>)[pendingTeardown] = new Promise(
            () => undefined
          );
          const { plugin, finishStartup } = createLoadingPlugin();

          plugin.onload();
          await jest.advanceTimersByTimeAsync(9_999);
          expect(plugin.loadSettings).not.toHaveBeenCalled();
          await jest.advanceTimersByTimeAsync(1);

          await finishStartup();
          expect(plugin.loadSettings).toHaveBeenCalledTimes(1);
          expect(logWarn).toHaveBeenCalledWith(
            "Copilot started before its previous copy finished shutting down.",
            expect.anything()
          );
        } finally {
          jest.useRealTimers();
        }
      });

      it("delays only the first start after a shutdown that never finishes https://github.com/logancyang/obsidian-copilot/issues/3518", async () => {
        jest.useFakeTimers();
        try {
          (window as unknown as Record<symbol, unknown>)[pendingTeardown] = new Promise(
            () => undefined
          );
          const first = createLoadingPlugin();
          first.plugin.onload();
          await jest.advanceTimersByTimeAsync(10_000);
          await first.finishStartup();
          const second = createLoadingPlugin();

          first.plugin.onunload();
          second.plugin.onload();
          await jest.advanceTimersByTimeAsync(1);

          expect(second.plugin.loadSettings).toHaveBeenCalledTimes(1);
        } finally {
          jest.useRealTimers();
        }
      });

      it("opens a copilot-chat link that arrives during startup once the chat managers exist https://github.com/logancyang/obsidian-copilot/issues/3271", async () => {
        const settings = deferred();
        const { plugin, finishStartup, openCopilotChatLink } = createLoadingPlugin(
          () => settings.promise
        );

        plugin.onload();
        openCopilotChatLink({ action: "copilot-chat", id: "epoch:1" });
        expect(plugin.openChatDeepLink).not.toHaveBeenCalled();
        settings.resolve();
        await finishStartup();

        expect(plugin.openChatDeepLink).toHaveBeenCalledWith({
          action: "copilot-chat",
          id: "epoch:1",
        });
      });

      it("ignores a copilot-chat link when Copilot is unloaded before startup finishes https://github.com/logancyang/obsidian-copilot/issues/3518", async () => {
        const settings = deferred();
        const { plugin, finishStartup, openCopilotChatLink } = createLoadingPlugin(
          () => settings.promise
        );

        plugin.onload();
        openCopilotChatLink({ action: "copilot-chat", id: "epoch:1" });
        plugin.onunload();
        settings.resolve();
        await finishStartup();

        expect(plugin.openChatDeepLink).not.toHaveBeenCalled();
      });

      it("ignores a copilot-chat link when Copilot is unloaded before the link's queued open runs https://github.com/logancyang/obsidian-copilot/issues/3518", async () => {
        const { plugin, finishStartup, openCopilotChatLink } = createLoadingPlugin();
        plugin.onload();
        await finishStartup();

        openCopilotChatLink({ action: "copilot-chat", id: "epoch:1" });
        plugin.onunload();
        await finishStartup();

        expect(plugin.openChatDeepLink).not.toHaveBeenCalled();
      });

      it("reports a startup failure even with debug logging off, then unloads what startup registered https://github.com/logancyang/obsidian-copilot/issues/3518", async () => {
        const failure = new Error("settings unreadable");
        const { plugin, finishStartup } = createLoadingPlugin(async () => {
          throw failure;
        });

        plugin.onload();

        await finishStartup();
        expect(logFatalError).toHaveBeenCalledWith("Copilot failed to start.", failure);
        expect(Notice).toHaveBeenCalledWith(
          "Copilot failed to start. Check the Copilot log for details."
        );
        expect(plugin.unload).toHaveBeenCalledTimes(1);
      });

      it.each([
        ["runs", "stays loaded", true],
        ["skips", "unloads", false],
      ] as const)(
        "%s the legacy command and system-prompt migrations when Copilot %s while their files load https://github.com/logancyang/obsidian-copilot/issues/3518",
        async (_outcome, _lifecycle, staysLoaded) => {
          const { plugin, finishStartup } = createLoadingPlugin();
          plugin.onload();
          await finishStartup();
          const layoutReady = (plugin.app.workspace.onLayoutReady as jest.Mock).mock
            .calls[0][0] as () => void;
          const filesLoaded = deferred();
          Object.assign(plugin, {
            customCommandRegister: { initialize: () => filesLoaded.promise, cleanup: jest.fn() },
            systemPromptRegister: { initialize: () => filesLoaded.promise, cleanup: jest.fn() },
            projectRegister: { initialize: async () => null, cleanup: jest.fn() },
          });

          layoutReady();
          if (!staysLoaded) plugin.onunload();
          filesLoaded.resolve();
          await filesLoaded.promise;

          expect(migrateCommands).toHaveBeenCalledTimes(staysLoaded ? 1 : 0);
          expect(migrateSystemPromptsFromSettings).toHaveBeenCalledTimes(staysLoaded ? 1 : 0);
        }
      );
    });

    describe("onunload()", () => {
      beforeEach(() => {
        jest.clearAllMocks();
        (disposeNotificationSound as jest.Mock).mockReset();
        (flushPersistence as jest.Mock).mockResolvedValue(undefined);
        (logFileManager.flush as jest.Mock).mockResolvedValue(undefined);
        (isDesktopRuntime as jest.Mock).mockReturnValue(false);
      });

      it("returns void so Obsidian's non-awaiting unload cannot drop the teardown promise", () => {
        const plugin = createPluginUnderTest([]);

        expect(plugin.onunload()).toBeUndefined();
      });

      it("revokes lifecycle-sensitive mutations before returning (https://github.com/Brevilabs/obsidian-copilot-private/issues/284)", () => {
        const plugin = createPluginUnderTest([]);
        Object.assign(plugin, { pluginLifecycleActive: true });
        expect(plugin.isPluginLifecycleActive()).toBe(true);

        plugin.onunload();

        expect(plugin.isPluginLifecycleActive()).toBe(false);
      });

      it("releases audio before asynchronous teardown can overlap a later plugin lifecycle (https://github.com/logancyang/obsidian-copilot/issues/2987)", async () => {
        const calls: string[] = [];
        let releaseSessions: () => void = () => undefined;
        (disposeNotificationSound as jest.Mock).mockImplementation(() => calls.push("audio"));
        const plugin = createPluginUnderTest(calls);
        Object.assign(plugin, {
          agentSessionManager: {
            shutdown: () =>
              new Promise<void>((resolve) => {
                releaseSessions = resolve;
              }),
          },
        });

        plugin.onunload();

        expect(calls).toEqual(["audio", "modelDiscovery"]);
        releaseSessions();
        await flushTeardown();
      });

      it("tears down collaborators in order, draining settings writes only after it stops queuing them and the log last https://github.com/logancyang/obsidian-copilot/issues/3518", async () => {
        const calls: string[] = [];
        const plugin = createPluginUnderTest(calls);
        (flushPersistence as jest.Mock).mockImplementation(async () => {
          calls.push("persistence");
        });
        (logFileManager.flush as jest.Mock).mockImplementation(async () => {
          calls.push("logFlush");
        });

        plugin.onunload();
        await flushTeardown();

        expect(calls).toEqual([
          "modelDiscovery",
          "sessions",
          "customCommands",
          "systemPrompts",
          "projects",
          "settings",
          "persistence",
          "modelManagement",
          "logFlush",
        ]);
        expect(logInfo).toHaveBeenCalledWith("Copilot plugin unloaded");
      });

      it("completes teardown when onload never assigned its collaborators", async () => {
        const calls: string[] = [];
        const plugin = createPluginUnderTest(calls);
        Object.assign(plugin, {
          agentModelDiscoveryUnsubscriber: undefined,
          agentSessionManager: undefined,
          customCommandRegister: undefined,
          systemPromptRegister: undefined,
          projectRegister: undefined,
          settingsUnsubscriber: undefined,
          modelManagement: undefined,
        });

        plugin.onunload();
        await flushTeardown();

        expect(logError).not.toHaveBeenCalled();
        expect(logInfo).toHaveBeenCalledWith("Copilot plugin unloaded");
      });

      it("logs a teardown rejection instead of leaving an unhandled promise rejection", async () => {
        const plugin = createPluginUnderTest([]);
        const failure = new Error("shutdown failed");
        (
          plugin.agentSessionManager as unknown as { shutdown: jest.Mock }
        ).shutdown.mockRejectedValue(failure);

        plugin.onunload();
        await flushTeardown();

        expect(logError).toHaveBeenCalledWith(
          "Copilot: plugin teardown failed during unload:",
          failure
        );
      });

      it("disposes the skill manager on a desktop runtime", async () => {
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
        const plugin = createPluginUnderTest([]);

        plugin.onunload();
        await flushTeardown();

        expect(mockSkillManagerDispose).toHaveBeenCalledTimes(1);
        expect(logInfo).toHaveBeenCalledWith("Copilot plugin unloaded");
      });

      it("skips the Node-backed skill cleanup on a mobile runtime, where the barrel import would crash", async () => {
        const plugin = createPluginUnderTest([]);

        plugin.onunload();
        await flushTeardown();

        expect(mockSkillManagerDispose).not.toHaveBeenCalled();
        expect(logInfo).toHaveBeenCalledWith("Copilot plugin unloaded");
      });
    });

    describe("newAgentChat()", () => {
      beforeEach(() => {
        jest.clearAllMocks();
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
      });

      it("asks Copilot Chat to focus the new chat's input before starting it, so the keyboard is not left on the page, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1142", async () => {
        const plugin = createPluginUnderTest([]);
        const eventTarget = { queueVisible: jest.fn(), queueNewChatFocus: jest.fn() };
        class AgentView {
          eventTarget = eventTarget;
        }
        const leaf = { view: new AgentView() } as unknown as WorkspaceLeaf;
        const createSession = jest.fn().mockResolvedValue(undefined);
        Object.assign(plugin, {
          CopilotAgentView: AgentView,
          agentSessionManager: { createSession },
          app: { workspace: { getLeavesOfType: jest.fn(() => [leaf]), revealLeaf: jest.fn() } },
        });

        await plugin.newAgentChat();

        expect(createSession).toHaveBeenCalledTimes(1);
        expect(eventTarget.queueNewChatFocus.mock.invocationCallOrder[0]).toBeLessThan(
          createSession.mock.invocationCallOrder[0]
        );
      });
    });

    describe("newAgentChatWithDraft()", () => {
      beforeEach(() => {
        jest.clearAllMocks();
        (isDesktopRuntime as jest.Mock).mockReturnValue(true);
      });

      it("opens a global Agent session with reviewable text left as a draft for https://github.com/Brevilabs/obsidian-copilot-private/issues/166", async () => {
        const plugin = createPluginUnderTest([]);
        const createGlobalSessionWithDraft = jest.fn().mockResolvedValue(undefined);
        Object.assign(plugin.agentSessionManager as object, {
          createGlobalSessionWithDraft,
        });
        const activateAgentView = jest.spyOn(plugin, "activateAgentView").mockResolvedValue(null);

        await plugin.newAgentChatWithDraft("Repair this skill");

        expect(createGlobalSessionWithDraft).toHaveBeenCalledWith("Repair this skill");
        expect(activateAgentView).toHaveBeenCalledTimes(1);
        expect(createGlobalSessionWithDraft.mock.invocationCallOrder[0]).toBeLessThan(
          activateAgentView.mock.invocationCallOrder[0]
        );
      });

      it("surfaces session creation failures without sending or throwing for https://github.com/Brevilabs/obsidian-copilot-private/issues/166", async () => {
        const plugin = createPluginUnderTest([]);
        const failure = new Error("create failed");
        Object.assign(plugin.agentSessionManager as object, {
          createGlobalSessionWithDraft: jest.fn().mockRejectedValue(failure),
        });
        const activateAgentView = jest.spyOn(plugin, "activateAgentView").mockResolvedValue(null);

        await expect(plugin.newAgentChatWithDraft("Repair this skill")).resolves.toBeUndefined();

        expect(logWarn).toHaveBeenCalledWith(
          "[CopilotPlugin] Failed to create agent session with draft",
          failure
        );
        expect(activateAgentView).not.toHaveBeenCalled();
      });
    });
  });
});
