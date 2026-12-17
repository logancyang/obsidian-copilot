import { getElectronShell } from "@/utils/electronShell";
import { openFileInTab } from "@/utils/openVaultPath";
import { openWithSystemDefault } from "@/utils/openWithSystemDefault";
import { renderMarkdown, withoutDataview } from "@/utils/renderMarkdown";
import { __resetVaultBaseCache } from "@/utils/vaultPath";
import { App, FileSystemAdapter, MarkdownRenderer, requestUrl } from "obsidian";

jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));
jest.mock("@/utils/openWithSystemDefault", () => ({ openWithSystemDefault: jest.fn() }));
jest.mock("@/utils/electronShell", () => ({ getElectronShell: jest.fn() }));
jest.mock("@/utils/openVaultPath", () => ({
  ...jest.requireActual<typeof import("@/utils/openVaultPath")>("@/utils/openVaultPath"),
  openFileInTab: jest.fn().mockResolvedValue(undefined),
}));

interface MenuItemStub {
  title: string;
  click: () => void;
}

const shownMenus: MenuItemStub[][] = [];

jest.mock("obsidian", () => ({
  Menu: class Menu {
    private readonly items: MenuItemStub[] = [];
    addItem(build: (item: unknown) => void): this {
      const entry: MenuItemStub = { title: "", click: () => undefined };
      const item = {
        setTitle: (title: string) => ((entry.title = title), item),
        setIcon: () => item,
        onClick: (click: () => void) => ((entry.click = click), item),
      };
      build(item);
      this.items.push(entry);
      return this;
    }
    showAtMouseEvent(): void {
      shownMenus.push(this.items);
    }
  },
  Keymap: jest.requireActual<typeof import("obsidian")>("obsidian").Keymap,
  FileSystemAdapter: class FileSystemAdapter {
    private readonly base: string;
    constructor(base = "/vault") {
      this.base = base;
    }
    getBasePath(): string {
      return this.base;
    }
  },
  Notice: jest.fn(),
  getLinkpath: (linktext: string) => linktext.split("#")[0],
  requestUrl: jest.fn(),
  MarkdownRenderer: { render: jest.fn().mockResolvedValue(undefined) },
}));

const VAULT = "/Users/me/vault";

interface TestApp {
  workspace: { openLinkText: jest.Mock; getActiveFile: () => null };
  vault: { adapter: unknown; getAbstractFileByPath: jest.Mock; readBinary: jest.Mock };
  metadataCache: { getFirstLinkpathDest: jest.Mock };
  plugins: { getPlugin: jest.Mock };
}

function buildApp(dataviewExecute?: jest.Mock): TestApp {
  const adapter = new (FileSystemAdapter as unknown as new (b: string) => unknown)(VAULT);
  return {
    workspace: { openLinkText: jest.fn(), getActiveFile: () => null },
    vault: { adapter, getAbstractFileByPath: jest.fn(() => null), readBinary: jest.fn() },
    metadataCache: { getFirstLinkpathDest: jest.fn(() => null) },
    plugins: {
      getPlugin: jest.fn((id: string) =>
        id === "dataview" && dataviewExecute ? { api: { execute: dataviewExecute } } : null
      ),
    },
  };
}

const DATAVIEW_ISSUE_URL = "https://github.com/logancyang/obsidian-copilot/issues/3988";

function codeBlock(wrapperTag: string, wrapperClass: string, codeClass: string, source: string) {
  const wrapper = document.createElement(wrapperTag);
  wrapper.className = wrapperClass;
  const code = wrapper.appendChild(document.createElement("code"));
  code.className = codeClass;
  code.textContent = source;
  return wrapper;
}

function renderObsidianBlocks(...blocks: HTMLElement[]): void {
  (MarkdownRenderer as unknown as { render: jest.Mock }).render.mockImplementationOnce(
    async (_app: unknown, _markdown: string, el: HTMLElement) => el.replaceChildren(...blocks)
  );
}

function renderDataviewFallbackBlocks(): void {
  renderObsidianBlocks(
    codeBlock("div", "block-language-dataview", "dataview", 'LIST FROM ""'),
    codeBlock("div", "block-language-dataviewjs", "dataview", 'dv.paragraph("hi")')
  );
}

async function clickInternalLink(
  app: TestApp,
  dataHref: string,
  init: MouseEventInit = { button: 0 }
): Promise<void> {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const component = { register: jest.fn() } as unknown as Parameters<typeof renderMarkdown>[4];
  await renderMarkdown(app as unknown as App, "irrelevant", el, "source.md", component);
  const a = document.createElement("a");
  a.className = "internal-link";
  a.setAttribute("data-href", dataHref);
  el.appendChild(a);
  a.dispatchEvent(new MouseEvent("click", { bubbles: true, ...init }));
}

const openExternal = jest.fn().mockResolvedValue(undefined);
const writeText = jest.fn().mockResolvedValue(undefined);

const LINK_MENU_ISSUE_URL = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1166";

async function rightClickLink(className: string, href: string): Promise<MouseEvent> {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const component = { register: jest.fn() } as unknown as Parameters<typeof renderMarkdown>[4];
  await renderMarkdown(buildApp() as unknown as App, "irrelevant", el, "source.md", component);
  const a = document.createElement("a");
  a.className = className;
  a.href = href;
  a.textContent = "the docs";
  el.appendChild(a);
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  a.dispatchEvent(event);
  return event;
}

const IMAGE_MENU_ISSUE_URL = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1168";

const VAULT_IMAGE = { path: "attachments/chart.png" };
const IMAGE_BYTES = new Uint8Array([1, 2, 3]).buffer;
const PNG = new Blob(["png"], { type: "image/png" });

class ClipboardItemStub {
  constructor(readonly items: Record<string, Promise<Blob>>) {}
}

const writeClipboard = jest.fn().mockResolvedValue(undefined);

async function rightClickImage(
  app: TestApp,
  build: (el: HTMLElement) => HTMLImageElement
): Promise<MouseEvent> {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const component = { register: jest.fn() } as unknown as Parameters<typeof renderMarkdown>[4];
  await renderMarkdown(app as unknown as App, "irrelevant", el, "notes/source.md", component);
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  build(el).dispatchEvent(event);
  return event;
}

function vaultEmbed(el: HTMLElement, src: string): HTMLImageElement {
  const embed = el.appendChild(document.createElement("span"));
  embed.className = "internal-embed image-embed";
  embed.setAttribute("src", src);
  const img = embed.appendChild(document.createElement("img"));
  img.src = "app://local/vault/attachments/chart.png";
  return img;
}

function webImage(el: HTMLElement, src: string): HTMLImageElement {
  const img = el.appendChild(document.createElement("img"));
  img.src = src;
  return img;
}

async function copiedImage(): Promise<Blob> {
  const [[item]] = writeClipboard.mock.calls[0] as [[ClipboardItemStub]];
  return item.items["image/png"];
}

function chooseMenuItem(title: string): void {
  const item = shownMenus.at(-1)?.find((entry) => entry.title === title);
  if (!item) throw new Error(`no menu item ${title}`);
  item.click();
}

describe("renderMarkdown", () => {
  describe("renderMarkdown()", () => {
    beforeEach(() => {
      __resetVaultBaseCache();
      jest.clearAllMocks();
      shownMenus.length = 0;
      document.body.innerHTML = "";
      (getElectronShell as jest.Mock).mockReturnValue({ openExternal });
      Object.assign(navigator, { clipboard: { writeText, write: writeClipboard } });
      Object.assign(window, {
        ClipboardItem: ClipboardItemStub,
        createImageBitmap: jest.fn().mockResolvedValue({ width: 4, height: 3, close: jest.fn() }),
      });
      jest
        .spyOn(HTMLCanvasElement.prototype, "getContext")
        .mockReturnValue({ drawImage: jest.fn() } as unknown as RenderingContext);
      jest
        .spyOn(HTMLCanvasElement.prototype, "toBlob")
        .mockImplementation((done: BlobCallback) => done(PNG));
    });

    it("renders through Obsidian with Dataview opted out so a fenced block starting with `=` stays literal (https://github.com/logancyang/obsidian-copilot/issues/3988)", async () => {
      const app = buildApp();
      const el = document.createElement("div");
      const component = { register: jest.fn() } as unknown as Parameters<typeof renderMarkdown>[4];
      const markdown = "```markdown\n==Twinkle==\n```";
      await renderMarkdown(app as unknown as App, markdown, el, "notes/source.md", component);
      expect((MarkdownRenderer as unknown as { render: jest.Mock }).render).toHaveBeenCalledWith(
        app,
        markdown,
        el,
        "notes/source.md?no-dataview",
        component
      );
    });

    it(`runs a dataview block through Dataview with the note's own path when live queries are on, leaving dataviewjs as source, for ${DATAVIEW_ISSUE_URL}`, async () => {
      const execute = jest.fn().mockResolvedValue(undefined);
      const app = buildApp(execute);
      const el = document.createElement("div");
      const component = { register: jest.fn() } as unknown as Parameters<typeof renderMarkdown>[4];
      renderDataviewFallbackBlocks();

      await renderMarkdown(app as unknown as App, "md", el, "notes/source.md", component, true);

      const dataviewBlock = el.querySelector(".block-language-dataview");
      expect(execute).toHaveBeenCalledTimes(1);
      expect(execute).toHaveBeenCalledWith(
        'LIST FROM ""',
        dataviewBlock,
        component,
        "notes/source.md"
      );
      expect(dataviewBlock?.textContent).toBe("");
      expect(el.querySelector(".block-language-dataviewjs")?.textContent).toBe(
        'dv.paragraph("hi")'
      );
    });

    it("leaves a dataview block as source when live queries are not requested", async () => {
      const execute = jest.fn();
      const app = buildApp(execute);
      const el = document.createElement("div");
      const component = { register: jest.fn() } as unknown as Parameters<typeof renderMarkdown>[4];
      renderDataviewFallbackBlocks();

      await renderMarkdown(app as unknown as App, "md", el, "notes/source.md", component);

      expect(execute).not.toHaveBeenCalled();
      expect(el.querySelector(".block-language-dataview")?.textContent).toBe('LIST FROM ""');
    });

    it(`leaves a dataview block as source when Dataview is not enabled, for ${DATAVIEW_ISSUE_URL}`, async () => {
      const app = buildApp();
      const el = document.createElement("div");
      const component = { register: jest.fn() } as unknown as Parameters<typeof renderMarkdown>[4];
      renderObsidianBlocks(codeBlock("pre", "", "language-dataview", 'LIST FROM ""'));

      await renderMarkdown(app as unknown as App, "md", el, "notes/source.md", component, true);

      expect(el.querySelector("pre code.language-dataview")?.textContent).toBe('LIST FROM ""');
    });

    it("opens a clicked internal link with its absolute in-vault path converted to vault-relative", async () => {
      const app = buildApp();
      await clickInternalLink(app, "/Users/me/vault/00_Inbox/Foo.md");
      expect(app.workspace.openLinkText).toHaveBeenCalledWith(
        "00_Inbox/Foo.md",
        "source.md",
        "tab"
      );
      expect(openWithSystemDefault).not.toHaveBeenCalled();
    });

    it("decodes a percent-encoded link target before opening it", async () => {
      const app = buildApp();
      await clickInternalLink(app, "/Users/me/vault/00_Inbox/Foo%20Bar.md");
      expect(app.workspace.openLinkText).toHaveBeenCalledWith(
        "00_Inbox/Foo Bar.md",
        "source.md",
        "tab"
      );
    });

    it("opens the link in a new tab on ctrl-click", async () => {
      const app = buildApp();
      await clickInternalLink(app, "/Users/me/vault/00_Inbox/Foo.md", { button: 0, ctrlKey: true });
      expect(app.workspace.openLinkText).toHaveBeenCalledWith(
        "00_Inbox/Foo.md",
        "source.md",
        "tab"
      );
    });

    it(`opens a right-clicked reply link in the default browser from its menu, for ${LINK_MENU_ISSUE_URL}`, async () => {
      const event = await rightClickLink("external-link", "https://example.com/sign-in");

      expect(event.defaultPrevented).toBe(true);
      expect(shownMenus.at(-1)?.map((item) => item.title)).toEqual([
        "Open in default browser",
        "Copy link",
      ]);
      chooseMenuItem("Open in default browser");
      expect(openExternal).toHaveBeenCalledWith("https://example.com/sign-in");
    });

    it(`copies the link's URL, not its text, from the menu, for ${LINK_MENU_ISSUE_URL}`, async () => {
      await rightClickLink("external-link", "https://example.com/docs");

      chooseMenuItem("Copy link");
      expect(writeText).toHaveBeenCalledWith("https://example.com/docs");
    });

    it("leaves the default menu for a right-clicked internal link", async () => {
      const event = await rightClickLink("internal-link", "https://example.com/");

      expect(event.defaultPrevented).toBe(false);
      expect(shownMenus).toHaveLength(0);
    });

    it(`leaves the default menu when there is no system browser to open, for ${LINK_MENU_ISSUE_URL}`, async () => {
      (getElectronShell as jest.Mock).mockReturnValue(null);

      const event = await rightClickLink("external-link", "https://example.com/");

      expect(event.defaultPrevented).toBe(false);
      expect(shownMenus).toHaveLength(0);
    });

    it(`copies a right-clicked vault image as a PNG and opens it in a new tab, for ${IMAGE_MENU_ISSUE_URL}`, async () => {
      const app = buildApp();
      app.metadataCache.getFirstLinkpathDest.mockReturnValue(VAULT_IMAGE);
      app.vault.readBinary.mockResolvedValue(IMAGE_BYTES);

      const event = await rightClickImage(app, (el) => vaultEmbed(el, "chart.png#small"));

      expect(event.defaultPrevented).toBe(true);
      expect(app.metadataCache.getFirstLinkpathDest).toHaveBeenCalledWith(
        "chart.png",
        "notes/source.md"
      );
      expect(shownMenus.at(-1)?.map((item) => item.title)).toEqual([
        "Copy image",
        "Open in new tab",
      ]);
      chooseMenuItem("Copy image");
      await expect(copiedImage()).resolves.toBe(PNG);
      expect(app.vault.readBinary).toHaveBeenCalledWith(VAULT_IMAGE);
      expect(window.createImageBitmap).toHaveBeenCalledWith(new Blob([IMAGE_BYTES]));
      chooseMenuItem("Open in new tab");
      expect(openFileInTab).toHaveBeenCalledWith(app, VAULT_IMAGE, "tab");
    });

    it(`copies a right-clicked web image as a PNG and opens it in the default browser, for ${IMAGE_MENU_ISSUE_URL}`, async () => {
      (requestUrl as jest.Mock).mockReturnValue({ arrayBuffer: Promise.resolve(IMAGE_BYTES) });

      const event = await rightClickImage(buildApp(), (el) =>
        webImage(el, "https://example.com/chart.png")
      );

      expect(event.defaultPrevented).toBe(true);
      expect(shownMenus.at(-1)?.map((item) => item.title)).toEqual([
        "Copy image",
        "Open in default browser",
      ]);
      chooseMenuItem("Copy image");
      await expect(copiedImage()).resolves.toBe(PNG);
      expect(requestUrl).toHaveBeenCalledWith("https://example.com/chart.png");
      chooseMenuItem("Open in default browser");
      expect(openExternal).toHaveBeenCalledWith("https://example.com/chart.png");
    });

    it(`shows the image menu, not the link menu, for an image inside a web link, for ${IMAGE_MENU_ISSUE_URL}`, async () => {
      await rightClickImage(buildApp(), (el) => {
        const a = el.appendChild(document.createElement("a"));
        a.className = "external-link";
        a.href = "https://example.com/";
        return webImage(a, "https://example.com/chart.png");
      });

      expect(shownMenus).toHaveLength(1);
      expect(shownMenus[0].map((item) => item.title)).toEqual([
        "Copy image",
        "Open in default browser",
      ]);
    });

    it(`offers only Copy image for a web image when there is no system browser, for ${IMAGE_MENU_ISSUE_URL}`, async () => {
      (getElectronShell as jest.Mock).mockReturnValue(null);

      await rightClickImage(buildApp(), (el) => webImage(el, "https://example.com/chart.png"));

      expect(shownMenus.at(-1)?.map((item) => item.title)).toEqual(["Copy image"]);
    });

    it(`treats a web image inside an embedded note as a web image, not as the note, for ${IMAGE_MENU_ISSUE_URL}`, async () => {
      const app = buildApp();
      app.metadataCache.getFirstLinkpathDest.mockReturnValue({ path: "notes/Embedded.md" });

      await rightClickImage(app, (el) => {
        const noteEmbed = el.appendChild(document.createElement("span"));
        noteEmbed.className = "internal-embed markdown-embed";
        noteEmbed.setAttribute("src", "Embedded");
        return webImage(noteEmbed, "https://example.com/chart.png");
      });

      expect(shownMenus.at(-1)?.map((item) => item.title)).toEqual([
        "Copy image",
        "Open in default browser",
      ]);
    });

    it(`keeps the link menu for an image without its own menu inside a web link, for ${IMAGE_MENU_ISSUE_URL}`, async () => {
      await rightClickImage(buildApp(), (el) => {
        const a = el.appendChild(document.createElement("a"));
        a.className = "external-link";
        a.href = "https://example.com/";
        return webImage(a, "data:image/png;base64,AAAA");
      });

      expect(shownMenus.at(-1)?.map((item) => item.title)).toEqual([
        "Open in default browser",
        "Copy link",
      ]);
    });

    it("leaves the default menu for an image that is neither a vault file nor a web address", async () => {
      const event = await rightClickImage(buildApp(), (el) => vaultEmbed(el, "missing.png"));

      expect(event.defaultPrevented).toBe(false);
      expect(shownMenus).toHaveLength(0);
    });
  });

  describe("withoutDataview()", () => {
    it("appends Dataview's no-dataview opt-out marker to a note path", () => {
      expect(withoutDataview("notes/source.md")).toBe("notes/source.md?no-dataview");
    });

    it("returns only the marker when there is no source note", () => {
      expect(withoutDataview("")).toBe("?no-dataview");
    });
  });
});
