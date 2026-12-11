import { logFileManager } from "@/logFileManager";
import {
  FileNameIndex,
  fuseWithFileNameMatches,
  type RankedFileNameMatch,
} from "@/miyo/fileNameMatcher";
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
  matchFileNames(query: string): RankedFileNameMatch<TFile>[];
}

export const EMPTY_MIYO_NOTE_MATCHES: readonly NoteMatch[] = Object.freeze([]);

// Miyo's folder rules miss files at the top of the Copilot folder and regex entries in Obsidian's Excluded files, so Miyo indexes those files and would list them.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
function isHiddenFromSearch(app: App, path: string): boolean {
  return path === logFileManager.getLogPath() || app.metadataCache.isUserIgnored(path);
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
    if (!(file instanceof TFile) || isHiddenFromSearch(app, path)) continue;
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
      (file) => !matchSystemRoots(file.path, copilotFolders) && !isHiddenFromSearch(app, file.path)
    );
  const fileNames = new FileNameIndex(files.map((file) => file.path));
  let matchedQuery: string | null = null;
  let matched: RankedFileNameMatch<TFile>[] = [];
  return {
    files,
    matchFileNames: (query) => {
      // AI boost asks for the file names the dialog just matched, and matching again cost about 75 ms per query in a 200,000-file vault.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1124
      if (query === matchedQuery) return matched;
      matchedQuery = query;
      matched = fileNames
        .match(query)
        .slice(0, FILE_NAME_MATCH_LIMIT)
        .flatMap(({ path, matchesEveryWord }) => {
          // The index outlives files deleted or moved while the dialog is open, and those cannot be opened.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
          const item = app.vault.getAbstractFileByPath(path);
          return item instanceof TFile ? [{ item, matchesEveryWord }] : [];
        });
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
  // The index is built once per dialog so typing stays responsive in a 10,000-file vault.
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
