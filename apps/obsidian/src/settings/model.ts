import { CustomModel, ProjectConfig } from "@/aiParams";
import { BUILTIN_SKILLS, DEFAULT_BUILTIN_PREFERENCES } from "@/builtinSkills/builtinSkills";
import { atom, createStore, useAtomValue } from "jotai";
import { v4 as uuidv4 } from "uuid";

import type { CopilotMode, ModelSelection } from "@/agentMode";
import type { ConnectorConnection } from "@/connectors/connectionManager";
import {
  isCustomConnectorConfig,
  type CustomConnectorConfig,
} from "@/connectors/custom/customConnectorConfig";
import { ChainType } from "@/chainType";
import type {
  BackendConfig,
  BackendType,
  ConfiguredModel,
  PersistedCopilotPlusCatalog,
  Provider,
} from "@/modelManagement";
import { isSensitiveKey } from "@/services/settingsSecretTransforms";
import { isNotificationSoundId, type NotificationSoundId } from "@/utils/notificationSoundCatalog";
import { type SortStrategy, isSortStrategy } from "@/utils/recentUsageManager";
import {
  COPILOT_FOLDER_ROOT,
  DEFAULT_COPILOT_FOLDER,
  DEFAULT_MODEL_SETTING,
  DEFAULT_OPEN_AREA,
  DEFAULT_QA_EXCLUSIONS_SETTING,
  DEFAULT_SKILLS_FOLDER,
  PromptSortStrategy,
  SEND_SHORTCUT,
} from "@/constants";

export { getModelKeyFromModel } from "@/lib/model-key";

export interface LegacyCommandSettings {
  name: string;

  modelKey?: string;

  prompt: string;

  showInContextMenu: boolean;
}

export interface CopilotSettings {
  userId: string;
  plusLicenseKey: string;
  openAIApiKey: string;
  openAIOrgId: string;
  huggingfaceApiKey: string;
  cohereApiKey: string;
  anthropicApiKey: string;
  googleApiKey: string;
  openRouterAiApiKey: string;
  xaiApiKey: string;
  mistralApiKey: string;
  deepseekApiKey: string;
  siliconflowApiKey: string;
  defaultChainType: ChainType;
  defaultModelKey: string;
  contextTurns: number;
  lastDismissedVersion: string | null;
  lastShownStartupVersion: string | null;
  userSystemPrompt: string;
  openAIProxyBaseUrl: string;
  stream: boolean;
  copilotFolder: string;
  copilotRootHistory: string[];
  upgradedToV8FromLegacy: boolean;
  defaultSaveFolder: string;
  defaultConversationTag: string;
  autosaveChat: boolean;
  autoAttachActiveNote: boolean;
  customPromptsFolder: string;
  chatNoteContextPath: string;
  chatNoteContextTags: string[];
  debug: boolean;
  maxSourceChunks: number;
  enableInlineCitations: boolean;
  qaExclusions: string;
  qaInclusions: string;
  groqApiKey: string;
  activeModels: Array<CustomModel>;
  promptUsageTimestamps: Record<string, number>;
  promptSortStrategy: string;
  chatHistorySortStrategy: SortStrategy;
  projectsFolder: string;
  defaultOpenArea: DEFAULT_OPEN_AREA;
  defaultSendShortcut: SEND_SHORTCUT;
  defaultConversationNoteName: string;
  isPaidUser: boolean | undefined;
  isPlusUser: boolean | undefined;
  entitlementToken: string;
  entitlementExpiresAt: number;
  inlineEditCommands: LegacyCommandSettings[] | undefined;
  projectList: Array<ProjectConfig>;
  passMarkdownImages: boolean;
  enableAutonomousAgent: boolean;
  enableCustomPromptTemplating: boolean;
  enableSelfHostMode: boolean;
  enableMiyo: boolean;
  enableMiyoSearchSkill: boolean;
  miyoSearchAll: boolean;
  miyoExtraSearchFolders: string[];
  miyoSearchMaxResults: number;
  miyoSearchMaxVariants: number;
  relevantNotesLiveUpdate: boolean;
  miyoServerUrl: string;
  miyoConnectionMode?: "local" | "remote";
  selfHostSearchProvider: SelfHostSearchProvider;
  firecrawlApiKey: string;
  perplexityApiKey: string;
  parallelApiKey: string;
  exaApiKey: string;
  supadataApiKey: string;
  enableMiyoDocumentProcessing: boolean;
  enableLexicalBoosts: boolean;
  lexicalSearchRamLimit: number;
  suggestedDefaultCommands: boolean;
  autonomousAgentEnabledToolIds: string[];
  reasoningEffort: "minimal" | "low" | "medium" | "high";
  verbosity: "low" | "medium" | "high";
  memoryFolderName: string;
  enableRecentConversations: boolean;
  maxRecentConversations: number;
  enableSavedMemory: boolean;
  quickCommandModelKey: string | undefined;
  quickCommandIncludeNoteContext: boolean;
  autoAcceptEdits: boolean;
  diffViewMode: "side-by-side" | "split";
  userSystemPromptsFolder: string;
  defaultSystemPromptTitle: string;
  autoCompactThreshold: number;
  convertedDocOutputFolder: string;
  _keychainVaultId?: string;
  _pendingCredentialRecovery?: { deviceId: string; path: string; encrypted: boolean };
  settingsVersion?: number;
  agentMode: {
    byok: { anthropic?: string; openai?: string; google?: string };
    activeBackend: string;
    backends: {
      opencode?: OpencodeBackendSettings;
      claude?: ClaudeBackendSettings;
      codex?: CodexBackendSettings;
    };
    // Keyed by device id because binary paths must not sync across devices:
    // https://github.com/logancyang/obsidian-copilot/issues/2539
    deviceProfiles?: Record<string, DeviceAgentProfile>;
    claudeCli?: { path?: string };
    debugFullFrames: boolean;
    offerFeedbackCards: boolean;
    notificationSound: boolean;
    notificationSoundId: NotificationSoundId;
    lastTeammate?: string;
    firstTeammateBannerDismissed?: boolean;
    skills: {
      folder: string;
      suppressMigrationConfirm?: boolean;
      builtinPreferences?: Record<string, { disabled?: boolean; disabledAgents?: string[] }>;
    };
  };
  providers: Record<string, Provider>;
  configuredModels: ConfiguredModel[];
  backends: Partial<Record<BackendType, BackendConfig>>;
  // One value because the lineup and which of it a license switches on must not disagree:
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/319
  copilotPlusCatalog: PersistedCopilotPlusCatalog;
  connectors: ConnectorConnection[];
  customConnectors: CustomConnectorConfig[];
}

export type SelfHostSearchProvider = "firecrawl" | "perplexity" | "parallel" | "exa";

export type ClaudeAutoModePermission = "acceptEdits" | "auto" | "bypassPermissions";

export interface ClaudeBackendSettings {
  defaultModel?: ModelSelection | null;
  defaultMode?: CopilotMode | null;
  autoModePermission?: ClaudeAutoModePermission;
  enableThinking?: boolean;
  enableChrome?: boolean;
  autoMemory?: boolean;
  envOverrides?: Record<string, string>;
}

export interface CodexBackendSettings {
  binaryVersion?: string;
  binaryPath?: string;
  binarySource?: "managed" | "custom";
  defaultModel?: ModelSelection | null;
  defaultMode?: CopilotMode | null;
  envOverrides?: Record<string, string>;
}

export interface OpencodeBackendSettings {
  binaryVersion?: string;
  binaryPath?: string;
  binarySource?: "managed" | "custom";
  defaultModel?: ModelSelection | null;
  defaultMode?: CopilotMode | null;
  probeSessionId?: string;
  envOverrides?: Record<string, string>;
}

export interface DeviceAgentProfile {
  claudeCliPath?: string;
  codex?: {
    binaryPath?: string;
    binaryVersion?: string;
    binarySource?: "managed" | "custom";
    envOverrides?: Record<string, string>;
  };
  opencode?: {
    binaryPath?: string;
    binaryVersion?: string;
    binarySource?: "managed" | "custom";
    probeSessionId?: string;
    envOverrides?: Record<string, string>;
  };
  claude?: {
    envOverrides?: Record<string, string>;
  };
}

const DEFAULT_CHAT_HISTORY_FOLDER = `${COPILOT_FOLDER_ROOT}/copilot-conversations`;
const DEFAULT_CUSTOM_PROMPTS_FOLDER = `${COPILOT_FOLDER_ROOT}/copilot-custom-prompts`;
const DEFAULT_MEMORY_FOLDER = `${COPILOT_FOLDER_ROOT}/memory`;
const DEFAULT_SYSTEM_PROMPTS_FOLDER = `${COPILOT_FOLDER_ROOT}/system-prompts`;
const DEFAULT_PROJECTS_FOLDER = `${COPILOT_FOLDER_ROOT}/projects`;
const DEFAULT_CONVERTED_DOC_OUTPUT_FOLDER = "";
const DEFAULT_MAX_SOURCE_CHUNKS = 30;

export const DEFAULT_SETTINGS: CopilotSettings = {
  userId: uuidv4(),
  isPaidUser: false,
  isPlusUser: false,
  entitlementToken: "",
  entitlementExpiresAt: 0,
  plusLicenseKey: "",
  openAIApiKey: "",
  openAIOrgId: "",
  huggingfaceApiKey: "",
  cohereApiKey: "",
  anthropicApiKey: "",
  googleApiKey: "",
  openRouterAiApiKey: "",
  xaiApiKey: "",
  mistralApiKey: "",
  deepseekApiKey: "",
  siliconflowApiKey: "",
  defaultChainType: ChainType.LLM_CHAIN,
  defaultModelKey: "",
  contextTurns: 15,
  userSystemPrompt: "",
  openAIProxyBaseUrl: "",
  stream: true,
  copilotFolder: DEFAULT_COPILOT_FOLDER,
  copilotRootHistory: [],
  upgradedToV8FromLegacy: false,
  defaultSaveFolder: DEFAULT_CHAT_HISTORY_FOLDER,
  defaultConversationTag: "copilot-conversation",
  autosaveChat: true,
  autoAttachActiveNote: true,
  defaultOpenArea: DEFAULT_OPEN_AREA.VIEW,
  defaultSendShortcut: SEND_SHORTCUT.ENTER,
  customPromptsFolder: DEFAULT_CUSTOM_PROMPTS_FOLDER,
  qaExclusions: DEFAULT_QA_EXCLUSIONS_SETTING,
  qaInclusions: "",
  chatNoteContextPath: "",
  chatNoteContextTags: [],
  debug: false,
  maxSourceChunks: DEFAULT_MAX_SOURCE_CHUNKS,
  enableInlineCitations: true,
  groqApiKey: "",
  activeModels: [],
  lexicalSearchRamLimit: 100,
  promptUsageTimestamps: {},
  promptSortStrategy: PromptSortStrategy.TIMESTAMP,
  chatHistorySortStrategy: "recent",
  projectsFolder: DEFAULT_PROJECTS_FOLDER,
  defaultConversationNoteName: "{$topic}@{$date}_{$time}",
  inlineEditCommands: [],
  projectList: [],
  lastDismissedVersion: null,
  lastShownStartupVersion: null,
  passMarkdownImages: true,
  enableAutonomousAgent: true,
  enableCustomPromptTemplating: true,
  enableSelfHostMode: false,
  enableMiyo: false,
  enableMiyoSearchSkill: true,
  miyoSearchAll: false,
  miyoExtraSearchFolders: [],
  miyoSearchMaxResults: 20,
  miyoSearchMaxVariants: 2,
  relevantNotesLiveUpdate: true,
  miyoServerUrl: "",
  selfHostSearchProvider: "firecrawl",
  firecrawlApiKey: "",
  perplexityApiKey: "",
  parallelApiKey: "",
  exaApiKey: "",
  supadataApiKey: "",
  enableMiyoDocumentProcessing: true,
  enableLexicalBoosts: true,
  suggestedDefaultCommands: false,
  autonomousAgentEnabledToolIds: [
    "localSearch",
    "readNote",
    "webSearch",
    "pomodoro",
    "youtubeTranscription",
    "writeFile",
    "editFile",
    "updateMemory",
  ],
  reasoningEffort: DEFAULT_MODEL_SETTING.REASONING_EFFORT,
  verbosity: DEFAULT_MODEL_SETTING.VERBOSITY,
  memoryFolderName: DEFAULT_MEMORY_FOLDER,
  enableRecentConversations: true,
  maxRecentConversations: 30,
  enableSavedMemory: true,
  quickCommandModelKey: undefined,
  quickCommandIncludeNoteContext: true,
  autoAcceptEdits: false,
  diffViewMode: "split",
  userSystemPromptsFolder: DEFAULT_SYSTEM_PROMPTS_FOLDER,
  defaultSystemPromptTitle: "",
  autoCompactThreshold: 128000,
  convertedDocOutputFolder: DEFAULT_CONVERTED_DOC_OUTPUT_FOLDER,
  agentMode: {
    byok: {},
    activeBackend: "opencode",
    backends: {},
    debugFullFrames: true,
    offerFeedbackCards: true,
    notificationSound: true,
    notificationSoundId: "piano",
    skills: {
      folder: DEFAULT_SKILLS_FOLDER,
      builtinPreferences: DEFAULT_BUILTIN_PREFERENCES,
    },
  },
  providers: {},
  configuredModels: [],
  backends: {},
  copilotPlusCatalog: { models: [], defaultEnabledIds: [] },
  connectors: [],
  customConnectors: [],
};

export const TOP_LEVEL_SECRET_FIELDS: readonly string[] = Object.freeze(
  Object.keys(DEFAULT_SETTINGS as unknown as Record<string, unknown>).filter(isSensitiveKey)
);

export const settingsStore = createStore();
export const settingsAtom = atom<CopilotSettings>(DEFAULT_SETTINGS);

const EMPTY_PROVIDERS = Object.freeze({}) as unknown as Record<string, Provider>;
const EMPTY_CONFIGURED_MODELS = Object.freeze([]) as unknown as ConfiguredModel[];
const EMPTY_BACKENDS = Object.freeze({}) as unknown as Partial<Record<BackendType, BackendConfig>>;
const EMPTY_CONNECTORS = Object.freeze([]) as unknown as ConnectorConnection[];
const EMPTY_CUSTOM_CONNECTORS = Object.freeze([]) as unknown as CustomConnectorConfig[];
const EMPTY_COPILOT_PLUS_CATALOG = Object.freeze({
  models: Object.freeze([]),
  defaultEnabledIds: Object.freeze([]),
}) as unknown as PersistedCopilotPlusCatalog;

const EMPTY_COPILOT_ROOT_HISTORY = Object.freeze([]) as unknown as string[];

export function normalizeRootFolders(input: readonly (string | undefined)[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") continue;
    const normalized = raw
      .trim()
      .replace(/\\/g, "/")
      .replace(/\/+/g, "/")
      .split("/")
      .filter((segment) => segment !== ".")
      .join("/")
      .replace(/\/+$/, "");
    if (normalized.length === 0) continue;
    const escapesVault =
      /(^|\/)\.\.(\/|$)/.test(normalized) ||
      /^[a-zA-Z]:/.test(normalized) ||
      normalized.startsWith("/");
    if (escapesVault) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result.length > 0 ? result : EMPTY_COPILOT_ROOT_HISTORY;
}

const EMPTY_MIYO_FOLDER_NAMES = Object.freeze([]) as unknown as string[];

export function normalizeMiyoFolderNames(input: unknown): string[] {
  if (!Array.isArray(input)) return EMPTY_MIYO_FOLDER_NAMES;
  const names = new Set<string>();
  for (const raw of input) {
    if (typeof raw !== "string") continue;
    const name = raw.trim();
    // Folder names reach Miyo requests and agent search wrappers verbatim, so names a
    // path, a quoted argument, or a terminal could reinterpret are never stored.
    // https://github.com/logancyang/obsidian-copilot/issues/3508
    if (name && !/[/\\"\p{Cc}]/u.test(name)) names.add(name);
  }
  return names.size > 0 ? [...names] : EMPTY_MIYO_FOLDER_NAMES;
}

export function setSettings(
  settings: Partial<CopilotSettings> | ((current: CopilotSettings) => Partial<CopilotSettings>)
) {
  settingsStore.set(settingsAtom, (prev) => {
    const partial = typeof settings === "function" ? settings(prev) : settings;
    return { ...prev, ...partial };
  });
}

export function sanitizeQaExclusions(rawValue: unknown): string {
  const rawValueString = typeof rawValue === "string" ? rawValue : DEFAULT_QA_EXCLUSIONS_SETTING;

  const decodedPatterns: string[] = rawValueString
    .split(",")
    .map((pattern: string) => decodeURIComponent(pattern.trim()))
    .filter((pattern: string) => pattern.length > 0);

  const canonicalToOriginalPattern = new Map<string, string>();

  decodedPatterns.forEach((pattern) => {
    const canonical = pattern.replace(/\/+$/, "");
    const canonicalKey = canonical.length > 0 ? canonical : pattern;
    if (!canonicalToOriginalPattern.has(canonicalKey)) {
      const normalizedValue =
        canonical.length > 0 && pattern.endsWith("/") ? `${canonical}/` : pattern;
      canonicalToOriginalPattern.set(canonicalKey, normalizedValue);
    }
  });

  return Array.from(canonicalToOriginalPattern.values())
    .map((pattern) => encodeURIComponent(pattern))
    .join(",");
}

export function updateSetting<K extends keyof CopilotSettings>(key: K, value: CopilotSettings[K]) {
  setSettings((cur) => ({ ...cur, [key]: value }));
}

export function updateAgentModeBackendFields<
  K extends keyof CopilotSettings["agentMode"]["backends"],
>(key: K, partial: Partial<NonNullable<CopilotSettings["agentMode"]["backends"][K]>>): void {
  setSettings((cur) => ({
    agentMode: {
      ...cur.agentMode,
      backends: {
        ...cur.agentMode.backends,
        [key]: { ...(cur.agentMode.backends?.[key] ?? {}), ...partial },
      },
    },
  }));
}

export function getSettings(): Readonly<CopilotSettings> {
  return settingsStore.get(settingsAtom);
}

// Session proof, not a credential: it is bound to `settings.userId`, which reset replaces, so a
// carried-over token could never verify again:
// https://github.com/logancyang/obsidian-copilot-preview/issues/259
const SESSION_PROOF_FIELD = "entitlementToken";

const TOP_LEVEL_CREDENTIAL_COMPANION_FIELDS = [
  "openAIOrgId",
] as const satisfies readonly (keyof CopilotSettings)[];

const TOP_LEVEL_CREDENTIAL_BUNDLE_FIELDS: readonly string[] = [
  ...TOP_LEVEL_SECRET_FIELDS.filter((field) => field !== SESSION_PROOF_FIELD),
  ...TOP_LEVEL_CREDENTIAL_COMPANION_FIELDS,
];

// Only `enableCors` is legitimately non-string; the string check stops a corrupted value from
// surviving reset and throwing at its consumer:
// https://github.com/logancyang/obsidian-copilot-preview/issues/259
function carriesConfiguration(field: string, value: unknown): boolean {
  if (field === "enableCors") return typeof value === "boolean";
  return typeof value === "string" && value.length > 0;
}

// Selection is by pointer truthiness, not `requiresApiKey`: Plus creates its provider with
// `requiresApiKey: false` and stores the license key via `setApiKey`:
// https://github.com/logancyang/obsidian-copilot-preview/issues/259
function preserveProvidersWithCredentials(
  providers: Record<string, Provider> | undefined
): Record<string, Provider> {
  const preserved = Object.entries(providers ?? {}).filter(
    ([, provider]) => !!provider?.apiKeyKeychainId
  );
  return preserved.length > 0 ? Object.fromEntries(preserved) : EMPTY_PROVIDERS;
}

function preserveConfiguredModelsForProviders(
  configuredModels: ConfiguredModel[] | undefined,
  preservedProviderIds: Set<string>
): ConfiguredModel[] {
  if (!Array.isArray(configuredModels) || configuredModels.length === 0) {
    return EMPTY_CONFIGURED_MODELS;
  }
  const preserved = configuredModels.filter((model) => preservedProviderIds.has(model.providerId));
  return preserved.length > 0 ? preserved : EMPTY_CONFIGURED_MODELS;
}

export function resetSettings(): void {
  const current = getSettings();
  const currentRecord = current as unknown as Record<string, unknown>;
  const preservedRootHistory = normalizeRootFolders([
    ...(Array.isArray(current.copilotRootHistory) ? current.copilotRootHistory : []),
    current.copilotFolder,
  ]);
  const preservedTopLevelSecrets: Record<string, unknown> = {};
  for (const field of TOP_LEVEL_CREDENTIAL_BUNDLE_FIELDS) {
    const value = currentRecord[field];
    if (carriesConfiguration(field, value)) {
      preservedTopLevelSecrets[field] = value;
    }
  }
  const preservedProviders = preserveProvidersWithCredentials(current.providers);
  const preservedProviderIds = new Set(Object.keys(preservedProviders));
  const resetValues = {
    ...DEFAULT_SETTINGS,
    ...preservedTopLevelSecrets,
    // Reason: reset is not a sign-out event. Flipping `isPaidUser` to the
    // default `false` reads as sign-out to the settings subscriber, whose
    // Plus reconcile tears down the preserved Plus provider, its models, and
    // its keychain entry (`plusSyncNeeded` → `unregisterPlusProvider`). Keep
    // the last server-confirmed paid state AND its original expiry bound until
    // the preserved license is revalidated — the expiry is tighten-only data
    // (`isEntitlementExpired`), so keeping it can only close the license UI
    // earlier, never hold it open; zeroing it would leave a tokenless
    // paid-Active display with no time bound while offline. The strict
    // `isPlusUser` flag is NOT kept: reset drops the signed entitlement
    // token, and the strict gate must never trust a bare boolean without
    // that proof — the next validation re-derives it.
    // https://github.com/logancyang/obsidian-copilot-preview/issues/259
    isPaidUser: current.isPaidUser,
    entitlementExpiresAt: current.entitlementExpiresAt,
    // Legacy rows stay: dropping one would strand its keychain entry with no `name|provider` identity to reattach it to.
    // https://github.com/logancyang/obsidian-copilot-preview/issues/259
    activeModels: current.activeModels ?? [],
    providers: preservedProviders,
    configuredModels: preserveConfiguredModelsForProviders(
      current.configuredModels,
      preservedProviderIds
    ),
    // Reset keeps the Plus provider and its models without re-syncing
    // (`plusSyncNeeded` stays false), so clearing this cache would leave those
    // models with no context window for the rest of the session.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/319
    copilotPlusCatalog: current.copilotPlusCatalog ?? EMPTY_COPILOT_PLUS_CATALOG,
    copilotRootHistory: preservedRootHistory,
    // Each connection's login lives in the keychain, so dropping the list would strand it.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/856
    connectors: current.connectors,
    // Each custom connector's values live in the keychain, so dropping the list would strand them.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/862
    customConnectors: current.customConnectors,
  };
  setSettings(resetValues);
}

export function subscribeToSettingsChange(
  callback: (prev: CopilotSettings, next: CopilotSettings) => void
): () => void {
  let previousValue = getSettings();

  return settingsStore.sub(settingsAtom, () => {
    const currentValue = getSettings();
    callback(previousValue, currentValue);
    previousValue = currentValue;
  });
}

export function useSettingsValue(): Readonly<CopilotSettings> {
  return useAtomValue(settingsAtom, {
    store: settingsStore,
  });
}

export function sanitizeSettings(settings: CopilotSettings): CopilotSettings {
  const settingsToSanitize = settings || DEFAULT_SETTINGS;
  const rawSettings = settingsToSanitize as unknown as Record<string, unknown>;
  const {
    enableSelfHostedSearch: legacyEnableSelfHostedSearch,
    enableMiyoSearch: legacyEnableMiyoSearch,
  } = rawSettings;

  if (!settingsToSanitize.userId) {
    settingsToSanitize.userId = uuidv4();
  }

  const sanitizedSettings: CopilotSettings = { ...settingsToSanitize };
  sanitizedSettings.lastShownStartupVersion ??= null;
  const sanitizedSettingsRecord = sanitizedSettings as unknown as Record<string, unknown>;
  delete sanitizedSettingsRecord.miyoRemoteVaultPath;
  delete sanitizedSettingsRecord.miyoVaultName;
  delete sanitizedSettingsRecord.enableMiyoSearch;
  // Amazon Bedrock is no longer a chat provider, so a stored key and region
  // would only be credentials for a service Copilot can no longer reach.
  // https://github.com/logancyang/obsidian-copilot/issues/2928
  delete sanitizedSettingsRecord.amazonBedrockApiKey;
  delete sanitizedSettingsRecord.amazonBedrockRegion;
  // Azure OpenAI is no longer a chat provider, so a stored key and its routing
  // fields would only address a service Copilot cannot reach.
  // https://github.com/logancyang/obsidian-copilot/issues/2932
  delete sanitizedSettingsRecord.azureOpenAIApiKey;
  delete sanitizedSettingsRecord.azureOpenAIApiInstanceName;
  delete sanitizedSettingsRecord.azureOpenAIApiDeploymentName;
  delete sanitizedSettingsRecord.azureOpenAIApiVersion;
  // Copilot no longer limits how long an answer may be, so a stored limit
  // would only cut off answers the model was willing to finish.
  // https://github.com/logancyang/obsidian-copilot-preview/issues/312
  delete sanitizedSettingsRecord.maxTokens;

  if (
    legacyEnableSelfHostedSearch !== undefined &&
    sanitizedSettings.enableSelfHostMode === undefined
  ) {
    sanitizedSettings.enableSelfHostMode = legacyEnableSelfHostedSearch as boolean;
  }

  if (legacyEnableMiyoSearch !== undefined && sanitizedSettings.enableMiyo === undefined) {
    sanitizedSettings.enableMiyo = legacyEnableMiyoSearch as boolean;
  }

  if (
    typeof sanitizedSettings.isPaidUser !== "boolean" &&
    typeof rawSettings.isPlusUser === "boolean"
  ) {
    sanitizedSettings.isPaidUser = rawSettings.isPlusUser;
  }

  const contextTurns = Number(settingsToSanitize.contextTurns);
  sanitizedSettings.contextTurns = isNaN(contextTurns)
    ? DEFAULT_SETTINGS.contextTurns
    : contextTurns;

  const lexicalSearchRamLimit = Number(settingsToSanitize.lexicalSearchRamLimit);
  if (isNaN(lexicalSearchRamLimit)) {
    sanitizedSettings.lexicalSearchRamLimit = DEFAULT_SETTINGS.lexicalSearchRamLimit;
  } else {
    sanitizedSettings.lexicalSearchRamLimit = Math.min(1000, Math.max(20, lexicalSearchRamLimit));
  }

  if (typeof sanitizedSettings.enableMiyo !== "boolean") {
    sanitizedSettings.enableMiyo = DEFAULT_SETTINGS.enableMiyo;
  }

  if (typeof sanitizedSettings.enableMiyoSearchSkill !== "boolean") {
    sanitizedSettings.enableMiyoSearchSkill = DEFAULT_SETTINGS.enableMiyoSearchSkill;
  }

  if (typeof sanitizedSettings.miyoSearchAll !== "boolean") {
    sanitizedSettings.miyoSearchAll = DEFAULT_SETTINGS.miyoSearchAll;
  }

  sanitizedSettings.miyoExtraSearchFolders = normalizeMiyoFolderNames(
    settingsToSanitize.miyoExtraSearchFolders
  );

  if (!Number.isInteger(sanitizedSettings.miyoSearchMaxResults)) {
    sanitizedSettings.miyoSearchMaxResults = DEFAULT_SETTINGS.miyoSearchMaxResults;
  }

  if (!Number.isInteger(sanitizedSettings.miyoSearchMaxVariants)) {
    sanitizedSettings.miyoSearchMaxVariants = DEFAULT_SETTINGS.miyoSearchMaxVariants;
  }

  if (typeof sanitizedSettings.relevantNotesLiveUpdate !== "boolean") {
    sanitizedSettings.relevantNotesLiveUpdate = DEFAULT_SETTINGS.relevantNotesLiveUpdate;
  }

  if (typeof sanitizedSettings.miyoServerUrl !== "string") {
    sanitizedSettings.miyoServerUrl = DEFAULT_SETTINGS.miyoServerUrl;
  }
  if (!["local", "remote"].includes(sanitizedSettings.miyoConnectionMode || "")) {
    sanitizedSettings.miyoConnectionMode = sanitizedSettings.miyoServerUrl.trim()
      ? "remote"
      : "local";
  }

  // Persisted Parallel and Exa choices must survive reload instead of silently
  // reverting to Firecrawl. https://github.com/Brevilabs/obsidian-copilot-private/issues/285
  const validSearchProviders = ["firecrawl", "perplexity", "parallel", "exa"] as const;
  if (!validSearchProviders.includes(sanitizedSettings.selfHostSearchProvider)) {
    sanitizedSettings.selfHostSearchProvider = DEFAULT_SETTINGS.selfHostSearchProvider;
  }

  if (typeof sanitizedSettings.enableMiyoDocumentProcessing !== "boolean") {
    sanitizedSettings.enableMiyoDocumentProcessing = DEFAULT_SETTINGS.enableMiyoDocumentProcessing;
  }

  if (typeof sanitizedSettings.passMarkdownImages !== "boolean") {
    sanitizedSettings.passMarkdownImages = DEFAULT_SETTINGS.passMarkdownImages;
  }

  if (typeof sanitizedSettings.enableInlineCitations !== "boolean") {
    sanitizedSettings.enableInlineCitations = DEFAULT_SETTINGS.enableInlineCitations;
  }

  if (typeof sanitizedSettings.enableCustomPromptTemplating !== "boolean") {
    sanitizedSettings.enableCustomPromptTemplating = DEFAULT_SETTINGS.enableCustomPromptTemplating;
  }

  if (!Array.isArray(sanitizedSettings.autonomousAgentEnabledToolIds)) {
    sanitizedSettings.autonomousAgentEnabledToolIds =
      DEFAULT_SETTINGS.autonomousAgentEnabledToolIds;
  }

  const toolIdRenames: Record<string, string> = {
    writeToFile: "writeFile",
    replaceInFile: "editFile",
  };
  sanitizedSettings.autonomousAgentEnabledToolIds =
    sanitizedSettings.autonomousAgentEnabledToolIds.map((id) => toolIdRenames[id] ?? id);

  if (
    !sanitizedSettings.memoryFolderName ||
    typeof sanitizedSettings.memoryFolderName !== "string"
  ) {
    sanitizedSettings.memoryFolderName = DEFAULT_SETTINGS.memoryFolderName;
  }

  if (typeof sanitizedSettings.enableRecentConversations !== "boolean") {
    sanitizedSettings.enableRecentConversations = DEFAULT_SETTINGS.enableRecentConversations;
  }

  if (typeof sanitizedSettings.enableSavedMemory !== "boolean") {
    sanitizedSettings.enableSavedMemory = DEFAULT_SETTINGS.enableSavedMemory;
  }

  const maxRecentConversations = Number(settingsToSanitize.maxRecentConversations);
  if (isNaN(maxRecentConversations) || maxRecentConversations < 10 || maxRecentConversations > 50) {
    sanitizedSettings.maxRecentConversations = DEFAULT_SETTINGS.maxRecentConversations;
  } else {
    sanitizedSettings.maxRecentConversations = maxRecentConversations;
  }

  if (typeof sanitizedSettings.autosaveChat !== "boolean") {
    sanitizedSettings.autosaveChat = DEFAULT_SETTINGS.autosaveChat;
  }

  // Settings saved before this switch existed must keep auto-attaching the active note. https://github.com/logancyang/obsidian-copilot/issues/3663
  if (typeof sanitizedSettings.autoAttachActiveNote !== "boolean") {
    sanitizedSettings.autoAttachActiveNote = DEFAULT_SETTINGS.autoAttachActiveNote;
  }

  const autoCompactThreshold = Number(settingsToSanitize.autoCompactThreshold);
  if (isNaN(autoCompactThreshold)) {
    sanitizedSettings.autoCompactThreshold = DEFAULT_SETTINGS.autoCompactThreshold;
  } else {
    sanitizedSettings.autoCompactThreshold = Math.min(
      1000000,
      Math.max(64000, autoCompactThreshold)
    );
  }

  if (typeof sanitizedSettings.quickCommandIncludeNoteContext !== "boolean") {
    sanitizedSettings.quickCommandIncludeNoteContext =
      DEFAULT_SETTINGS.quickCommandIncludeNoteContext;
  }

  if (
    settingsToSanitize.quickCommandModelKey !== undefined &&
    typeof settingsToSanitize.quickCommandModelKey !== "string"
  ) {
    sanitizedSettings.quickCommandModelKey = DEFAULT_SETTINGS.quickCommandModelKey;
  }

  if (typeof sanitizedSettings.autoAcceptEdits !== "boolean") {
    sanitizedSettings.autoAcceptEdits = DEFAULT_SETTINGS.autoAcceptEdits;
  }

  if (!Object.values(SEND_SHORTCUT).includes(sanitizedSettings.defaultSendShortcut)) {
    sanitizedSettings.defaultSendShortcut = DEFAULT_SETTINGS.defaultSendShortcut;
  }

  const copilotFolderValidation = validateCopilotFolder(
    typeof settingsToSanitize.copilotFolder === "string"
      ? toVisibleCopilotFolder(settingsToSanitize.copilotFolder)
      : ""
  );
  sanitizedSettings.copilotFolder = copilotFolderValidation.ok
    ? copilotFolderValidation.folder
    : DEFAULT_SETTINGS.copilotFolder;

  const rawRootHistory = Array.isArray(settingsToSanitize.copilotRootHistory)
    ? settingsToSanitize.copilotRootHistory
    : [];
  sanitizedSettings.copilotRootHistory = normalizeRootFolders([
    ...rawRootHistory,
    sanitizedSettings.copilotFolder,
  ]);

  if (typeof sanitizedSettings.upgradedToV8FromLegacy !== "boolean") {
    sanitizedSettings.upgradedToV8FromLegacy = DEFAULT_SETTINGS.upgradedToV8FromLegacy;
  }

  const saveFolder = (settingsToSanitize.defaultSaveFolder || "").trim();
  sanitizedSettings.defaultSaveFolder =
    saveFolder.length > 0 ? saveFolder : DEFAULT_SETTINGS.defaultSaveFolder;

  const promptsFolder = (settingsToSanitize.customPromptsFolder || "").trim();
  sanitizedSettings.customPromptsFolder =
    promptsFolder.length > 0 ? promptsFolder : DEFAULT_SETTINGS.customPromptsFolder;

  const projectsFolder = (settingsToSanitize.projectsFolder || "").trim();
  const hasTraversal =
    /(^|[/\\])\.\.[/\\]?/.test(projectsFolder) ||
    /^[a-zA-Z]:/.test(projectsFolder) ||
    /^[/\\]/.test(projectsFolder);
  sanitizedSettings.projectsFolder =
    projectsFolder.length > 0 && !hasTraversal ? projectsFolder : DEFAULT_SETTINGS.projectsFolder;

  if (
    !isSortStrategy(sanitizedSettings.chatHistorySortStrategy) ||
    sanitizedSettings.chatHistorySortStrategy === "manual"
  ) {
    sanitizedSettings.chatHistorySortStrategy = DEFAULT_SETTINGS.chatHistorySortStrategy;
  }

  // Fall back when a vault still holds a retired Quick Chat mode. Both Vault QA
  // and Projects were persisted here, and chain construction would otherwise
  // fail before the mode picker could render.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/286
  // https://github.com/logancyang/obsidian-copilot-preview/issues/310
  if (!Object.values(ChainType).includes(sanitizedSettings.defaultChainType)) {
    sanitizedSettings.defaultChainType = DEFAULT_SETTINGS.defaultChainType;
  }

  const userSystemPromptsFolder = (settingsToSanitize.userSystemPromptsFolder || "").trim();
  sanitizedSettings.userSystemPromptsFolder =
    userSystemPromptsFolder.length > 0
      ? userSystemPromptsFolder
      : DEFAULT_SETTINGS.userSystemPromptsFolder;

  sanitizedSettings.qaExclusions = sanitizeQaExclusions(settingsToSanitize.qaExclusions);

  sanitizedSettings.agentMode = sanitizeAgentMode(sanitizedSettings.agentMode);

  if (
    !sanitizedSettings.providers ||
    typeof sanitizedSettings.providers !== "object" ||
    Array.isArray(sanitizedSettings.providers)
  ) {
    sanitizedSettings.providers = EMPTY_PROVIDERS;
  }
  if (!Array.isArray(sanitizedSettings.configuredModels)) {
    sanitizedSettings.configuredModels = EMPTY_CONFIGURED_MODELS;
  }
  // Absent on every data.json written before the lineup was cached, and
  // arbitrary on a synced or hand-edited one. Consumers dereference `model.id`
  // straight out of this array, so one malformed entry would crash the pickers.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/319
  const cachedCatalog = sanitizedSettings.copilotPlusCatalog;
  const catalogIsUsable =
    !!cachedCatalog &&
    typeof cachedCatalog === "object" &&
    Array.isArray(cachedCatalog.models) &&
    Array.isArray(cachedCatalog.defaultEnabledIds) &&
    cachedCatalog.models.every(
      (model) =>
        !!model &&
        typeof model === "object" &&
        typeof model.id === "string" &&
        typeof model.displayName === "string"
    ) &&
    cachedCatalog.defaultEnabledIds.every((id) => typeof id === "string");
  if (!catalogIsUsable) {
    sanitizedSettings.copilotPlusCatalog = EMPTY_COPILOT_PLUS_CATALOG;
  }
  if (
    !sanitizedSettings.backends ||
    typeof sanitizedSettings.backends !== "object" ||
    Array.isArray(sanitizedSettings.backends)
  ) {
    sanitizedSettings.backends = EMPTY_BACKENDS;
  }
  // Absent on every data.json written before connectors, and arbitrary on a synced or hand-edited one.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/856
  const connectors = Array.isArray(sanitizedSettings.connectors)
    ? sanitizedSettings.connectors.filter(
        (connection) =>
          typeof connection?.id === "string" && typeof connection.serviceId === "string"
      )
    : [];
  sanitizedSettings.connectors = connectors.length > 0 ? connectors : EMPTY_CONNECTORS;
  // Absent on every data.json written before custom connectors, and arbitrary on a synced or hand-edited one.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/862
  const customConnectors = Array.isArray(sanitizedSettings.customConnectors)
    ? sanitizedSettings.customConnectors.filter(isCustomConnectorConfig)
    : [];
  sanitizedSettings.customConnectors =
    customConnectors.length > 0 ? customConnectors : EMPTY_CUSTOM_CONNECTORS;

  return sanitizedSettings;
}

function sanitizeAgentMode(raw: unknown): CopilotSettings["agentMode"] {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_SETTINGS.agentMode };
  }
  const r = raw as Record<string, unknown>;
  const byok =
    r.byok && typeof r.byok === "object"
      ? (r.byok as { anthropic?: string; openai?: string; google?: string })
      : {};
  const activeBackend =
    typeof r.activeBackend === "string"
      ? r.activeBackend
      : DEFAULT_SETTINGS.agentMode.activeBackend;

  const backendsRaw =
    r.backends && typeof r.backends === "object" ? (r.backends as Record<string, unknown>) : {};
  const existingOpencode = backendsRaw.opencode as Record<string, unknown> | undefined;
  const existingClaude = backendsRaw.claude as Record<string, unknown> | undefined;
  const existingCodex = backendsRaw.codex as Record<string, unknown> | undefined;

  const opencodeSlice = existingOpencode
    ? sanitizeOpencodeBackendSettings(existingOpencode)
    : undefined;
  const claudeSlice = existingClaude ? sanitizeClaudeBackendSettings(existingClaude) : undefined;
  const codexSlice = existingCodex ? sanitizeCodexBackendSettings(existingCodex) : undefined;

  const backends: CopilotSettings["agentMode"]["backends"] = {};
  if (opencodeSlice) backends.opencode = opencodeSlice;
  if (claudeSlice) backends.claude = claudeSlice;
  if (codexSlice) backends.codex = codexSlice;

  const deviceProfiles = sanitizeDeviceProfiles(r.deviceProfiles);

  const debugFullFrames =
    typeof r.debugFullFrames === "boolean"
      ? r.debugFullFrames
      : DEFAULT_SETTINGS.agentMode.debugFullFrames;

  const offerFeedbackCards =
    typeof r.offerFeedbackCards === "boolean"
      ? r.offerFeedbackCards
      : DEFAULT_SETTINGS.agentMode.offerFeedbackCards;

  const notificationSound =
    typeof r.notificationSound === "boolean"
      ? r.notificationSound
      : DEFAULT_SETTINGS.agentMode.notificationSound;

  // A sound dropped from the catalog would otherwise persist as a name nothing
  // can play, leaving the user silently unnotified.
  // https://github.com/logancyang/obsidian-copilot/issues/2987
  const notificationSoundId = isNotificationSoundId(r.notificationSoundId)
    ? r.notificationSoundId
    : DEFAULT_SETTINGS.agentMode.notificationSoundId;

  const claudeCliRaw =
    r.claudeCli && typeof r.claudeCli === "object"
      ? (r.claudeCli as Record<string, unknown>)
      : null;
  const claudeCliPath =
    claudeCliRaw && typeof claudeCliRaw.path === "string" ? claudeCliRaw.path : undefined;
  const claudeCli = claudeCliPath ? { path: claudeCliPath } : undefined;

  const skillsRaw =
    r.skills && typeof r.skills === "object" ? (r.skills as Record<string, unknown>) : null;
  const skillsFolderRaw = skillsRaw && typeof skillsRaw.folder === "string" ? skillsRaw.folder : "";
  const skillsValidation = validateSkillsFolder(skillsFolderRaw);
  const suppressMigrationConfirm =
    skillsRaw && typeof skillsRaw.suppressMigrationConfirm === "boolean"
      ? skillsRaw.suppressMigrationConfirm
      : undefined;
  const skills: CopilotSettings["agentMode"]["skills"] = {
    folder: skillsValidation.ok
      ? skillsValidation.folder
      : DEFAULT_SETTINGS.agentMode.skills.folder,
    ...(suppressMigrationConfirm !== undefined ? { suppressMigrationConfirm } : {}),
    ...(skillsRaw?.builtinPreferences !== undefined
      ? { builtinPreferences: sanitizeBuiltinPreferences(skillsRaw.builtinPreferences) }
      : {}),
  };

  return {
    byok,
    activeBackend,
    backends,
    debugFullFrames,
    offerFeedbackCards,
    notificationSound,
    notificationSoundId,
    skills,
    ...(typeof r.lastTeammate === "string" ? { lastTeammate: r.lastTeammate } : {}),
    ...(r.firstTeammateBannerDismissed === true ? { firstTeammateBannerDismissed: true } : {}),
    ...(claudeCli ? { claudeCli } : {}),
    ...(deviceProfiles ? { deviceProfiles } : {}),
  };
}

type BuiltinPreferences = NonNullable<CopilotSettings["agentMode"]["skills"]["builtinPreferences"]>;
const EMPTY_BUILTIN_PREFERENCES: BuiltinPreferences = Object.freeze({});

export function sanitizeBuiltinPreferences(raw: unknown): BuiltinPreferences {
  // Defaults need no records; removed skills must not leave stale settings behind.
  // https://github.com/logancyang/obsidian-copilot/issues/3022
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return EMPTY_BUILTIN_PREFERENCES;
  }
  const preferences: BuiltinPreferences = {};
  for (const { name } of BUILTIN_SKILLS) {
    const value = (raw as Record<string, unknown>)[name];
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const pref = value as Record<string, unknown>;
    // Keep opt-outs for agents absent on this device so sync cannot re-enable them.
    // https://github.com/logancyang/obsidian-copilot/issues/3022
    const disabledAgents = Array.isArray(pref.disabledAgents)
      ? pref.disabledAgents.filter((agent): agent is string => typeof agent === "string")
      : [];
    if (pref.disabled === true || disabledAgents.length > 0) {
      preferences[name] = {
        ...(pref.disabled === true ? { disabled: true } : {}),
        ...(disabledAgents.length > 0 ? { disabledAgents } : {}),
      };
    }
  }
  return Object.keys(preferences).length > 0 ? preferences : EMPTY_BUILTIN_PREFERENCES;
}

const WINDOWS_RESERVED_NAME_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

// eslint-disable-next-line no-control-regex -- settings paths must reject embedded control bytes
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

function validateSkillsFolder(
  value: string
): { ok: true; folder: string } | { ok: false; reason: string } {
  if (typeof value !== "string" || value.trim().length === 0) {
    return { ok: true, folder: DEFAULT_SKILLS_FOLDER };
  }

  let cleaned = value.trim().replace(/\\/g, "/");

  while (cleaned.startsWith("./")) {
    cleaned = cleaned.slice(2);
  }
  if (cleaned.startsWith("/")) {
    cleaned = cleaned.replace(/^\/+/, "");
  }
  cleaned = cleaned.replace(/\/+$/, "");

  if (cleaned.length === 0) {
    return { ok: true, folder: DEFAULT_SKILLS_FOLDER };
  }

  const segments = cleaned.split("/");
  for (const segment of segments) {
    if (segment.length === 0) {
      return { ok: false, reason: "Folder path cannot contain empty segments (//)." };
    }
    if (segment === "..") {
      return { ok: false, reason: 'Folder path cannot contain ".." segments.' };
    }
    if (segment === ".") {
      return { ok: false, reason: 'Folder path cannot contain "." segments.' };
    }
    if (CONTROL_CHAR_RE.test(segment)) {
      return { ok: false, reason: "Folder path contains illegal control characters." };
    }
    if (/[<>:"|?*]/.test(segment)) {
      return {
        ok: false,
        reason: 'Folder path contains characters not allowed in folder names (< > : " | ? *).',
      };
    }
  }

  return { ok: true, folder: cleaned };
}

export function toVisibleCopilotFolder(folder: string): string {
  return folder.trim().replace(/(^|[\\/])\.+/g, "$1");
}

export function validateCopilotFolder(
  value: string,
  configDir?: string
): { ok: true; folder: string } | { ok: false; reason: string } {
  if (typeof value !== "string" || value.trim().length === 0) {
    return { ok: false, reason: "Folder name cannot be empty." };
  }
  const trimmed = value.trim();
  if (/^[/\\]/.test(trimmed) || /^[a-zA-Z]:/.test(trimmed)) {
    return { ok: false, reason: "Folder path must be relative to the vault root." };
  }
  const cleaned = trimmed.replace(/\\/g, "/").replace(/\/+$/, "");
  if (cleaned.length === 0) {
    return { ok: false, reason: "Folder name cannot be empty." };
  }
  const normalizedConfigDir = configDir
    ?.trim()
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();
  const cleanedLower = cleaned.toLowerCase();
  if (
    normalizedConfigDir &&
    (cleanedLower === normalizedConfigDir ||
      cleanedLower.startsWith(`${normalizedConfigDir}/`) ||
      normalizedConfigDir.startsWith(`${cleanedLower}/`))
  ) {
    return {
      ok: false,
      reason: "Folder path cannot use the Obsidian config folder.",
    };
  }
  for (const segment of cleaned.split("/")) {
    if (segment.length === 0) {
      return { ok: false, reason: "Folder path cannot contain empty segments (//)." };
    }
    if (segment === "..") {
      return { ok: false, reason: 'Folder path cannot contain ".." segments.' };
    }
    // Obsidian does not index dot folders, so every Copilot feature must see a visible root.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/712
    if (segment.startsWith(".")) {
      return { ok: false, reason: "Folder names cannot start with a dot." };
    }
    if (CONTROL_CHAR_RE.test(segment)) {
      return { ok: false, reason: "Folder path contains illegal control characters." };
    }
    if (/[<>:"|?*]/.test(segment)) {
      return {
        ok: false,
        reason: 'Folder path contains characters not allowed in folder names (< > : " | ? *).',
      };
    }
    if (/[. ]$/.test(segment)) {
      return { ok: false, reason: "Folder names cannot end with a dot or space." };
    }
    if (WINDOWS_RESERVED_NAME_RE.test(segment)) {
      return { ok: false, reason: `"${segment}" is a name reserved by Windows.` };
    }
  }
  return { ok: true, folder: cleaned };
}

function nonEmptyString(v: unknown): string | undefined {
  return typeof v === "string" && v ? v : undefined;
}

function sanitizeDefaultModel(raw: unknown): ModelSelection | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const baseModelId = typeof r.baseModelId === "string" && r.baseModelId ? r.baseModelId : null;
  if (!baseModelId) return undefined;
  const effort = typeof r.effort === "string" && r.effort ? r.effort : null;
  return { baseModelId, effort };
}

const COPILOT_MODES: readonly CopilotMode[] = ["default", "plan", "auto"];
function sanitizeDefaultMode(raw: unknown): CopilotMode | undefined {
  return typeof raw === "string" && (COPILOT_MODES as readonly string[]).includes(raw)
    ? (raw as CopilotMode)
    : undefined;
}

export const ENV_VAR_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function sanitizeEnvOverrides(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof k !== "string") continue;
    if (!ENV_VAR_NAME_RE.test(k)) continue;
    if (typeof v !== "string") continue;
    if (CONTROL_CHAR_RE.test(v)) continue;
    out[k] = v;
    if (Object.keys(out).length >= 64) break;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const CLAUDE_AUTO_MODE_PERMISSIONS: readonly ClaudeAutoModePermission[] = [
  "acceptEdits",
  "auto",
  "bypassPermissions",
];
function sanitizeClaudeAutoModePermission(raw: unknown): ClaudeAutoModePermission | undefined {
  return typeof raw === "string" &&
    (CLAUDE_AUTO_MODE_PERMISSIONS as readonly string[]).includes(raw)
    ? (raw as ClaudeAutoModePermission)
    : undefined;
}

function sanitizeClaudeBackendSettings(raw: unknown): ClaudeBackendSettings {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  return {
    defaultModel: sanitizeDefaultModel(r.defaultModel),
    defaultMode: sanitizeDefaultMode(r.defaultMode),
    autoModePermission: sanitizeClaudeAutoModePermission(r.autoModePermission),
    enableThinking: typeof r.enableThinking === "boolean" ? r.enableThinking : undefined,
    enableChrome: typeof r.enableChrome === "boolean" ? r.enableChrome : undefined,
    autoMemory: typeof r.autoMemory === "boolean" ? r.autoMemory : undefined,
    envOverrides: sanitizeEnvOverrides(r.envOverrides),
  };
}

function sanitizeCodexBackendSettings(raw: unknown): CodexBackendSettings {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const binaryPath = nonEmptyString(r.binaryPath);
  const rawSource = r.binarySource;
  return {
    binaryPath,
    binaryVersion: binaryPath ? nonEmptyString(r.binaryVersion) : undefined,
    // Never take ownership of an existing or cross-device path.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/368
    binarySource: binaryPath
      ? rawSource === "managed" || rawSource === "custom"
        ? rawSource
        : "custom"
      : undefined,
    defaultModel: sanitizeDefaultModel(r.defaultModel),
    defaultMode: sanitizeDefaultMode(r.defaultMode),
    envOverrides: sanitizeEnvOverrides(r.envOverrides),
  };
}

function sanitizeOpencodeBackendSettings(raw: unknown): OpencodeBackendSettings {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const binaryPath = nonEmptyString(r.binaryPath);
  const binaryVersion = nonEmptyString(r.binaryVersion);
  const rawSource = r.binarySource;
  let binarySource: "managed" | "custom" | undefined;
  if (rawSource === "managed" || rawSource === "custom") {
    binarySource = binaryPath ? rawSource : undefined;
  } else {
    binarySource = binaryPath ? "managed" : undefined;
  }
  return {
    binaryPath,
    binaryVersion,
    binarySource,
    defaultModel: sanitizeDefaultModel(r.defaultModel),
    defaultMode: sanitizeDefaultMode(r.defaultMode),
    probeSessionId: nonEmptyString(r.probeSessionId),
    envOverrides: sanitizeEnvOverrides(r.envOverrides),
  };
}

function sanitizeDeviceAgentProfile(raw: unknown): DeviceAgentProfile | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const out: DeviceAgentProfile = {};

  const claudeCliPath = nonEmptyString(r.claudeCliPath);
  if (claudeCliPath) out.claudeCliPath = claudeCliPath;

  const codexRaw =
    r.codex && typeof r.codex === "object" ? (r.codex as Record<string, unknown>) : null;
  if (codexRaw) {
    const codex: NonNullable<DeviceAgentProfile["codex"]> = {};
    const binaryPath = nonEmptyString(codexRaw.binaryPath);
    if (binaryPath) codex.binaryPath = binaryPath;
    const binaryVersion = binaryPath ? nonEmptyString(codexRaw.binaryVersion) : undefined;
    if (binaryVersion) codex.binaryVersion = binaryVersion;
    const rawSource = codexRaw.binarySource;
    if (binaryPath) {
      codex.binarySource = rawSource === "managed" || rawSource === "custom" ? rawSource : "custom";
    }
    const envOverrides = sanitizeEnvOverrides(codexRaw.envOverrides);
    if (envOverrides) codex.envOverrides = envOverrides;
    if (Object.keys(codex).length > 0) out.codex = codex;
  }

  const opencodeRaw =
    r.opencode && typeof r.opencode === "object" ? (r.opencode as Record<string, unknown>) : null;
  if (opencodeRaw) {
    const opencode: NonNullable<DeviceAgentProfile["opencode"]> = {};
    const binaryPath = nonEmptyString(opencodeRaw.binaryPath);
    if (binaryPath) opencode.binaryPath = binaryPath;
    const binaryVersion = nonEmptyString(opencodeRaw.binaryVersion);
    if (binaryVersion) opencode.binaryVersion = binaryVersion;
    if (binaryPath) {
      const rawSource = opencodeRaw.binarySource;
      opencode.binarySource = rawSource === "custom" ? "custom" : "managed";
    }
    const probeSessionId = nonEmptyString(opencodeRaw.probeSessionId);
    if (probeSessionId) opencode.probeSessionId = probeSessionId;
    const envOverrides = sanitizeEnvOverrides(opencodeRaw.envOverrides);
    if (envOverrides) opencode.envOverrides = envOverrides;
    if (Object.keys(opencode).length > 0) out.opencode = opencode;
  }

  const claudeRaw =
    r.claude && typeof r.claude === "object" ? (r.claude as Record<string, unknown>) : null;
  if (claudeRaw) {
    const envOverrides = sanitizeEnvOverrides(claudeRaw.envOverrides);
    if (envOverrides) out.claude = { envOverrides };
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeDeviceProfiles(raw: unknown): Record<string, DeviceAgentProfile> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, DeviceAgentProfile> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof key !== "string" || key.length === 0) continue;
    const profile = sanitizeDeviceAgentProfile(value);
    if (profile) out[key] = profile;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
