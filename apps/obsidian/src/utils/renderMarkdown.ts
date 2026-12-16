import { logError } from "@/logger";
import { getElectronShell } from "@/utils/electronShell";
import { openVaultPath } from "@/utils/openVaultPath";
import { App, Component, Keymap, MarkdownRenderer, Menu } from "obsidian";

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
  wireExternalLinkMenu(el, component);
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

// With Obsidian's Web Viewer on, reply links open inside Obsidian, where some sign-ins fail, so a
// right-click offers the system browser without turning the Web Viewer off. https://github.com/Brevilabs/obsidian-copilot-private/issues/1166
function wireExternalLinkMenu(el: HTMLElement, component: Component): void {
  const shell = getElectronShell();
  if (!shell?.openExternal) return;
  const handleContextMenu = (e: MouseEvent): void => {
    const target = e.target as HTMLElement | null;
    const link = target?.closest?.("a.external-link") as HTMLAnchorElement | null;
    if (!link || !el.contains(link)) return;
    e.preventDefault();
    const url = link.href;
    new Menu()
      .addItem((item) =>
        item
          .setTitle("Open in default browser")
          .setIcon("external-link")
          .onClick(() => {
            shell
              .openExternal?.(url)
              .catch((err) => logError("[Links] could not open the system browser:", err));
          })
      )
      .addItem((item) =>
        item
          .setTitle("Copy link")
          .setIcon("link")
          .onClick(() => {
            navigator.clipboard
              .writeText(url)
              .catch((err) => logError("[Links] could not copy the link:", err));
          })
      )
      .showAtMouseEvent(e);
  };
  el.addEventListener("contextmenu", handleContextMenu);
  component.register(() => el.removeEventListener("contextmenu", handleContextMenu));
}
