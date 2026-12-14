import type { NoteMatch } from "@/miyo/searchNotesWithMiyo";
import { formatRelativeTime } from "@/utils/formatRelativeTime";
import { renderMarkdown } from "@/utils/renderMarkdown";
import { type App, Component } from "obsidian";

function comparableChars(text: string, onChar: (char: string, index: number) => void): void {
  for (let index = 0; index < text.length; index++) {
    if (!/[\p{L}\p{N}]/u.test(text[index])) continue;
    for (const char of text[index].toLowerCase()) onChar(char, index);
  }
}

// Miyo's snippet is raw Markdown cut mid-word, so it is matched on letters and digits alone, without the link targets the rendered note hides.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1109
function findPassage(root: HTMLElement, snippet: string): Range | null {
  let wanted = "";
  comparableChars(
    snippet.replace(/\]\([^)]*\)/g, "").replace(/\[\[[^\]|]*\|/g, ""),
    (char) => (wanted += char)
  );
  if (!wanted) return null;
  let text = "";
  const positions: Array<[Text, number]> = [];
  const walker = root.doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const textNode = node as Text;
    comparableChars(textNode.data, (char, index) => {
      text += char;
      positions.push([textNode, index]);
    });
  }
  const start = text.indexOf(wanted);
  if (start < 0) return null;
  const range = root.doc.createRange();
  const [endNode, endIndex] = positions[start + wanted.length - 1];
  range.setStart(...positions[start]);
  range.setEnd(endNode, endIndex + 1);
  return range;
}

export async function renderCopilotSearchPreview(
  app: App,
  pane: HTMLElement,
  { file, snippet }: NoteMatch,
  signal: AbortSignal
): Promise<void> {
  pane.scrollTop = 0;
  const header = pane.createDiv({
    cls: "tw-mb-3 tw-truncate tw-text-ui-smaller tw-text-faint",
    text: `${file.path} · Modified ${formatRelativeTime(file.stat.mtime)}`,
  });
  const body = pane.createDiv({
    cls: "markdown-preview-view markdown-rendered tw-h-auto tw-overflow-visible tw-p-0",
  });
  const component = new Component();
  component.load();
  signal.addEventListener("abort", () => {
    component.unload();
    header.remove();
    body.remove();
  });
  // Obsidian's embed is its own preview of a PDF, canvas or image, so only Markdown notes are read.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1109
  const markdown = file.extension === "md" ? await app.vault.cachedRead(file) : `![[${file.path}]]`;
  // Arrow keys move faster than notes render, so a preview the highlight has left is dropped before it renders.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1109
  if (signal.aborted) return;
  await renderMarkdown(app, markdown, body, file.path, component, true);
  // Miyo cuts its passage at a character count, so marking it marked unrelated text; the preview only scrolls to it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1109
  const passage = !signal.aborted && snippet ? findPassage(body, snippet) : null;
  if (!passage) return;
  const top = passage.getBoundingClientRect().top - pane.getBoundingClientRect().top;
  pane.scrollTop += top - pane.clientHeight / 3;
}
