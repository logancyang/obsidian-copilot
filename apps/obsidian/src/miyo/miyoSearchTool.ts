import type { MiyoClient, MiyoFileEntry, MiyoSearchResult } from "@/miyo/MiyoClient";
import { getMiyoCustomUrl } from "@/miyo/miyoRuntimePolicy";
import { miyoChunkBody } from "@/miyo/miyoUtils";
import {
  MIYO_SEARCH_CANDIDATE_LIMIT,
  searchWithoutMissingFolders,
} from "@/miyo/searchWithoutMissingFolders";
import type { CopilotSettings } from "@/settings/model";
import { err2String } from "@/utils";
import { DateTime } from "luxon";

export const MIYO_SEARCH_TOOL_NAME = "miyo_search";

export const MIYO_SEARCH_NOTE_LIMIT = 20;
export const MIYO_SEARCH_MAX_VARIANTS = 2;
// Codex cuts the middle out of any MCP output over about 10K tokens (40,000 UTF-8 bytes) and Claude Code saves
// output over its own cap to a file, either of which leaves the agent a result that no longer parses.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/734
const OUTPUT_BUDGET_BYTES = 32_000;

const SOURCES = ["notes", "chats"] as const;
type Source = (typeof SOURCES)[number];

// Calling it whenever a reply might use the user's facts pulled unrelated notes into context, so it waits for the user to ask about their vault.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1028
// Naming dates and chats in that condition made Claude skip the search on plain questions, so they are described outside it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1173
export const MIYO_SEARCH_TOOL = Object.freeze({
  name: MIYO_SEARCH_TOOL_NAME,
  description: `Semantic search over the user's notes and synced ChatGPT and Claude chats: finds them by meaning, not only exact words, or lists them by modified date. Use it only when the user asks about or for their notes, or what they wrote, saved, decided or planned, to find notes you don't know about yet; skip it for general, coding or external questions. Never use it to locate or read a note you already know, one that is attached, named, open or found earlier in this conversation: open that note directly. A request that only acts on such a note, like publishing, renaming, moving, formatting or rewriting it, needs no search. Use it alongside grep for exact names and terms, with the user's full question as query, or, when the message is a command, a skill invocation or pasted text rather than a question, the question you need the notes to answer. To list what changed in a period, like today's notes, leave out query and give dates. Set dates, source or paths only when the user's request calls for them. Searches the active vault plus the extra Miyo folders enabled in Copilot settings, or everything Miyo has when Copilot's search scope is Unrestricted. Returns up to ${MIYO_SEARCH_NOTE_LIMIT} notes as { path, modified, source, content } excerpts; a list has no content, is newest first, and has a note field when it is cut short. modified is the file's last change in local time, which a sync can also cause. A path is relative to the active vault, so you can open and link it as is. A note with a folder field lives in that Miyo folder outside the vault and its path is relative to that folder: use its content, cite it as folder and path in plain text, and don't open or link it. Cite the path of any note you use. If the search fails, continue with keyword search and don't retry in a loop.`,
  inputSchema: {
    type: "object",
    properties: {
      query: { type: "string", description: "Leave out only to list by date." },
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
      modified_from: {
        type: "string",
        description:
          "YYYY-MM-DD in the user's time zone. Keep only what was modified on or after this day.",
      },
      modified_to: {
        type: "string",
        description:
          "YYYY-MM-DD. Keep only what was modified on or before this day, so today is today's date in both.",
      },
      source: {
        type: "string",
        enum: SOURCES,
        description: "Keep only the user's notes, or only their synced ChatGPT and Claude chats.",
      },
    },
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
  client: Pick<MiyoClient, "resolveBaseUrl" | "search" | "listFolders" | "listFiles">;
  getSettings: () => CopilotSettings;
  getVaultName: () => string;
}

interface FileResult {
  folder?: string;
  path: string;
  modified?: string;
  source?: Source;
  content?: string;
}

interface MiyoSearchRequest {
  query: string;
  variants: string[];
  paths: string[];
  from?: number;
  to?: number;
  source?: Source;
}

export async function runMiyoSearch(
  args: unknown,
  { client, getSettings, getVaultName }: MiyoSearchDeps
): Promise<MiyoSearchToolResult> {
  const request = parseRequest(args);
  if (typeof request === "string") return failure(request);
  const { query, paths, from, to, source } = request;
  const settings = getSettings();
  const noteLimit = Math.min(settings.miyoSearchMaxResults, MIYO_SEARCH_NOTE_LIMIT);
  const budgetBytes = Math.floor((OUTPUT_BUDGET_BYTES * noteLimit) / MIYO_SEARCH_NOTE_LIMIT);
  const variants = request.variants.slice(
    0,
    Math.min(settings.miyoSearchMaxVariants, MIYO_SEARCH_MAX_VARIANTS)
  );

  const unrestricted = settings.miyoSearchAll === true;
  const vaultName = getVaultName();
  // Ticked folders widen only Current vault scope.
  // https://github.com/logancyang/obsidian-copilot/issues/3508
  const tickedFolders = unrestricted
    ? []
    : settings.miyoExtraSearchFolders.filter((name) => name !== vaultName);

  try {
    const baseUrl = await client.resolveBaseUrl(getMiyoCustomUrl(settings));
    let scope = unrestricted ? [] : [vaultName, ...tickedFolders];
    const skipped: string[] = [];

    if (source || !query) {
      const { folders } = await client.listFolders(baseUrl);
      const sources = new Map<string, Source>(
        folders.map(({ path, origin }) => [path, origin === "chat_sync" ? "chats" : "notes"])
      );
      if (!unrestricted && source !== "chats" && !sources.has(vaultName)) {
        throw new Error(`Folder not registered: ${vaultName}`);
      }
      skipped.push(...tickedFolders.filter((name) => !sources.has(name)));
      // Miyo ignores its own source filter once a search names folders, as Current vault always does, so the folders are
      // picked by source here. A chat folder the user never ticked stays out of the scope and the agent says how to add it.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1173
      scope = (unrestricted ? [...sources.keys()] : scope).filter(
        (name) => sources.has(name) && (!source || sources.get(name) === source)
      );
      if (scope.length === 0) {
        return success(
          [],
          source === "chats" && [...sources.values()].includes("chats")
            ? "No synced chats are in Copilot's search scope, so none were searched. The user can tick a chat folder under Search scope in Copilot's Miyo settings."
            : `Miyo has no folder of ${source ?? "notes"} to search.`
        );
      }
      if (!query) {
        const listed = await Promise.all(
          scope.map(async (name) => {
            const { files } = await client.listFiles(baseUrl, name, { from, to });
            return files.map((file) => ({ ...file, source: sources.get(name) }));
          })
        );
        return listByDate(listed.flat(), paths, vaultName, skippedNote(skipped), budgetBytes);
      }
    }

    const [folderName, ...extraFolders] = scope;
    const searched = await searchWithoutMissingFolders(
      (folderNames) =>
        client.search(baseUrl, folderName, query, MIYO_SEARCH_CANDIDATE_LIMIT, {
          variants,
          paths,
          folderNames,
          filters:
            from === undefined && to === undefined
              ? undefined
              : [{ field: "mtime", gte: from, lte: to }],
        }),
      folderName,
      extraFolders
    );
    skipped.push(...extraFolders.filter((name) => !searched.extraFolders.includes(name)));
    return shrinkContent(
      toNotes(searched.response.results ?? [], vaultName, noteLimit),
      skippedNote(skipped),
      budgetBytes
    );
  } catch (error) {
    return failure(
      `Miyo search failed. Continue with keyword search and tell the user to open Miyo. Details: ${err2String(error)}`
    );
  }
}

function parseRequest(args: unknown): MiyoSearchRequest | string {
  const input = (args && typeof args === "object" ? args : {}) as Record<string, unknown>;
  const query = typeof input.query === "string" ? input.query.trim() : "";
  const days: (DateTime | undefined)[] = [];
  // An ignored bad filter would pass off notes from any date, or from the wrong source, as the ones the user asked for.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1173
  for (const name of ["modified_from", "modified_to"]) {
    const value = input[name] ?? undefined;
    const day = typeof value === "string" ? DateTime.fromFormat(value, "yyyy-MM-dd") : undefined;
    if (value !== undefined && !day?.isValid) return `${name} must be a real date as YYYY-MM-DD.`;
    days.push(day);
  }
  const from = days[0]?.startOf("day").toMillis();
  const to = days[1]?.endOf("day").toMillis();
  if (from !== undefined && to !== undefined && from > to) {
    return "modified_from must not be after modified_to.";
  }
  const source = SOURCES.find((name) => name === input.source);
  if ((input.source ?? undefined) !== source) return 'source must be "notes" or "chats".';
  if (!query && from === undefined && to === undefined) {
    return "Give a query, or modified_from or modified_to to list by date.";
  }
  return {
    query,
    variants: strings(input.variants),
    paths: strings(input.paths),
    from,
    to,
    source,
  };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function failure(text: string): MiyoSearchToolResult {
  return { text, isError: true };
}

function success(results: readonly FileResult[], note?: string): MiyoSearchToolResult {
  return {
    text: JSON.stringify({ results, count: results.length, ...(note ? { note } : {}) }),
    isError: false,
  };
}

function skippedNote(folders: readonly string[]): string | undefined {
  return folders.length > 0
    ? `Miyo has no folder ${folders.map((name) => `"${name}"`).join(", ")} ticked in Copilot settings, so it was not searched.`
    : undefined;
}

function fits({ text }: MiyoSearchToolResult, budgetBytes: number): boolean {
  return new TextEncoder().encode(text).length <= budgetBytes;
}

// Miyo ranks chunks, so one long note can fill them all; grouping by note keeps the other notes visible.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/734
function toNotes(
  chunks: readonly MiyoSearchResult[],
  vaultName: string,
  noteLimit: number
): FileResult[] {
  const notes = new Map<string, { chunk: MiyoSearchResult; excerpts: string[] }>();
  for (const chunk of chunks) {
    const text = miyoChunkBody(chunk.chunk_text);
    const note = notes.get(chunk.path) ?? { chunk, excerpts: [] };
    if (text) note.excerpts.push(text);
    notes.set(chunk.path, note);
  }
  return [...notes.values()].slice(0, noteLimit).map(({ chunk, excerpts }) => ({
    ...locate(chunk.path, vaultName),
    modified: localTime(chunk.mtime),
    source: chunk.source && (chunk.source === "chats" ? "chats" : "notes"),
    content: excerpts.join("\n\n"),
  }));
}

function localTime(mtime: number | null | undefined): string | undefined {
  return mtime ? DateTime.fromMillis(mtime).toFormat("yyyy-MM-dd HH:mm") : undefined;
}

// Miyo prefixes each path with its folder's name, which names no folder inside the vault, so the agent could not open or link the
// note; a note from another Miyo folder names that folder apart, or a ticked folder named like a vault folder reads as a vault note.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/735
function locate(path: string, vaultName: string): Pick<FileResult, "folder" | "path"> {
  const [folder, ...rest] = path.replace(/\\/g, "/").split("/");
  return folder === vaultName ? { path: rest.join("/") } : { folder, path: rest.join("/") };
}

// A list that silently drops its oldest files reads as everything the user changed in the period.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1173
function listByDate(
  files: readonly (MiyoFileEntry & { source?: Source })[],
  paths: readonly string[],
  vaultName: string,
  skipped: string | undefined,
  budgetBytes: number
): MiyoSearchToolResult {
  const comparable = (path: string) => path.trim().toLowerCase().replace(/\\/g, "/");
  const fragments = paths.map(comparable).filter(Boolean);
  const matches = files
    .filter(
      ({ path }) =>
        fragments.length === 0 || fragments.some((part) => comparable(path).includes(part))
    )
    .sort((a, b) => (b.mtime ?? 0) - (a.mtime ?? 0))
    .map(({ path, mtime, source }) => ({
      ...locate(path, vaultName),
      modified: localTime(mtime),
      source,
    }));
  let shown = matches.length;
  let result: MiyoSearchToolResult;
  do {
    const cut =
      shown < matches.length
        ? `Cut short: only the ${shown} newest of ${matches.length}. Tell the user, or list a shorter period for the rest.`
        : undefined;
    result = success(
      matches.slice(0, shown),
      [cut, skipped].filter(Boolean).join(" ") || undefined
    );
    shown = Math.floor(shown * 0.9);
  } while (!fits(result, budgetBytes) && shown > 0);
  return result;
}

// Every note keeps its path while their content shrinks together until the whole JSON fits the budget.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/734
// The budget shrinks with a lower result cap, since fewer notes would otherwise each grow to fill it.
// https://github.com/logancyang/obsidian-copilot/issues/3825
function shrinkContent(
  notes: readonly FileResult[],
  note: string | undefined,
  budgetBytes: number
): MiyoSearchToolResult {
  let contentCap = Math.floor(budgetBytes / Math.max(notes.length, 1));
  let result: MiyoSearchToolResult;
  do {
    result = success(
      notes.map((note) => ({ ...note, content: note.content?.slice(0, contentCap) })),
      note
    );
    contentCap = Math.floor(contentCap * 0.8);
  } while (!fits(result, budgetBytes) && contentCap > 0);
  return result;
}
