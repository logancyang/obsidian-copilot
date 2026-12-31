import { type App, Platform } from "obsidian";
import type CopilotPlugin from "@/main";
import { logError } from "@/logger";
import { MiyoClient } from "@/miyo/MiyoClient";
import { getMiyoFolderName, isMiyoParseActive, isMiyoSearchActive } from "@/miyo/miyoUtils";
import {
  getSettings,
  subscribeToSettingsChange,
  updateSetting,
  useSettingsValue,
  type CopilotSettings,
} from "@/settings/model";
import { openCopilotSettings } from "@/settings/openSettings";
import { ChatTabsOnboardingModal } from "@/components/modals/ChatTabsOnboardingModal";
import { PlusToolsUpdateModal } from "@/components/modals/PlusToolsUpdateModal";
import { useCallback, useEffect, useMemo } from "react";
import { useApp } from "@/context";
import { deriveSkillsFolder } from "@/settings/copilotFolder";
import { subscribeToSystemPromptChange } from "@/system-prompts/state";
import { copilotAppDataDir, getVaultId } from "@/utils/appPaths";
import { isObsidianCliEnabled } from "@/services/obsidianCli/ObsidianCliClient";
import {
  createObsidianCliCall,
  OBSIDIAN_CLI_TOOL,
  OBSIDIAN_CLI_TOOL_NAME,
  OBSIDIAN_CLI_TURNED_OFF_TEXT,
  runInRunningObsidian,
} from "@/services/obsidianCli/obsidianCliTool";
import { requireNodeModule } from "@/utils/desktopRuntime";
import { CONNECTOR_CATALOG } from "@/connectors/catalog";
import {
  createConnectorCardsExtension,
  createSuggestConnectorTool,
  isServiceConnected,
} from "@/connectors/agentMode/connectorCards";
import { isConnectorsEnabled } from "@/connectors/connectorsEntitlement";
import { buildAgentSystemPrompt } from "./backends/shared/agentSystemPrompt";
import { getBuiltinSkillEnvRestartPolicy } from "./backends/shared/builtinSkillEnv";
import { backendRegistry, findBackendForModel, listBackendDescriptors } from "./backends/registry";
import type { BackendId } from "./session/types";
import type { BackendStartServices } from "./session/descriptor";
import { AgentChatPersistenceManager } from "./session/AgentChatPersistenceManager";
import { AgentModelPreloader } from "./session/AgentModelPreloader";
import { AgentSessionIndex } from "./session/AgentSessionIndex";
import { createNodeFileStorage } from "./session/nodeFileStorage";
import { AgentSessionManager } from "./session/AgentSessionManager";
import {
  createCopilotMcpServer,
  SEND_FEEDBACK_TOOL_NAME,
} from "@/agentMode/session/copilotMcpServer";
import { seedCopilotDefaultModel } from "./session/copilotDefaultModel";
import {
  MIYO_SEARCH_TOOL,
  MIYO_SEARCH_TOOL_NAME,
  MIYO_SEARCH_TURNED_OFF_TEXT,
  runMiyoSearch,
} from "@/miyo/miyoSearchTool";
import {
  createMiyoParse,
  MIYO_PARSE_TOOL,
  MIYO_PARSE_TOOL_NAME,
  MIYO_PARSE_TURNED_OFF_TEXT,
  parseWithMiyo,
} from "@/miyo/miyoParseTool";
import { getExcalidrawApi } from "@/excalidraw/excalidrawApi";
import { createExcalidrawTools, EXCALIDRAW_TOOL_NAMES } from "@/excalidraw/excalidrawTools";
import { OpenArtifactsClient } from "@/openArtifacts/OpenArtifactsClient";
import {
  createOpenArtifactsTools,
  OPENARTIFACTS_TOOL_NAMES,
} from "@/openArtifacts/openArtifactsTools";
import { getVaultBase } from "@/utils/vaultPath";
import { buildNativeChatId } from "@/utils/nativeChatId";
import { createLicensedActionGate } from "@/entitlement/paidActions";
import { loadAgentSessionPrompt } from "@/agents/agentSessionPrompt";
import {
  agentBackend,
  agentSetupProblem,
  agentSetupReason,
  listAllChats,
} from "@/agents/agentMode/agentChats";
import { AGENT_DRAFT_CARD_EXTENSION } from "@/agents/agentMode/agentDraftCard";
import { restoreRelayedRuns } from "@/agents/agentMode/agentRelays";
import {
  createAnswerAgentTool,
  createAskAgentTool,
  createAskUserTool,
  createCheckAgentTool,
  createStopAgentTool,
  relistOnAgentsChange,
} from "@/agents/agentMode/askAgentTool";
import { createDraftAgentTool } from "@/agents/agentMode/draftAgentTool";
import { createListChatsTool } from "@/agents/agentMode/listChatsTool";
import { createSaveMemoryTool } from "@/agents/agentMode/saveMemoryTool";
import { HiddenAgentChats } from "@/agents/agentMode/hiddenAgentChats";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { SkillManager } from "./skills";
import {
  availableBuiltinAgents,
  reconcileBuiltinSkills,
} from "./skills/builtin/reconcileBuiltinSkills";
import {
  saveBuiltinPreferences,
  type BuiltinPreferencesUpdate,
} from "@/settings/builtinSkillPreferences";
import { buildBuiltinSeedFs } from "./skills/builtin/miyoSearchSeed";
import type { CopilotHomeFeatures } from "@/agentMode/ui/home/CopilotHome";
import { useAgentHomeProfile } from "@/agents/agentMode/ui/AgentProfile";
import { TeammatePicker } from "@/agents/agentMode/ui/TeammatePicker";
import { agentTitle } from "@/agents/agentTitle";
import { useAgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import { CustomAgentStoreContext } from "@/agents/ui/useCustomAgents";
import { AgentHomeReleaseUpdate } from "@/components/release-update/AgentHomeReleaseUpdate";
import { useChatProject } from "@/projects/chatProject";
import { useNewChatProject } from "@/projects/newChatProject";
import { ArchivedProjectsModal } from "@/projects/archivedProjectsModal";
import { ChatProjectButton } from "@/projects/ui/ProjectInfoPopover";
import { ProjectPicker } from "@/projects/ui/ProjectPicker";
import { useProjectNamesById } from "@/projects/state";
import { FEEDBACK_OFFER_EXTENSION } from "@/agentMode/session/feedback/feedbackOffer";
import { SIGN_IN_OFFER_EXTENSION } from "@/agentMode/session/signInOffer";
import { isWaitingOnYouEnabled, judgeWaitingOnYou } from "@/agentMode/session/waitingOnYou";
import {
  hasSelfHostSearchKey,
  selfHostWebSearch,
  selfHostYoutube4llm,
} from "@/LLMProviders/selfHostServices";
import { isSelfHostModeValid, useLicenseState } from "@/plusUtils";
import {
  createPlusTools,
  isPlusSwitchOn,
  isPlusTool,
  isPlusToolOn,
  plusToolsChanged,
} from "@/services/plusTools/plusTools";
import {
  createDefaultAskUserQuestionPrompter,
  createDefaultPermissionPrompter,
} from "./ui/permissionPrompter";

export { startCustomAgentChat } from "@/agents/agentMode/agentChats";
export { default as CopilotAgentView } from "./ui/CopilotAgentView";
export type { CopilotHomeFeatures } from "./ui/home/CopilotHome";
export { closeRetiredNavigatorLeaves } from "./navigator/closeRetiredNavigatorLeaves";
export { useBackendInstallState, useManagedInstallActionState } from "./ui/useBackendDescriptor";
export type { AgentSessionManager } from "./session/AgentSessionManager";
export type { HiddenAgentChats } from "@/agents/agentMode/hiddenAgentChats";
export type {
  ApprovedRule,
  ApprovedRuleStore,
  BackendDescriptor,
  BackendId,
} from "./session/types";
export { partitionOpencodeOnlyWireIds } from "./backends/opencode/opencodeProbePartition";
export { mapProviderToOpencodeId } from "./backends/opencode/opencodeModelResolve";
export type { CopilotMode, ModelSelection } from "./session/types";
export { AgentDefaultModelSetting } from "./ui/AgentDefaultModelSetting";
export { ModelEnableList } from "@/components/ui/ModelEnableList";
export type { ModelEnableGroup } from "@/components/ui/ModelEnableList";
export { PlanPreviewView } from "./ui/PlanPreviewView";
export { NoteQuotes } from "@/noteQuotes/NoteQuotes";
export { openReportIssueModal } from "./ui/ReportIssueModal";
export { closeRestoredTurnDiffs, registerTurnDiffCommands, TurnDiffView } from "./ui/TurnDiffView";
export {
  backendDisplayOrder,
  backendNeedsSelfHostWarning,
  listBackendDescriptors,
} from "./backends/registry";
export { frameSink as acpFrameSink, setFrameSinkVaultBasePath } from "./session/debugSink";
export { MAX_PROVIDED_TOOL_NAME_LENGTH } from "./session/copilotMcpServer";
export { getManagedSkills, SkillManager, SkillsSettings } from "./skills";
export type { Skill } from "./skills";
// Each one-time dialog waits for a load where no other one showed, so a user who updates past several never
// gets them stacked. https://github.com/Brevilabs/obsidian-copilot-private/issues/1195
const oneTimeDialogShownThisLoad = new WeakSet<App>();

function useOneTimeDialog(): ReturnType<CopilotHomeFeatures["useOneTimeDialog"]> {
  const app = useApp();
  const settings = useSettingsValue();
  const license = useLicenseState().status;
  const { enableTabManagement, chatTabsOnboardingSeen, plusToolsMigration } = settings;
  const { premiumWebSearch, youtubeTranscripts, xPosts } = settings;
  useEffect(() => {
    // A user with no key never had the Plus tools, and applying one opens the welcome dialog, which already says
    // where they are; keeping the record would open this dialog over it. https://github.com/Brevilabs/obsidian-copilot-private/issues/1195
    if (license === "none" && plusToolsMigration) updateSetting("plusToolsMigration", undefined);
  }, [license, plusToolsMigration]);
  const showChatTabs = useCallback(() => {
    oneTimeDialogShownThisLoad.add(app);
    updateSetting("chatTabsOnboardingSeen", true);
    new ChatTabsOnboardingModal(app, (ownerWindow) =>
      openCopilotSettings(app, ownerWindow, "advanced")
    ).open();
  }, [app]);
  const showPlusToolsUpdate = useMemo(
    () =>
      plusToolsMigration
        ? () => {
            oneTimeDialogShownThisLoad.add(app);
            updateSetting("plusToolsMigration", undefined);
            new PlusToolsUpdateModal(
              app,
              { premiumWebSearch, youtubeTranscripts, xPosts },
              plusToolsMigration.turnedOn,
              (ownerWindow) => openCopilotSettings(app, ownerWindow, "plus")
            ).open();
          }
        : null,
    [app, plusToolsMigration, premiumWebSearch, youtubeTranscripts, xPosts]
  );
  if (oneTimeDialogShownThisLoad.has(app)) return null;
  if (!enableTabManagement && !chatTabsOnboardingSeen) return showChatTabs;
  return license === "active" ? showPlusToolsUpdate : null;
}

function isAgentModeEnabled(): boolean {
  return !Platform.isMobile;
}

export const copilotHomeFeatures: CopilotHomeFeatures = {
  CustomAgentsProvider: CustomAgentStoreContext.Provider,
  useTeammates: useAgentHomeTeammates,
  useProfile: useAgentHomeProfile,
  TeammatePicker,
  ProjectPicker,
  useNewChatProject,
  ChatProject: ChatProjectButton,
  openArchivedProjects: (app, onClosed) => new ArchivedProjectsModal(app, onClosed).open(),
  ReleaseUpdate: AgentHomeReleaseUpdate,
  useProject: useChatProject,
  useProjectNames: useProjectNamesById,
  useTabManagement: () => useSettingsValue().enableTabManagement,
  useOneTimeDialog,
  teammateTitle: agentTitle,
};

export function applyCopilotDefaultModel(configuredModelId: string): BackendId[] {
  return seedCopilotDefaultModel(listBackendDescriptors(), configuredModelId);
}

function collectAgentSkillsDirsProjectRel(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const descriptor of listBackendDescriptors()) {
    out[descriptor.id] = descriptor.skillsProjectDir;
  }
  return out;
}

function backendEnvOverridesKey(settings: CopilotSettings, backendId: BackendId): string {
  const backends = settings.agentMode?.backends as
    | Partial<Record<BackendId, { envOverrides?: Record<string, string> }>>
    | undefined;
  const env = backends?.[backendId]?.envOverrides ?? {};
  return JSON.stringify(Object.entries(env).sort(([a], [b]) => a.localeCompare(b)));
}

function spawnModelConfigKey(
  settings: CopilotSettings,
  backendId: keyof CopilotSettings["backends"]
): string {
  const enabled = new Set(settings.backends[backendId]?.enabledModels);
  return settings.configuredModels
    .filter((model) => {
      const provider = settings.providers[model.providerId];
      return enabled.has(model.configuredModelId) && provider && provider.origin.kind !== "agent";
    })
    .map((model) =>
      JSON.stringify([
        model.configuredModelId,
        model.providerId,
        model.info.id,
        model.info.reasoning,
        model.info.reasoningEfforts,
        model.info.modalities,
        model.info.toolCall,
        model.info.limits?.context,
      ])
    )
    .sort()
    .join("\n");
}

// The OpenArtifacts tools follow their Plus switch and the license, like the web tools, so free users' agents never see them.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1193
// The Excalidraw tools follow the Excalidraw plugin rather than a setting, so they appear only where drawings can be made.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/787
// obsidian_cli follows Obsidian's per-device CLI setting, since every call fails while that setting is off.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/833
export function isCopilotToolOn(toolName: string, settings: CopilotSettings, app: App): boolean {
  if (toolName === SEND_FEEDBACK_TOOL_NAME) {
    return settings.agentMode.offerFeedbackCards;
  }
  if (toolName === MIYO_PARSE_TOOL_NAME) {
    return isMiyoParseActive(settings);
  }
  if (toolName === MIYO_SEARCH_TOOL_NAME) {
    return isMiyoSearchActive(settings);
  }
  if (EXCALIDRAW_TOOL_NAMES.has(toolName)) {
    return getExcalidrawApi(app) !== null;
  }
  if (toolName === OBSIDIAN_CLI_TOOL_NAME) {
    return isObsidianCliEnabled();
  }
  if (isPlusTool(toolName)) {
    return isPlusToolOn(toolName, settings);
  }
  if (OPENARTIFACTS_TOOL_NAMES.has(toolName)) {
    return isPlusSwitchOn("openArtifacts", settings);
  }
  return true;
}

export function createAgentSessionManager(
  app: App,
  plugin: CopilotPlugin,
  customAgents: CustomAgentStore
): { manager: AgentSessionManager; hiddenAgentChats: HiddenAgentChats } {
  const os = requireNodeModule<typeof import("node:os")>("os");
  const path = requireNodeModule<typeof import("node:path")>("path");
  let lastAvailableSkillAgents: readonly string[] = [];
  const availableSkillAgents = (): readonly string[] => {
    const states = Object.fromEntries(
      listBackendDescriptors()
        .filter((descriptor) => descriptor.skillsProjectDir)
        .map((descriptor) => [descriptor.id, descriptor.getInstallState(getSettings())])
    );
    lastAvailableSkillAgents = availableBuiltinAgents(states, lastAvailableSkillAgents);
    return lastAvailableSkillAgents;
  };
  const saveSkillPreferences = (update: BuiltinPreferencesUpdate) =>
    saveBuiltinPreferences(update, (data) => plugin.saveData(data));
  const skillManager = SkillManager.initialize(app, collectAgentSkillsDirsProjectRel(), {
    availableAgents: availableSkillAgents,
    savePreferences: saveSkillPreferences,
    prepare: async (folder) => {
      await reconcileBuiltinSkills({
        folder,
        fs: buildBuiltinSeedFs(app),
        settings: getSettings(),
        availableAgents: availableSkillAgents(),
        registeredAgents: Object.keys(collectAgentSkillsDirsProjectRel()),
      });
    },
  });
  const initializing = new Map<BackendId, Promise<void>>();
  const beforeBackendStart = async (id: BackendId): Promise<void> => {
    await initializing.get(id);
    // Obsidian announces no change to its CLI toggle or to a plugin being enabled, so each agent start re-checks both.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/726
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/787
    refreshSystemPromptAffected();
  };
  const { connectionManager, connectorTools } = plugin;
  const connectorsOn = () => isConnectorsEnabled() === true;
  let managerRef: AgentSessionManager | null = null;
  const requireManager = (): AgentSessionManager => {
    if (!managerRef) throw new Error("Copilot Chat isn't ready yet.");
    return managerRef;
  };
  const vaultId = getVaultId(app);
  const indexPath = path.join(
    copilotAppDataDir(os.homedir()),
    "vaults",
    vaultId,
    "agent-chat-index.json"
  );
  const sessionIndex = new AgentSessionIndex(createNodeFileStorage(), indexPath);
  const hiddenAgentChats = new HiddenAgentChats({
    store: () => customAgents,
    vaultBase: () => getVaultBase(app),
    listedChat: (chat) => managerRef?.getSessions().find((session) => session === chat) ?? null,
    backendForModel: (id) => findBackendForModel(getSettings(), id),
    unavailableReason: (agent) => {
      const problem = agentSetupProblem(getSettings(), agent.model);
      return problem && agentSetupReason(agent.name, problem);
    },
    startChat: ({ agent, prompt, projectId, mode, observeSessionEvent, askedFrom, resume }) => {
      const manager = requireManager();
      const { backendId, seed } = agentBackend(manager, agent);
      return manager.startUnlistedSession({
        backendId,
        seedSelection: seed,
        projectId,
        mode,
        agent: prompt,
        observeSessionEvent,
        askedFrom,
        resumeSessionId: resume && resume.backendId === backendId ? resume.sessionId : undefined,
      });
    },
    askedConversations: sessionIndex,
  });
  plugin.register(() => hiddenAgentChats.dispose());
  const askingChatsHost = {
    isUnlistedChat: (sessionKey: string) => managerRef?.isUnlistedSession(sessionKey) ?? false,
    agents: () => customAgents.getAgents(),
  };
  const copilotMcpServer = createCopilotMcpServer(
    (toolName) => isCopilotToolOn(toolName, getSettings(), app),
    [
      {
        definition: MIYO_SEARCH_TOOL,
        turnedOffText: MIYO_SEARCH_TURNED_OFF_TEXT,
        call: (args) =>
          runMiyoSearch(args, {
            client: new MiyoClient(),
            getSettings,
            getVaultName: () => getMiyoFolderName(app),
          }),
      },
      {
        definition: MIYO_PARSE_TOOL,
        turnedOffText: MIYO_PARSE_TURNED_OFF_TEXT,
        call: createMiyoParse((path) =>
          parseWithMiyo(path, {
            client: new MiyoClient(),
            getSettings,
            getVaultName: () => getMiyoFolderName(app),
            getVaultBase: () => getVaultBase(app),
          })
        ),
      },
      ...createOpenArtifactsTools({
        app,
        client: new OpenArtifactsClient(),
        publisher: plugin.openArtifactsPublisher,
        getLicenseKey: () => getSettings().plusLicenseKey.trim(),
        getVaultBase: () => getVaultBase(app),
        openInBrowser: (url) => window.open(url, "_blank", "noopener,noreferrer"),
      }),
      ...createPlusTools({
        brevilabs: plugin.brevilabsClient,
        customServices: {
          isOn: isSelfHostModeValid,
          hasSearchKey: hasSelfHostSearchKey,
          hasYoutubeKey: () => !!getSettings().supadataApiKey,
          webSearch: selfHostWebSearch,
          youtube4llm: selfHostYoutube4llm,
        },
      }),
      ...createExcalidrawTools(() => getExcalidrawApi(app)),
      {
        definition: OBSIDIAN_CLI_TOOL,
        turnedOffText: OBSIDIAN_CLI_TURNED_OFF_TEXT,
        call: createObsidianCliCall({
          getVaultName: () => app.vault.getName(),
          hostPluginId: plugin.manifest.id,
          run: runInRunningObsidian,
        }),
      },
      createAskAgentTool(hiddenAgentChats, askingChatsHost),
      createCheckAgentTool(hiddenAgentChats, askingChatsHost),
      createAnswerAgentTool(hiddenAgentChats, askingChatsHost),
      createAskUserTool(hiddenAgentChats, askingChatsHost),
      createStopAgentTool(hiddenAgentChats, askingChatsHost),
      createDraftAgentTool({
        ...askingChatsHost,
        callerOf: (chat) => {
          const session = managerRef?.getSessions().find((candidate) => candidate === chat);
          return session ? { agent: session.agentSlug } : null;
        },
      }),
      createListChatsTool({
        ...askingChatsHost,
        earlierChats: async (chat) => {
          const manager = requireManager();
          const session = manager.getSessions().find((candidate) => candidate === chat);
          if (!session) return null;
          const sessionId = session.getBackendSessionId();
          const own = new Set([
            manager.getSessionSourcePath(session.internalId),
            sessionId && buildNativeChatId(session.backendId, sessionId),
          ]);
          return {
            agent: session.agentSlug,
            chats: (await listAllChats(manager)).filter((item) => !own.has(item.id)),
            askedConversations: await sessionIndex.getAskedConversations(),
            agents: customAgents.getAgents(),
          };
        },
        vaultBase: () => getVaultBase(app) ?? "",
      }),
      createSaveMemoryTool({
        agents: () => customAgents.getAgents(),
        callerOf: (chat) => {
          const listed = managerRef?.getSessions().find((session) => session === chat);
          return listed ? { session: listed, askedFrom: null } : hiddenAgentChats.askedChatOf(chat);
        },
        vault: app.vault,
      }),
      ...(connectionManager
        ? [
            createSuggestConnectorTool({
              catalog: CONNECTOR_CATALOG,
              getSnapshot: connectionManager.getSnapshot,
              isEnabled: connectorsOn,
            }),
          ]
        : []),
    ],
    connectorTools
  );
  plugin.register(relistOnAgentsChange(customAgents, () => copilotMcpServer.notifyToolsChanged()));
  const backendStartServices: BackendStartServices = {
    clientVersion: plugin.manifest.version,
    modelManagement: plugin.modelManagement,
    findCallingChat: (backendId, backendSessionId) =>
      managerRef?.findCallingChat(backendId, backendSessionId) ?? null,
  };
  const preloader = new AgentModelPreloader(
    app,
    backendStartServices,
    (id) => backendRegistry[id],
    beforeBackendStart,
    copilotMcpServer
  );
  const persistenceManager = new AgentChatPersistenceManager(app);
  const prompter = createDefaultPermissionPrompter(
    (id) => managerRef?.getSessionByBackendId(id) ?? null
  );
  const askUserQuestionPrompter = createDefaultAskUserQuestionPrompter(
    (id) => managerRef?.getSessionByBackendId(id) ?? null
  );
  const teammateAccess = createLicensedActionGate(app, "teammate_chat");
  plugin.register(teammateAccess.dispose);
  const manager = new AgentSessionManager(app, {
    // A request from an asked agent's chat, which no list shows, goes to the chat that asked it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/946
    permissionPrompter: (request) =>
      hiddenAgentChats.answerPermission(request) ?? prompter(request),
    askUserQuestionPrompter,
    resolveDescriptor: (id) => backendRegistry[id],
    modelPreloader: preloader,
    beforeBackendStart,
    backendStartServices,
    chatHistoryLastAccessedAt: plugin.getChatHistoryLastAccessedAtManager(),
    persistenceManager,
    sessionIndex,
    chatExtensions: [
      SIGN_IN_OFFER_EXTENSION,
      FEEDBACK_OFFER_EXTENSION,
      AGENT_DRAFT_CARD_EXTENSION,
      ...(connectionManager
        ? [
            // A stored login without the entitlement gives agents no tools, so its card must not report it connected.
            // https://github.com/Brevilabs/obsidian-copilot-private/issues/860
            createConnectorCardsExtension(
              (serviceId) =>
                connectorsOn() && isServiceConnected(connectionManager.getSnapshot(), serviceId)
            ),
          ]
        : []),
    ],
    copilotMcpServer,
    teammateAccess,
    judgeWaitingOnYou: async (replyText) =>
      isWaitingOnYouEnabled(getSettings())
        ? judgeWaitingOnYou(plugin.brevilabsClient, replyText)
        : null,
    resolveAgent: async (slug) => {
      const vaultBase = getVaultBase(app);
      return vaultBase ? loadAgentSessionPrompt(customAgents, slug, vaultBase) : null;
    },
    onChatReopened: restoreRelayedRuns,
  });
  managerRef = manager;
  if (connectorTools) {
    plugin.register(
      connectorTools.subscribeToToolSetChange(() => copilotMcpServer.notifyToolsChanged())
    );
  }
  // `noteSpawnConfigChanged` holds the restart behind Reload while a session is open: a skill
  // file an agent just wrote must not close the conversation that asked for it. https://github.com/Brevilabs/obsidian-copilot-private/issues/475
  skillManager.subscribeToSkillSetChange((backendId) => {
    const descriptor = backendRegistry[backendId];
    if (!descriptor?.restartOnManagedSkillsChange) return;
    void manager
      .noteSpawnConfigChanged(backendId, "managed skills changed")
      .catch((error) =>
        logError(`[Skills] Failed to refresh backend after skill change: ${backendId}`, error)
      );
  });
  for (const descriptor of listBackendDescriptors()) {
    if (!descriptor.restartOnProviderConfigChange) continue;
    const backendId = descriptor.id as keyof CopilotSettings["backends"];
    const refresh = (reason: string): void => {
      void manager
        .noteSpawnConfigChanged(descriptor.id, reason)
        .catch((error) =>
          logError(`[AgentMode] restart after ${reason} failed: ${descriptor.id}`, error)
        );
    };
    plugin.modelManagement.providerRegistry.subscribe((providerId) => {
      const settings = getSettings();
      const provider = settings.providers[providerId];
      const enabled = new Set(settings.backends[backendId]?.enabledModels);
      // Unused BYOK providers cannot change this process; key rotations still notify. https://github.com/Brevilabs/obsidian-copilot-private/issues/475
      if (
        provider &&
        provider.origin.kind !== "agent" &&
        settings.configuredModels.some(
          (model) => model.providerId === providerId && enabled.has(model.configuredModelId)
        )
      ) {
        refresh("provider config changed");
      }
    });
    subscribeToSettingsChange((prev, next) => {
      if (spawnModelConfigKey(prev, backendId) !== spawnModelConfigKey(next, backendId)) {
        // Lineup reconciliation can withdraw an effort level without changing the enabled list. https://github.com/Brevilabs/obsidian-copilot-private/issues/319
        refresh("model config changed");
      }
    });
  }
  const lastSystemPromptKeys = new Map<BackendId, string>();
  for (const descriptor of listBackendDescriptors()) {
    if (descriptor.restartOnSystemPromptChange) {
      lastSystemPromptKeys.set(descriptor.id, buildAgentSystemPrompt(descriptor.id, app));
    }
  }
  const refreshSystemPromptAffected = (): void => {
    for (const descriptor of listBackendDescriptors()) {
      if (!descriptor.restartOnSystemPromptChange) continue;
      const key = buildAgentSystemPrompt(descriptor.id, app);
      if (key === lastSystemPromptKeys.get(descriptor.id)) continue;
      lastSystemPromptKeys.set(descriptor.id, key);
      void manager
        .noteSpawnConfigChanged(descriptor.id, "system prompt changed")
        .catch((error) =>
          logError(`[AgentMode] restart after system prompt change failed: ${descriptor.id}`, error)
        );
    }
  };
  subscribeToSystemPromptChange(refreshSystemPromptAffected);
  // Open chats list the Plus tools again when a switch or the license changes, and the agents that bake the
  // tool line into their prompt pick it up. https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1193
  plugin.register(
    subscribeToSettingsChange((prev, next) => {
      if (!plusToolsChanged(prev, next)) return;
      copilotMcpServer.notifyToolsChanged();
      refreshSystemPromptAffected();
    })
  );
  // Codex and OpenCode bake the feedback pointer into their prompt at spawn, so toggling cards must reach a running backend.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/672
  subscribeToSettingsChange((prev, next) => {
    if (prev.agentMode.offerFeedbackCards !== next.agentMode.offerFeedbackCards) {
      refreshSystemPromptAffected();
    }
  });
  subscribeToSettingsChange((prev, next) => {
    for (const descriptor of listBackendDescriptors()) {
      if (
        backendEnvOverridesKey(prev, descriptor.id) === backendEnvOverridesKey(next, descriptor.id)
      ) {
        continue;
      }
      void manager
        .noteSpawnConfigChanged(descriptor.id, "env overrides changed")
        .catch((error) =>
          logError(`[AgentMode] restart after env overrides change failed: ${descriptor.id}`, error)
        );
    }
  });
  const seedManagedBuiltins = async (): Promise<void> => {
    await skillManager.refresh(true);
  };
  subscribeToSettingsChange((prev, next) => {
    for (const descriptor of listBackendDescriptors()) {
      const managedEnvRestartPolicy = getBuiltinSkillEnvRestartPolicy(prev, next, descriptor.id);
      if (managedEnvRestartPolicy === "none") continue;
      // Turning Self-Host Mode on cannot wait for a running turn or a Reload, or that turn could still search the web through a hosted path.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/165
      const applied =
        managedEnvRestartPolicy === "immediate"
          ? manager.restartBackend(descriptor.id, "managed agent env changed", {
              deferWhileBusy: false,
            })
          : manager.noteSpawnConfigChanged(descriptor.id, "managed agent env changed");
      void applied.catch((e) =>
        logError(`[AgentMode] restart after managed env change failed: ${descriptor.id}`, e)
      );
    }
    const prevFolder = deriveSkillsFolder(prev);
    const nextFolder = deriveSkillsFolder(next);
    const builtinSkillAvailabilityChanged =
      prev.enableMiyoSearchSkill !== next.enableMiyoSearchSkill ||
      prev.enableMiyoDocumentProcessing !== next.enableMiyoDocumentProcessing ||
      prev.enableMiyo !== next.enableMiyo ||
      prev.miyoConnectionMode !== next.miyoConnectionMode ||
      prev.miyoServerUrl !== next.miyoServerUrl;
    if (
      prevFolder !== nextFolder ||
      builtinSkillAvailabilityChanged ||
      prev.agentMode.skills.builtinPreferences !== next.agentMode.skills.builtinPreferences
    ) {
      void seedManagedBuiltins()
        .then(refreshSystemPromptAffected)
        .catch((e) => logError("[Skills] builtin skill re-seeding failed", e));
    }
  });
  const startupSkillLinks = new Map<BackendId, Promise<void>>();
  for (const descriptor of listBackendDescriptors()) {
    descriptor.subscribeInstallState(() => {
      // Startup reads the final installation; reacting to intermediate writes would duplicate
      // probes. https://github.com/Brevilabs/obsidian-copilot-private/issues/530
      const duringStartup = initializing.has(descriptor.id);
      // Skills still follow startup writes, or an agent its upgrade makes ready keeps no skill
      // links until reload. https://github.com/Brevilabs/obsidian-copilot-private/issues/830
      // The first warm probe must see newly installed skills. https://github.com/logancyang/obsidian-copilot/issues/3022
      const refreshed = seedManagedBuiltins()
        .then(() => (duringStartup ? undefined : manager.onInstallStateChanged(descriptor.id)))
        .catch((error) =>
          logError(`[AgentMode] install-state refresh failed: ${descriptor.id}`, error)
        );
      if (duringStartup) startupSkillLinks.set(descriptor.id, refreshed);
    });
  }
  const initialSkillsReady = seedManagedBuiltins().catch((error) => {
    logError("[Skills] Initial discovery pass failed", error);
  });
  for (const descriptor of listBackendDescriptors()) {
    const ready = Promise.resolve()
      .then(() => descriptor.onPluginLoad?.(plugin.app, plugin.manifest))
      .catch((e) => logError(`[AgentMode] backend ${descriptor.id} onPluginLoad failed`, e))
      .then(() => initialSkillsReady)
      .then(() => startupSkillLinks.get(descriptor.id))
      .finally(() => initializing.delete(descriptor.id));
    initializing.set(descriptor.id, ready);
    if (isAgentModeEnabled()) {
      manager.registerPreload(
        descriptor.id,
        ready.then(() => {
          if (descriptor.getInstallState(getSettings()).kind === "ready") {
            return manager.preloadModels(descriptor.id);
          }
        })
      );
    }
  }

  return { manager, hiddenAgentChats };
}

export { AgentBackendHeader } from "./backends/shared/ui/AgentBackendHeader";

export { useBackendAuthState } from "./session/useBackendAuthState";
