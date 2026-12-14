import type { ModelInfo, ProviderType } from "./catalog";

export type AgentType = "opencode" | "claude" | "codex";

export type BackendType = AgentType | "chat";

export type ProviderOrigin =
  | {
      kind: "byok";
      catalogProviderId?: string;
      // The built-in template the provider was created from, so model listing can use its native API.
      // https://github.com/logancyang/obsidian-copilot/issues/4710
      templateId?: string;
    }
  | { kind: "agent"; agentType: AgentType }
  | { kind: "copilot-plus" };

export interface Provider {
  providerId: string;
  providerType: ProviderType;
  displayName: string;
  baseUrl?: string;
  enableCors?: boolean;
  apiKeyKeychainId?: string | null;
  requiresApiKey?: boolean;
  extras?: Record<string, unknown>;
  origin: ProviderOrigin;
  addedAt: number;
}

export interface ConfiguredModel {
  configuredModelId: string;
  providerId: string;
  info: ModelInfo;
  configuredAt: number;
}

export interface BackendConfig {
  enabledModels: string[];
}

export type CopilotPlusModelChoices = Partial<Record<BackendType, Record<string, boolean>>>;

export interface PersistedCopilotPlusCatalog {
  models: ModelInfo[];
  defaultEnabledIds: string[];
}
