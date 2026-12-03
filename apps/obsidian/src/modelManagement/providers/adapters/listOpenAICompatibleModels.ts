import {
  fetchWithListModelsTimeout,
  parseModelListResponse,
  type ListModelsResponseResult,
  type ListModelsResult,
} from "./listModelsHttp";

export type { ListModelsResult } from "./listModelsHttp";

export interface ListOpenAICompatibleModelsOptions {
  apiKey?: string | null;
  openAIOrgId?: string;
  timeoutMs?: number;
}

export async function listOpenAICompatibleModels(
  baseUrl: string,
  opts: ListOpenAICompatibleModelsOptions = {}
): Promise<ListModelsResult> {
  const trimmed = baseUrl.trim();
  if (!trimmed) {
    return { ok: false, message: "Enter a base URL before fetching models." };
  }
  const base = trimmed.replace(/\/$/, "");

  const headers: Record<string, string> = {};
  if (opts.apiKey) headers["Authorization"] = `Bearer ${opts.apiKey}`;
  if (opts.openAIOrgId) headers["OpenAI-Organization"] = opts.openAIOrgId;

  const result = await attempt(base, headers, opts.timeoutMs);
  if (result.ok) return withOllamaContextWindows(base, result, headers, opts.timeoutMs);

  const looksLikeMissingV1 = result.status === 404 && !/\/v1(\/|$)/.test(base);
  const message = looksLikeMissingV1
    ? `${result.message} If your endpoint serves the OpenAI API under /v1, add it to the base URL.`
    : result.message;
  return { ok: false, message };
}

type ListedModels = Extract<ListModelsResult, { ok: true }>;

const OLLAMA_NUM_CTX_LINE = /^num_ctx\s+(\d+)\s*$/m;

// Ollama's /v1/models reports no context window, so its native /api/show supplies the num_ctx each model runs with.
// https://github.com/logancyang/obsidian-copilot/issues/4710
async function withOllamaContextWindows(
  base: string,
  listed: ListedModels,
  headers: Record<string, string>,
  timeoutMs?: number
): Promise<ListedModels> {
  const missing = listed.modelIds.filter((id) => listed.contextWindows?.[id] === undefined);
  const root = base.replace(/\/v1$/, "");
  if (missing.length === 0 || root === base) return listed;
  if (!(await isOllamaServer(root, headers, timeoutMs))) return listed;

  const found = await Promise.all(
    missing.map(async (id) => [id, await ollamaNumCtx(root, id, headers, timeoutMs)] as const)
  );
  const contextWindows: Record<string, number> = { ...listed.contextWindows };
  for (const [id, context] of found) {
    if (context !== undefined) contextWindows[id] = context;
  }
  return Object.keys(contextWindows).length > 0 ? { ...listed, contextWindows } : listed;
}

// The probes reuse the /v1/models auth headers so Ollama behind an authenticating proxy is still detected.
// https://github.com/logancyang/obsidian-copilot/issues/4710
async function isOllamaServer(
  root: string,
  headers: Record<string, string>,
  timeoutMs?: number
): Promise<boolean> {
  try {
    const response = await fetchWithListModelsTimeout(
      `${root}/api/version`,
      { method: "GET", headers },
      timeoutMs
    );
    if (response.status !== 200) return false;
    const payload = (await response.json()) as Record<string, unknown> | null;
    return typeof payload?.version === "string";
  } catch {
    return false;
  }
}

// Only an explicit num_ctx is trusted: the trained context_length overstates what Ollama serves by default.
// https://github.com/logancyang/obsidian-copilot/issues/4710
async function ollamaNumCtx(
  root: string,
  model: string,
  headers: Record<string, string>,
  timeoutMs?: number
): Promise<number | undefined> {
  try {
    const response = await fetchWithListModelsTimeout(
      `${root}/api/show`,
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ model }),
      },
      timeoutMs
    );
    if (response.status !== 200) return undefined;
    const payload = (await response.json()) as { parameters?: unknown } | null;
    if (typeof payload?.parameters !== "string") return undefined;
    const match = OLLAMA_NUM_CTX_LINE.exec(payload.parameters);
    const context = match ? Number(match[1]) : NaN;
    return Number.isInteger(context) && context > 0 ? context : undefined;
  } catch {
    return undefined;
  }
}

async function attempt(
  base: string,
  headers: Record<string, string>,
  timeoutMs?: number
): Promise<ListModelsResponseResult> {
  try {
    const response = await fetchWithListModelsTimeout(
      `${base}/models`,
      { method: "GET", headers },
      timeoutMs
    );
    // Self-hosted endpoints report the context they serve, which OpenCode otherwise defaults to 200k.
    // https://github.com/logancyang/obsidian-copilot/issues/3840
    return await parseModelListResponse(response, {
      listKey: "data",
      idKey: "id",
      contextKeys: ["max_model_len", "context_length", "context_window", "max_context_length"],
    });
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}
