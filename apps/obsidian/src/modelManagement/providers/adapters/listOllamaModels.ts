import { fetchWithListModelsTimeout, type ListModelsResult } from "./listModelsHttp";
import {
  listOpenAICompatibleModels,
  type ListOpenAICompatibleModelsOptions,
} from "./listOpenAICompatibleModels";

const NUM_CTX_LINE = /^num_ctx\s+(\d+)\s*$/m;
const CONTEXT_LENGTH_SUFFIX = ".context_length";

interface OllamaShowResponse {
  parameters?: unknown;
  model_info?: unknown;
}

// Ollama's /v1/models reports no context window, so its native /api/show supplies each model's.
// https://github.com/logancyang/obsidian-copilot/issues/4710
export async function listOllamaModels(
  baseUrl: string,
  opts: ListOpenAICompatibleModelsOptions = {}
): Promise<ListModelsResult> {
  const listed = await listOpenAICompatibleModels(baseUrl, opts);
  if (!listed.ok) return listed;

  const serverRoot = baseUrl.trim().replace(/\/$/, "").replace(/\/v1$/, "");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.apiKey) headers["Authorization"] = `Bearer ${opts.apiKey}`;

  const contextWindows: Record<string, number> = { ...listed.contextWindows };
  const unknownIds = listed.modelIds.filter((id) => contextWindows[id] === undefined);
  await Promise.all(
    unknownIds.map(async (id) => {
      const context = await fetchContextWindow(serverRoot, id, headers, opts.timeoutMs);
      if (context !== undefined) contextWindows[id] = context;
    })
  );
  return Object.keys(contextWindows).length > 0 ? { ...listed, contextWindows } : listed;
}

// An explicit num_ctx is what the model runs with; otherwise its trained context_length is the
// ceiling Ollama never exceeds, which is still closer than the 200k fallback.
// https://github.com/logancyang/obsidian-copilot/issues/4710
async function fetchContextWindow(
  serverRoot: string,
  model: string,
  headers: Record<string, string>,
  timeoutMs?: number
): Promise<number | undefined> {
  try {
    const response = await fetchWithListModelsTimeout(
      `${serverRoot}/api/show`,
      { method: "POST", headers, body: JSON.stringify({ model }) },
      timeoutMs
    );
    if (response.status !== 200) return undefined;
    const show = (await response.json()) as OllamaShowResponse | null;
    return parseNumCtx(show?.parameters) ?? findTrainedContextLength(show?.model_info);
  } catch {
    return undefined;
  }
}

function parseNumCtx(parameters: unknown): number | undefined {
  if (typeof parameters !== "string") return undefined;
  const match = NUM_CTX_LINE.exec(parameters);
  return match ? positiveInteger(Number(match[1])) : undefined;
}

function findTrainedContextLength(modelInfo: unknown): number | undefined {
  if (!modelInfo || typeof modelInfo !== "object") return undefined;
  const entry = Object.entries(modelInfo).find(([key]) => key.endsWith(CONTEXT_LENGTH_SUFFIX));
  return entry ? positiveInteger(entry[1]) : undefined;
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}
