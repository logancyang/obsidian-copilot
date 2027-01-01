import type { MiyoClient, MiyoSearchResult } from "@/miyo/MiyoClient";
import { getMiyoCustomUrl } from "@/miyo/miyoRuntimePolicy";
import { miyoChunkBody } from "@/miyo/miyoUtils";
import {
  MIYO_SEARCH_CANDIDATE_LIMIT,
  searchWithoutMissingFolders,
} from "@/miyo/searchWithoutMissingFolders";
import type { CopilotSettings } from "@/settings/model";
import { err2String } from "@/utils";

export const MIYO_SEARCH_TOOL_NAME = "miyo_search";

export const MIYO_SEARCH_NOTE_LIMIT = 20;
export const MIYO_SEARCH_MAX_VARIANTS = 2;
// Codex cuts the middle out of any MCP output over about 10K tokens (40,000 UTF-8 bytes) and Claude Code saves
// output over its own cap to a file, either of which leaves the agent a result that no longer parses.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/734
const OUTPUT_BUDGET_BYTES = 32_000;

// Calling it whenever a reply might use the user's facts pulled unrelated notes into context, so it waits for the user to ask about their vault.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1028
export const MIYO_SEARCH_TOOL = Object.freeze({
  name: MIYO_SEARCH_TOOL_NAME,
  description: `Semantic search over the user's notes: finds notes by meaning, not only exact words. Use it only when the user asks about or for their notes, or what they wrote, saved, decided or planned, to find notes you don't know about yet; skip it for general, coding or external questions. Never use it to locate or read a note you already know, one that is attached, named, open or found earlier in this conversation: open that note directly. A request that only acts on such a note, like publishing, renaming, moving, formatting or rewriting it, needs no search. Use it alongside grep for exact names and terms, with the user's full question as query, or, when the message is a command, a skill invocation or pasted text rather than a question, the question you need the notes to answer. Searches the active vault plus the extra Miyo folders enabled in Copilot settings, or everything Miyo has when Copilot's search scope is Everything in Miyo. Returns up to ${MIYO_SEARCH_NOTE_LIMIT} notes as { path, content } excerpts. A path is relative to the active vault, so you can open and link it as is. A note with a folder field lives in that Miyo folder outside the vault and its path is relative to that folder: use its content, cite it as folder and path in plain text, and don't open or link it. Cite the path of any note you use. If the search fails, continue with keyword search and don't retry in a loop.`,
  inputSchema: {
    type: "object",
    properties: {
      query: { type: "string" },
      variants: {
        type: "array",
        items: { type: "string" },
        maxItems: MIYO_SEARCH_MAX_VARIANTS,
        description: "Other phrasings of the same question.",
      },
      paths: {
        type: "array",
        items: { type: "string" },
        description:
          "Keep only notes whose path contains one of these, ignoring case. Use only when the user limits the search to a folder or path.",
      },
    },
    required: ["query"],
  },
  // Codex asks the user to approve MCP calls unless the tool is read-only, and a search changes nothing.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/734
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  // Claude Code defers MCP tools behind tool search, hiding the description that says when to call it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/734
  _meta: { "anthropic/alwaysLoad": true },
});

export const MIYO_SEARCH_TURNED_OFF_TEXT = `${MIYO_SEARCH_TOOL_NAME} is not available in this chat. Don't call it again.`;

export interface MiyoSearchToolResult {
  text: string;
  isError: boolean;
}

export interface MiyoSearchDeps {
  client: Pick<MiyoClient, "resolveBaseUrl" | "search">;
  getSettings: () => CopilotSettings;
  getVaultName: () => string;
}

interface FileResult {
  folder?: string;
  path: string;
  content: string;
}

export async function runMiyoSearch(
  args: unknown,
  { client, getSettings, getVaultName }: MiyoSearchDeps
): Promise<MiyoSearchToolResult> {
  const input = (args && typeof args === "object" ? args : {}) as Record<string, unknown>;
  const query = typeof input.query === "string" ? input.query.trim() : "";
  if (!query) return failure("query must be a non-empty string.");
  const settings = getSettings();
  const noteLimit = Math.min(settings.miyoSearchMaxResults, MIYO_SEARCH_NOTE_LIMIT);
  const variants = strings(input.variants).slice(
    0,
    Math.min(settings.miyoSearchMaxVariants, MIYO_SEARCH_MAX_VARIANTS)
  );
  const paths = strings(input.paths);

  const unrestricted = settings.miyoSearchAll === true;
  const vaultName = getVaultName();
  // Ticked folders widen only Current vault scope.
  // https://github.com/logancyang/obsidian-copilot/issues/3508
  const extraFolders = unrestricted
    ? []
    : settings.miyoExtraSearchFolders.filter((name) => name !== vaultName);

  try {
    const baseUrl = await client.resolveBaseUrl(getMiyoCustomUrl(settings));
    const folderName = unrestricted ? undefined : vaultName;
    const searched = await searchWithoutMissingFolders(
      (folderNames) =>
        client.search(baseUrl, folderName, query, MIYO_SEARCH_CANDIDATE_LIMIT, {
          variants,
          paths,
          folderNames,
        }),
      folderName,
      extraFolders
    );
    const skipped = extraFolders.filter((name) => !searched.extraFolders.includes(name));
    return {
      text: serialize(
        toNotes(searched.response.results ?? [], vaultName, noteLimit),
        skipped.length > 0
          ? `Miyo has no folder ${skipped.map((name) => `"${name}"`).join(", ")} ticked in Copilot settings, so it was not searched.`
          : undefined,
        Math.floor((OUTPUT_BUDGET_BYTES * noteLimit) / MIYO_SEARCH_NOTE_LIMIT)
      ),
      isError: false,
    };
  } catch (error) {
    return failure(
      `Miyo search failed. Continue with keyword search and tell the user to open Miyo. Details: ${err2String(error)}`
    );
  }
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function failure(text: string): MiyoSearchToolResult {
  return { text, isError: true };
}

// Miyo ranks chunks, so one long note can fill them all; grouping by note keeps the other notes visible.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/734
function toNotes(
  chunks: readonly MiyoSearchResult[],
  vaultName: string,
  noteLimit: number
): FileResult[] {
  const excerptsByPath = new Map<string, string[]>();
  for (const { path, chunk_text } of chunks) {
    const text = miyoChunkBody(chunk_text);
    excerptsByPath.set(path, [...(excerptsByPath.get(path) ?? []), ...(text ? [text] : [])]);
  }
  return [...excerptsByPath].slice(0, noteLimit).map(([path, excerpts]) => ({
    ...locate(path, vaultName),
    content: excerpts.join("\n\n"),
  }));
}

// Miyo prefixes each path with its folder's name, which names no folder inside the vault, so the agent could not open or link the
// note; a note from another Miyo folder names that folder apart, or a ticked folder named like a vault folder reads as a vault note.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/735
function locate(path: string, vaultName: string): Pick<FileResult, "folder" | "path"> {
  const [folder, ...rest] = path.replace(/\\/g, "/").split("/");
  return folder === vaultName ? { path: rest.join("/") } : { folder, path: rest.join("/") };
}

// Every note keeps its path while their content shrinks together until the whole JSON fits the budget.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/734
// The budget shrinks with a lower result cap, since fewer notes would otherwise each grow to fill it.
// https://github.com/logancyang/obsidian-copilot/issues/3825
function serialize(
  notes: readonly FileResult[],
  note: string | undefined,
  budgetBytes: number
): string {
  let contentCap = Math.floor(budgetBytes / Math.max(notes.length, 1));
  let text: string;
  do {
    const results = notes.map((note) => ({ ...note, content: note.content.slice(0, contentCap) }));
    text = JSON.stringify({ results, count: results.length, ...(note ? { note } : {}) });
    contentCap = Math.floor(contentCap * 0.8);
  } while (new TextEncoder().encode(text).length > budgetBytes && contentCap > 0);
  return text;
}
