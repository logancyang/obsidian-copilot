import { OLLAMA_TEMPLATE_ID } from "@/modelManagement/catalog/builtinDefinitions";
import type { ProviderType } from "@/modelManagement/types/catalog";
import { listAnthropicModels } from "./listAnthropicModels";
import { listGoogleModels } from "./listGoogleModels";
import type { ListModelsResult } from "./listOpenAICompatibleModels";
import { listOllamaModels } from "./listOllamaModels";
import { listOpenAICompatibleModels } from "./listOpenAICompatibleModels";

export interface ListProviderModelsOptions {
  apiKey?: string | null;
  extras?: Record<string, unknown>;
  timeoutMs?: number;
  templateId?: string;
  savedModelIds?: readonly string[];
}

export async function listProviderModels(
  providerType: ProviderType,
  baseUrl: string,
  opts: ListProviderModelsOptions = {}
): Promise<ListModelsResult> {
  switch (providerType) {
    case "openai-compatible": {
      const openAIOrgId =
        typeof opts.extras?.openAIOrgId === "string" ? opts.extras.openAIOrgId : undefined;
      // Only Ollama-template providers query Ollama's native API, so other hosts never get the extra request.
      // https://github.com/logancyang/obsidian-copilot/issues/4710
      const listOptions = { apiKey: opts.apiKey, openAIOrgId, timeoutMs: opts.timeoutMs };
      return opts.templateId === OLLAMA_TEMPLATE_ID
        ? listOllamaModels(baseUrl, { ...listOptions, savedModelIds: opts.savedModelIds })
        : listOpenAICompatibleModels(baseUrl, listOptions);
    }
    case "anthropic":
      return listAnthropicModels(baseUrl, { apiKey: opts.apiKey, timeoutMs: opts.timeoutMs });
    case "google":
      return listGoogleModels(baseUrl, { apiKey: opts.apiKey, timeoutMs: opts.timeoutMs });
  }
}
