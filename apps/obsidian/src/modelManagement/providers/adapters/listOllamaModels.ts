import { fetchWithListModelsTimeout, type ListModelsResult } from "./listModelsHttp";
import {
  listOpenAICompatibleModels,
  type ListOpenAICompatibleModelsOptions,
} from "./listOpenAICompatibleModels";

export const OLLAMA_TEMPLATE_ID = "ollama";

const NUM_CTX_LINE = /^num_ctx\s+(\d+)\s*$/m;
const CONTEXT_LENGTH_SUFFIX = ".context_length";

// Ollama's /v1/models reports no context window, so its native /api/show supplies each model's.
// https://github.com/logancyang/obsidian-copilot/issues/4710
export async function listOllamaModels(
  baseUrl: string,
  opts: ListOpenAICompatibleModelsOptions = {}
): Promise<ListModelsResult> {
  const listed = await listOpenAICompatibleModels(baseUrl, opts);
  if (!listed.ok) return listed;

  const missing = listed.modelIds.filter((id) => listed.contextWindows?.[id] === undefined);
  if (missing.length === 0) return listed;

  const root = baseUrl.trim().replace(/\/$/, "").replace(/\/v1$/, "");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.apiKey) headers["Authorization"] = `Bearer ${opts.apiKey}`;

  const found = await Promise.all(
    missing.map(
      async (id) => [id, await showContextWindow(root, id, headers, opts.timeoutMs)] as const
    )
  );
  const contextWindows: Record<string, number> = { ...listed.contextWindows };
  for (const [id, context] of found) {
    if (context !== undefined) contextWindows[id] = context;
  }
  return Object.keys(contextWindows).length > 0 ? { ...listed, contextWindows } : listed;
}

// An explicit num_ctx is what the model runs with; otherwise its trained context_length is the
// ceiling Ollama never exceeds, which is still closer than the 200k fallback.
// https://github.com/logancyang/obsidian-copilot/issues/4710
async function showContextWindow(
  root: string,
  model: string,
  headers: Record<string, string>,
  timeoutMs?: number
): Promise<number | undefined> {
  try {
    const response = await fetchWithListModelsTimeout(
      `${root}/api/show`,
      { method: "POST", headers, body: JSON.stringify({ model }) },
      timeoutMs
    );
    if (response.status !== 200) return undefined;
    const payload = (await response.json()) as {
      parameters?: unknown;
      model_info?: unknown;
    } | null;
    return numCtx(payload?.parameters) ?? trainedContextLength(payload?.model_info);
  } catch {
    return undefined;
  }
}

function numCtx(parameters: unknown): number | undefined {
  if (typeof parameters !== "string") return undefined;
  const match = NUM_CTX_LINE.exec(parameters);
  return match ? positiveInteger(Number(match[1])) : undefined;
}

function trainedContextLength(modelInfo: unknown): number | undefined {
  if (!modelInfo || typeof modelInfo !== "object") return undefined;
  for (const [key, value] of Object.entries(modelInfo)) {
    if (key.endsWith(CONTEXT_LENGTH_SUFFIX)) return positiveInteger(value);
  }
  return undefined;
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}
