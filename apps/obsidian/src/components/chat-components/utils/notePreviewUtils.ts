import { TFile, App } from "obsidian";
import type { NoteRef } from "@copilot/protocol/messageContext";
import { logWarn } from "@/logger";

const NOTE_PREVIEW_MAX_LENGTH = 500;
const LOAD_FAILED = "Failed to load content";

export async function loadNotePreview(
  app: App,
  note: NoteRef,
  maxLength = NOTE_PREVIEW_MAX_LENGTH
): Promise<string> {
  try {
    const file = app.vault.getAbstractFileByPath(note.path);
    // A note can leave the vault between the search and its preview; its preview then fails as the read of a removed file does.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1008
    if (!(file instanceof TFile)) return LOAD_FAILED;
    if (file.extension === "pdf" || file.extension === "canvas") {
      return "";
    }

    const content = await app.vault.cachedRead(file);

    const contentWithoutFrontmatter = content.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, "").trim();

    const truncatedContent =
      contentWithoutFrontmatter.length > maxLength
        ? contentWithoutFrontmatter.slice(0, maxLength) + "..."
        : contentWithoutFrontmatter;

    return truncatedContent;
  } catch (error) {
    logWarn("Failed to read note content:", error);
    return LOAD_FAILED;
  }
}

export class NotePreviewCache {
  private cache = new Map<string, string>();

  constructor(private readonly app: App) {}

  async getOrLoadContent(note: NoteRef): Promise<string> {
    const cached = this.cache.get(note.path);
    if (cached !== undefined) {
      return cached;
    }

    const content = await loadNotePreview(this.app, note);
    this.cache.set(note.path, content);
    return content;
  }
}
