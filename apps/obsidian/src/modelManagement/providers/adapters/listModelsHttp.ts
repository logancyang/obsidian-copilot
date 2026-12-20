import { safeFetchNoThrow } from "@/utils";

const DEFAULT_TIMEOUT_MS = 8000;
const MAX_BODY_CHARS = 200;

export interface ListedModels {
  ok: true;
  modelIds: string[];
  contextWindows?: Record<string, number>;
  inputModalities?: Record<string, string[]>;
}

export type ListModelsResult = ListedModels | { ok: false; message: string };

export type ListModelsResponseResult =
  | ListedModels
  | { ok: false; message: string; status?: number };

interface ModelListWireShape {
  listKey: "data" | "models";
  idKey: "id" | "name";
  normalizeId?: (id: string) => string;
  contextKeys?: readonly string[];
}

export class ListModelsTimeoutError extends Error {
  override readonly name = "ListModelsTimeoutError";
}

export async function fetchWithListModelsTimeout(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string },
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  let timer: number | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = window.setTimeout(
      () => reject(new ListModelsTimeoutError(`Timed out after ${timeoutMs}ms`)),
      timeoutMs
    );
  });
  try {
    return await Promise.race([safeFetchNoThrow(url, init), timeoutPromise]);
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

export async function readBodySnippet(response: Response): Promise<string> {
  try {
    const body = (await response.text()).trim();
    return body.length > MAX_BODY_CHARS ? `${body.slice(0, MAX_BODY_CHARS)}…` : body;
  } catch {
    return "";
  }
}

export async function parseModelListResponse(
  response: Response,
  shape: ModelListWireShape
): Promise<ListModelsResponseResult> {
  const { status } = response;
  if (status === 401 || status === 403) {
    return { ok: false, message: "Authentication failed — check your API key.", status };
  }
  if (status < 200 || status >= 300) {
    const snippet = await readBodySnippet(response);
    return {
      ok: false,
      message: snippet ? `HTTP ${status}: ${snippet}` : `HTTP ${status}`,
      status,
    };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { ok: false, message: "Endpoint returned an unreadable response.", status };
  }

  const list = (payload as Record<string, unknown> | null)?.[shape.listKey];
  if (!Array.isArray(list)) {
    return { ok: false, message: "Endpoint did not return a model list.", status };
  }

  const seen = new Set<string>();
  const modelIds: string[] = [];
  const contextWindows: Record<string, number> = {};
  const inputModalities: Record<string, string[]> = {};
  for (const entry of list) {
    const fields = entry as Record<string, unknown> | null;
    const rawId = fields?.[shape.idKey];
    if (typeof rawId !== "string") continue;
    const trimmedId = rawId.trim();
    const id = shape.normalizeId?.(trimmedId) ?? trimmedId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    modelIds.push(id);
    const context = shape.contextKeys?.map((key) => fields?.[key]).find(Number.isInteger);
    if (typeof context === "number") contextWindows[id] = context;
    const input = reportedInputModalities(fields?.architecture);
    if (input) inputModalities[id] = input;
  }
  return {
    ok: true,
    modelIds,
    ...(Object.keys(contextWindows).length > 0 ? { contextWindows } : {}),
    ...(Object.keys(inputModalities).length > 0 ? { inputModalities } : {}),
  };
}

// OpenRouter-style lists state what each model accepts; unread, OpenCode treats an image model as text-only.
// https://github.com/logancyang/obsidian-copilot/issues/4934
function reportedInputModalities(architecture: unknown): string[] | undefined {
  const input = (architecture as Record<string, unknown> | null | undefined)?.input_modalities;
  if (!Array.isArray(input) || input.length === 0) return undefined;
  if (!input.every((modality) => typeof modality === "string")) return undefined;
  // OpenCode only knows PDFs as `pdf` and refuses them for a model that lists OpenRouter's `file`.
  // https://github.com/logancyang/obsidian-copilot/issues/4824
  return input.map((modality) => (modality === "file" ? "pdf" : modality));
}
