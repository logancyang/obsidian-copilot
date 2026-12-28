import { logError } from "@/logger";
import { getElectronShell } from "@/utils/electronShell";
import { openFileInTab, openVaultPath } from "@/utils/openVaultPath";
import {
  App,
  Component,
  getLinkpath,
  Keymap,
  MarkdownRenderer,
  Menu,
  MenuItem,
  requestUrl,
} from "obsidian";

type ModernRender = (
  app: App,
  markdown: string,
  el: HTMLElement,
  sourcePath: string,
  component: Component
) => Promise<void>;

interface DataviewApi {
  execute(
    source: string,
    container: HTMLElement,
    component: Component,
    filePath: string
  ): Promise<void>;
}

// Dataview evaluates fenced code that starts with `=` as an inline query, appending parse errors to
// chat replies; its `?no-dataview` sourcePath marker keeps rendered model output literal.
// https://github.com/logancyang/obsidian-copilot/issues/3988
export function withoutDataview(sourcePath: string): string {
  return `${sourcePath}?no-dataview`;
}

export async function renderMarkdown(
  app: App,
  markdown: string,
  el: HTMLElement,
  sourcePath: string,
  component: Component,
  runDataviewQueries = false
): Promise<void> {
  const render = (MarkdownRenderer as unknown as { render: ModernRender }).render;
  await render(app, markdown, el, withoutDataview(sourcePath), component);
  if (runDataviewQueries) renderDataviewQueries(app, el, sourcePath, component);
  wireInternalLinks(el, app, sourcePath, component);
  wireContextMenus(el, app, sourcePath, component);
}

// Agent Chat replies still show live results for `dataview` (DQL) blocks under the `?no-dataview` marker;
// `dataviewjs` blocks stay as source because running them would execute model-written JavaScript.
// https://github.com/logancyang/obsidian-copilot/issues/3988
function renderDataviewQueries(
  app: App,
  el: HTMLElement,
  sourcePath: string,
  component: Component
): void {
  const { plugins } = app as unknown as {
    plugins?: { getPlugin(id: string): { api?: DataviewApi } | null };
  };
  const api = plugins?.getPlugin("dataview")?.api;
  if (!api) return;
  el.querySelectorAll<HTMLElement>(".block-language-dataview").forEach((block) => {
    const source = block.textContent ?? "";
    block.replaceChildren();
    void api.execute(source, block, component, sourcePath);
  });
}

function wireInternalLinks(
  el: HTMLElement,
  app: App,
  sourcePath: string,
  component: Component
): void {
  const handleClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    const link = target?.closest?.("a.internal-link") as HTMLAnchorElement | null;
    if (!link || !el.contains(link)) return;
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    const raw = link.getAttribute("data-href") || link.getAttribute("href");
    if (!raw) return;
    let href: string;
    try {
      href = decodeURIComponent(raw);
    } catch {
      href = raw;
    }
    openVaultPath(app, href, { sourcePath, pane: Keymap.isModEvent(e) });
  };
  el.addEventListener("click", handleClick);
  el.addEventListener("auxclick", handleClick);
  component.register(() => {
    el.removeEventListener("click", handleClick);
    el.removeEventListener("auxclick", handleClick);
  });
}

function wireContextMenus(
  el: HTMLElement,
  app: App,
  sourcePath: string,
  component: Component
): void {
  const handleContextMenu = (e: MouseEvent): void => {
    const target = e.target as HTMLElement;
    const menu =
      (target.tagName === "IMG" && imageMenu(app, target as HTMLImageElement, sourcePath)) ||
      externalLinkMenu(target);
    if (!menu) return;
    e.preventDefault();
    menu.showAtMouseEvent(e);
  };
  el.addEventListener("contextmenu", handleContextMenu);
  component.register(() => el.removeEventListener("contextmenu", handleContextMenu));
}

// With Obsidian's Web Viewer on, reply links open inside Obsidian, where some sign-ins fail, so a
// right-click offers the system browser without turning the Web Viewer off. https://github.com/Brevilabs/obsidian-copilot-private/issues/1166
function externalLinkMenu(target: HTMLElement): Menu | null {
  const link = target.closest<HTMLAnchorElement>("a.external-link");
  if (!link || !getElectronShell()?.openExternal) return null;
  const url = link.href;
  return new Menu().addItem(openInSystemBrowserItem(url)).addItem((item) =>
    item
      .setTitle("Copy link")
      .setIcon("link")
      .onClick(() => {
        navigator.clipboard
          .writeText(url)
          .catch((err) => logError("[Links] could not copy the link:", err));
      })
  );
}

// Reply images had no way to be copied out of the chat or opened at full size. https://github.com/Brevilabs/obsidian-copilot-private/issues/1168
function imageMenu(app: App, img: HTMLImageElement, sourcePath: string): Menu | null {
  const embedSrc = img.closest(".internal-embed.image-embed")?.getAttribute("src");
  const file = embedSrc
    ? app.metadataCache.getFirstLinkpathDest(getLinkpath(embedSrc), sourcePath)
    : null;
  if (file) {
    return copyImageMenu(() => app.vault.readBinary(file)).addItem((item) =>
      item
        .setTitle("Open in new tab")
        .setIcon("file-image")
        .onClick(() => void openFileInTab(app, file, "tab"))
    );
  }
  const url = img.src;
  if (!/^https?:/i.test(url)) return null;
  const menu = copyImageMenu(() => requestUrl(url).arrayBuffer);
  if (getElectronShell()?.openExternal) menu.addItem(openInSystemBrowserItem(url));
  return menu;
}

function openInSystemBrowserItem(url: string): (item: MenuItem) => void {
  return (item) =>
    item
      .setTitle("Open in default browser")
      .setIcon("external-link")
      .onClick(() => {
        getElectronShell()
          ?.openExternal?.(url)
          .catch((err) => logError("[Links] could not open the system browser:", err));
      });
}

function copyImageMenu(readBytes: () => Promise<ArrayBuffer>): Menu {
  return new Menu().addItem((item) =>
    item
      .setTitle("Copy image")
      .setIcon("copy")
      .onClick(() => {
        navigator.clipboard
          .write([new ClipboardItem({ "image/png": readBytes().then(toPng) })])
          .catch((err) => logError("[Images] could not copy the image:", err));
      })
  );
}

async function toPng(bytes: ArrayBuffer): Promise<Blob> {
  const bitmap = await createImageBitmap(new Blob([bytes]));
  try {
    const canvas = createEl("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("Could not encode the image.");
    return png;
  } finally {
    bitmap.close();
  }
}
