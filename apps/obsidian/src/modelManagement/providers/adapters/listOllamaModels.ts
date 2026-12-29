import { fetchWithListModelsTimeout, type ListModelsResult } from "./listModelsHttp";
import {
  listOpenAICompatibleModels,
  type ListOpenAICompatibleModelsOptions,
} from "./listOpenAICompatibleModels";

const NUM_CTX_LINE = /^num_ctx\s+(\d+)\s*$/m;
const CONTEXT_LENGTH_SUFFIX = ".context_length";

interface OllamaShowResponse {
  modified_at?: unknown;
  parameters?: unknown;
  model_info?: unknown;
}

interface OllamaTagsResponse {
  models?: unknown;
}

interface ListOllamaModelsOptions extends ListOpenAICompatibleModelsOptions {
  savedModelIds?: readonly string[];
}

export interface FoundOllamaModel {
  id: string;
  contextWindow?: number;
}

// Ollama's /v1/models reports no context window, so its native /api/show supplies each model's.
// https://github.com/logancyang/obsidian-copilot/issues/4710
export async function listOllamaModels(
  baseUrl: string,
  opts: ListOllamaModelsOptions = {}
): Promise<ListModelsResult> {
  const listed = await listOpenAICompatibleModels(baseUrl, opts);
  if (!listed.ok) return listed;

  // Ollama also runs models under names it does not list, such as one saved without its tag.
  // https://github.com/logancyang/obsidian-copilot/issues/4980
  const ids = new Set([...listed.modelIds, ...(opts.savedModelIds ?? [])]);
  const contextWindows: Record<string, number> = {};
  await Promise.all(
    [...ids].map(async (id) => {
      const show = await requestOllama<OllamaShowResponse>(baseUrl, opts, "/api/show", id);
      const context = readContextWindow(show.body);
      if (context !== undefined) contextWindows[id] = context;
    })
  );
  return Object.keys(contextWindows).length > 0 ? { ...listed, contextWindows } : listed;
}

// Ollama accepts many spellings of one model (no tag, other letter case, a registry path), so it
// decides which model a typed name means. Its modified_at is the only value /api/show shares with
// the list, and it is kept per name. https://github.com/logancyang/obsidian-copilot/issues/4980
export async function findOllamaModel(
  typedName: string,
  baseUrl: string,
  opts: ListOpenAICompatibleModelsOptions = {}
): Promise<FoundOllamaModel | null> {
  const [show, tags] = await Promise.all([
    requestOllama<OllamaShowResponse>(baseUrl, opts, "/api/show", typedName),
    requestOllama<OllamaTagsResponse>(baseUrl, opts, "/api/tags"),
  ]);
  const listed = Array.isArray(tags.body?.models)
    ? (tags.body.models as { name: string; modified_at: string }[])
    : undefined;
  // Ollama answers 404 for a model it does not have and 400 for a name no model can have.
  // https://github.com/logancyang/obsidian-copilot/issues/4980
  if (listed && (show.status === 404 || show.status === 400)) return null;
  const matches = listed?.filter((model) => model.modified_at === show.body?.modified_at) ?? [];
  return {
    id: matches.length === 1 ? matches[0].name : typedName,
    contextWindow: readContextWindow(show.body),
  };
}

async function requestOllama<T>(
  baseUrl: string,
  opts: ListOpenAICompatibleModelsOptions,
  path: string,
  model?: string
): Promise<{ status?: number; body?: T | null }> {
  const serverRoot = baseUrl.trim().replace(/\/$/, "").replace(/\/v1$/, "");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.apiKey) headers["Authorization"] = `Bearer ${opts.apiKey}`;
  try {
    const response = await fetchWithListModelsTimeout(
      `${serverRoot}${path}`,
      model === undefined
        ? { method: "GET", headers }
        : { method: "POST", headers, body: JSON.stringify({ model }) },
      opts.timeoutMs
    );
    if (response.status !== 200) return { status: response.status };
    return { status: 200, body: (await response.json()) as T | null };
  } catch {
    return {};
  }
}

// An explicit num_ctx is what the model runs with; otherwise its trained context_length is the
// ceiling Ollama never exceeds, which is still closer than the 200k fallback.
// https://github.com/logancyang/obsidian-copilot/issues/4710
function readContextWindow(show: OllamaShowResponse | null | undefined): number | undefined {
  return parseNumCtx(show?.parameters) ?? findTrainedContextLength(show?.model_info);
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
