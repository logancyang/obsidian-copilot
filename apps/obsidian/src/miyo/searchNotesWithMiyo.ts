import { ALLOWED_NOTE_CONTEXT_EXTENSIONS } from "@/constants";
import { logFileManager } from "@/logFileManager";
import { fuseWithFileNameMatches, rankFileNames } from "@/miyo/fileNameMatcher";
import { MiyoClient } from "@/miyo/MiyoClient";
import { getMiyoCustomUrl } from "@/miyo/miyoRuntimePolicy";
import { getMiyoFolderName, getVaultRelativeMiyoPath, miyoChunkBody } from "@/miyo/miyoUtils";
import { MIYO_SEARCH_CANDIDATE_LIMIT } from "@/miyo/searchWithoutMissingFolders";
import { getCopilotOwnedFolders, matchSystemRoots } from "@/search/searchUtils";
import { type CopilotSettings, getSettings } from "@/settings/model";
import { withTimeout } from "@/utils";
import { type App, TFile } from "obsidian";

export const MIYO_NOTE_SEARCH_TIMEOUT_MS = 8000;

export interface NoteMatch {
  readonly file: TFile;
  readonly miyoScore: number | null;
  readonly snippet: string | null;
  readonly passage?: string;
  readonly aiScore?: number;
}

export interface SearchableFiles {
  readonly files: readonly TFile[];
  matchFileNames(query: string): TFile[];
}

export const EMPTY_MIYO_NOTE_MATCHES: readonly NoteMatch[] = Object.freeze([]);

// Scripts and configuration files can crowd notes and attachments out of both recent edits and ranked results.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1156
// prettier-ignore
const SEARCHABLE_EXTENSIONS = new Set([
  ...ALLOWED_NOTE_CONTEXT_EXTENSIONS,
  "markdown", "txt", "rtf", "epub", "html", "htm",
  "doc", "docx", "odt", "xls", "xlsx", "ods", "csv", "tsv", "ppt", "pptx", "odp",
  "avif", "bmp", "gif", "heic", "jpeg", "jpg", "png", "svg", "tif", "tiff", "webp",
  "aac", "flac", "m4a", "mp3", "ogg", "opus", "wav", "3gp",
  "avi", "m4v", "mkv", "mov", "mp4", "ogv", "webm",
]);

// Miyo's folder rules miss files at the top of the Copilot folder and regex entries in Obsidian's Excluded files, so Miyo indexes those files and would list them.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
function isHiddenFromSearch(app: App, file: TFile): boolean {
  return (
    !SEARCHABLE_EXTENSIONS.has(file.extension.toLowerCase()) ||
    file.path === logFileManager.getLogPath() ||
    app.metadataCache.isUserIgnored(file.path)
  );
}

export async function searchNotesWithMiyo(
  app: App,
  query: string,
  settings: CopilotSettings
): Promise<readonly NoteMatch[]> {
  const client = new MiyoClient({ plusLicenseKey: settings.plusLicenseKey });
  // Obsidian's requestUrl can stay pending after a connection is accepted, which would leave the dialog waiting forever.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/280
  const response = await withTimeout(
    async () => {
      const baseUrl = await client.resolveBaseUrl(getMiyoCustomUrl(settings));
      // Copilot's own folders are dropped after Miyo ranks, so a narrower window can hold nothing but them.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/284
      return client.search(baseUrl, getMiyoFolderName(app), query, MIYO_SEARCH_CANDIDATE_LIMIT);
    },
    MIYO_NOTE_SEARCH_TIMEOUT_MS,
    "Miyo note search"
  );

  const seen = new Set<string>();
  const matches: NoteMatch[] = [];
  for (const result of response.results) {
    const path = getVaultRelativeMiyoPath(app, result.path);
    // Miyo ranks chunks, so a note is listed once, at the rank of its best chunk.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (seen.has(path)) continue;
    seen.add(path);
    const file = app.vault.getAbstractFileByPath(path);
    // A note deleted or moved since Miyo indexed it cannot be opened.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (!(file instanceof TFile) || isHiddenFromSearch(app, file)) continue;
    matches.push({
      file,
      miyoScore: result.score,
      snippet: result.snippet ?? null,
      // AI boost never reads a PDF's text, so without the snippet it would judge the file on its name alone when Miyo sends no chunk text.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1147
      passage: miyoChunkBody(result.chunk_text) || (result.snippet ?? ""),
    });
  }
  return matches.length === 0 ? EMPTY_MIYO_NOTE_MATCHES : matches;
}

// One word ("image") matched about 105,000 file names in a 206,881-file vault, and listing every match froze Obsidian.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1124
export const FILE_NAME_MATCH_LIMIT = 50;

export function indexSearchableFiles(app: App): SearchableFiles {
  // Miyo is registered without Copilot's own folders, so their names would bring them back into the list.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
  const copilotFolders = getCopilotOwnedFolders(app, getSettings());
  const files = app.vault
    .getFiles()
    .filter(
      (file) => !matchSystemRoots(file.path, copilotFolders) && !isHiddenFromSearch(app, file)
    );
  let matchedQuery: string | null = null;
  let matched: TFile[] = [];
  return {
    files,
    matchFileNames: (query) => {
      // AI boost asks for the file names the dialog just matched, and matching again cost about 35 ms per query in a 200,000-file vault.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1124
      if (query === matchedQuery) return matched;
      matchedQuery = query;
      matched = rankFileNames(files, query)
        .slice(0, FILE_NAME_MATCH_LIMIT)
        // The file list outlives files deleted while the dialog is open, and those cannot be opened.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
        .filter((file) => app.vault.getAbstractFileByPath(file.path) instanceof TFile);
      return matched;
    },
  };
}

// The dialog shows about ten rows, so two screens of recent files cover a day's work; anything older is quicker to find by typing.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1111
export const RECENTLY_EDITED_FILE_LIMIT = 20;

export function recentlyEditedFiles(files: readonly TFile[]): readonly NoteMatch[] {
  if (files.length === 0) return EMPTY_MIYO_NOTE_MATCHES;
  return [...files]
    .sort((a, b) => b.stat.mtime - a.stat.mtime)
    .slice(0, RECENTLY_EDITED_FILE_LIMIT)
    .map((file) => ({ file, miyoScore: null, snippet: null }));
}

export function createCopilotSearch(
  app: App,
  // Miyo's keyword search needs exact words, so a misspelled name finds none of the notes named after it.
  // The file list is read once per dialog so typing stays responsive in a 10,000-file vault.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
  files: SearchableFiles = indexSearchableFiles(app)
): (query: string) => Promise<readonly NoteMatch[]> {
  return async (query) => {
    const miyoMatches = await searchNotesWithMiyo(app, query, getSettings());
    const miyoMatchByFile = new Map(miyoMatches.map((match) => [match.file, match]));
    const fused = fuseWithFileNameMatches(
      miyoMatches.map((match) => match.file),
      files.matchFileNames(query)
    );
    if (fused.length === 0) return EMPTY_MIYO_NOTE_MATCHES;
    return fused.map(
      (file) => miyoMatchByFile.get(file) ?? { file, miyoScore: null, snippet: null }
    );
  };
}

// A new query or a closed dialog should stop disk reads in large vaults. The chat retriever can send terms to a model.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1143
export function createLocalSearch(app: App, files: SearchableFiles) {
  const notes = files.files.filter((file) => file.extension === "md");
  return async (query: string, signal: AbortSignal): Promise<readonly NoteMatch[]> => {
    const needle = query.toLowerCase();
    const names = files.matchFileNames(query);
    const matches = new Set(names);
    const batchSize = 30;
    for (
      let i = 0;
      needle.length > 1 && i < notes.length && matches.size < FILE_NAME_MATCH_LIMIT;
      i += batchSize
    ) {
      if (signal.aborted) return EMPTY_MIYO_NOTE_MATCHES;
      const batch = notes.slice(i, i + batchSize);
      const found = await Promise.all(
        batch.map(async (file) => {
          if (matches.has(file)) return false;
          const text = await app.vault.cachedRead(file).catch(() => "");
          return text.toLowerCase().includes(needle);
        })
      );
      batch.forEach((file, index) => {
        if (found[index]) matches.add(file);
      });
    }
    return [...matches]
      .slice(0, FILE_NAME_MATCH_LIMIT)
      .map((file) => ({ file, miyoScore: null, snippet: null }));
  };
}
