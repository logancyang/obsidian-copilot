import { logFileManager } from "@/logFileManager";
import { FileNameIndex, fuseWithFileNameMatches } from "@/miyo/fileNameMatcher";
import { MiyoClient } from "@/miyo/MiyoClient";
import { getMiyoCustomUrl } from "@/miyo/miyoRuntimePolicy";
import { getMiyoFolderName, getVaultRelativeMiyoPath } from "@/miyo/miyoUtils";
import { MIYO_SEARCH_CANDIDATE_LIMIT } from "@/miyo/searchWithoutMissingFolders";
import {
  extractAppIgnoreSettings,
  getCopilotOwnedFolders,
  matchSystemRoots,
} from "@/search/searchUtils";
import { type CopilotSettings, getSettings } from "@/settings/model";
import { withTimeout } from "@/utils";
import { type App, TFile } from "obsidian";

export const MIYO_NOTE_SEARCH_TIMEOUT_MS = 8000;

export const EMPTY_MIYO_NOTE_MATCHES: readonly TFile[] = Object.freeze([]);

// Miyo's folder rules miss files at the top of the Copilot folder, so Miyo indexes Copilot's log and would list it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
function isHiddenFromSearch(path: string): boolean {
  return path === logFileManager.getLogPath();
}

export async function searchNotesWithMiyo(
  app: App,
  query: string,
  settings: CopilotSettings
): Promise<readonly TFile[]> {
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
  const files: TFile[] = [];
  for (const result of response.results) {
    const path = getVaultRelativeMiyoPath(app, result.path);
    // Miyo ranks chunks, so a note is listed once, at the rank of its best chunk.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (seen.has(path)) continue;
    seen.add(path);
    const file = app.vault.getAbstractFileByPath(path);
    // A note deleted or moved since Miyo indexed it cannot be opened.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/515
    if (!(file instanceof TFile) || isHiddenFromSearch(path)) continue;
    files.push(file);
  }
  return files.length === 0 ? EMPTY_MIYO_NOTE_MATCHES : files;
}

export function createNoteSearch(app: App): (query: string) => Promise<readonly TFile[]> {
  // Miyo's keyword search needs exact words, so a misspelled name finds none of the notes named after it.
  // The index is built once per dialog so typing stays responsive in a 10,000-file vault.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
  // Miyo is registered without Copilot's own folders and Obsidian's excluded files, so their names would bring them back into the list.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
  const excludedFolders = [
    ...getCopilotOwnedFolders(app, getSettings()),
    ...extractAppIgnoreSettings(app),
  ];
  const files = app.vault
    .getFiles()
    .filter(
      (file) => !matchSystemRoots(file.path, excludedFolders) && !isHiddenFromSearch(file.path)
    );
  const fileNames = new FileNameIndex(files.map((file) => file.path));
  return async (query) => {
    const miyoFiles = await searchNotesWithMiyo(app, query, getSettings());
    const nameMatches = fileNames.match(query).flatMap(({ path, matchesEveryWord }) => {
      // The index outlives files deleted or moved while the dialog is open, and those cannot be opened.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1096
      const item = app.vault.getAbstractFileByPath(path);
      return item instanceof TFile ? [{ item, matchesEveryWord }] : [];
    });
    const fused = fuseWithFileNameMatches(miyoFiles, nameMatches);
    return fused.length === 0 ? EMPTY_MIYO_NOTE_MATCHES : fused;
  };
}
