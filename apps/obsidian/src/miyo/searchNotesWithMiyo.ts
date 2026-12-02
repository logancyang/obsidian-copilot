import { MiyoClient } from "@/miyo/MiyoClient";
import { getMiyoCustomUrl } from "@/miyo/miyoRuntimePolicy";
import { getMiyoFolderName, getVaultRelativeMiyoPath } from "@/miyo/miyoUtils";
import { MIYO_SEARCH_CANDIDATE_LIMIT } from "@/miyo/searchWithoutMissingFolders";
import { isSystemExcludedPath } from "@/search/searchUtils";
import type { CopilotSettings } from "@/settings/model";
import { withTimeout } from "@/utils";
import { type App, TFile } from "obsidian";

export const MIYO_NOTE_SEARCH_TIMEOUT_MS = 8000;

export const EMPTY_MIYO_NOTE_MATCHES: readonly TFile[] = Object.freeze([]);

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
    // A note deleted or moved since Miyo indexed it cannot be opened, and Copilot's own folders hold agent instructions and memory, not the user's notes.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/936
    if (!(file instanceof TFile) || isSystemExcludedPath(path)) continue;
    files.push(file);
  }
  return files.length === 0 ? EMPTY_MIYO_NOTE_MATCHES : files;
}
