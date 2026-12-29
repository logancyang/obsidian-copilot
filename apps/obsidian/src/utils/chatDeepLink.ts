import { getEffectiveConversationsFolder } from "@/settings/copilotFolder";
import {
  isMovedAgentChatFile,
  listMarkdownFiles,
  readFrontmatterViaAdapter,
} from "@/utils/vaultAdapterUtils";
import { App, TFile } from "obsidian";

const EPOCH_ID = /^epoch:(\d+)$/;

async function readEpoch(app: App, path: string): Promise<number | null> {
  let epoch: unknown = app.metadataCache.getCache(path)?.frontmatter?.epoch;
  // A chat note saved moments ago has no metadata cache entry yet, so copying its link reads the note from disk.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/712
  if (epoch === undefined) {
    try {
      epoch = (await readFrontmatterViaAdapter(app, path))?.epoch;
    } catch {
      return null;
    }
  }
  const value = Number(epoch);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export function buildChatDeepLink(vault: string, id: string): string {
  // URLSearchParams writes spaces as "+", which Obsidian does not decode in vault names: https://github.com/Brevilabs/obsidian-copilot-private/issues/615
  return `obsidian://copilot-chat?vault=${encodeURIComponent(vault)}&id=${encodeURIComponent(id)}`;
}

export function buildChatMarkdownLink(title: string, url: string): string {
  return `[${title.replace(/[[\]\\]/g, "\\$&")}](${url})`;
}

export async function getSavedChatDeepLinkId(app: App, path: string): Promise<string | null> {
  const epoch = await readEpoch(app, path);
  return epoch === null ? null : `epoch:${epoch}`;
}

export async function findChatFileByDeepLinkId(app: App, id: string): Promise<TFile | null> {
  const epoch = Number(EPOCH_ID.exec(id)?.[1]);
  if (!epoch) return null;
  const folder = getEffectiveConversationsFolder();
  const candidates: TFile[] = [];
  for (const file of listMarkdownFiles(app, folder)) {
    // The listing matches by plain prefix and also returns siblings such as "conversations-backup"; continuing a chat there would overwrite it.
    // https://github.com/logancyang/obsidian-copilot/issues/3271
    if (!file.path.startsWith(`${folder}/`)) continue;
    candidates.push(file);
  }
  for (const file of app.vault.getMarkdownFiles()) {
    if (await isMovedAgentChatFile(app, file, folder)) candidates.push(file);
  }

  let found: TFile | null = null;
  for (const file of candidates) {
    if ((await readEpoch(app, file.path)) !== epoch) continue;
    // A duplicated note or sync conflict copy keeps the epoch; opening either could autosave into the wrong transcript.
    // https://github.com/logancyang/obsidian-copilot/issues/3271
    if (found) return null;
    found = file;
  }
  return found;
}
