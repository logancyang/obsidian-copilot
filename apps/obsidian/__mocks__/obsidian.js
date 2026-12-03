import { parse as parseYamlString, stringify as stringifyYamlObject } from "yaml";

const FRONTMATTER_BLOCK = /^---\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m;

function getFrontMatterInfo(content) {
  const match = content.startsWith("---") ? FRONTMATTER_BLOCK.exec(content) : null;
  if (!match || match.index !== 0) {
    return { exists: false, frontmatter: "", from: 0, to: 0, contentStart: 0 };
  }
  const from = match[0].indexOf("\n") + 1;
  return {
    exists: true,
    frontmatter: match[1],
    from,
    to: from + match[1].length,
    contentStart: match[0].length,
  };
}

let requestUrlImpl = jest.fn().mockResolvedValue({
  status: 200,
  text: "",
  json: undefined,
  arrayBuffer: new ArrayBuffer(0),
  headers: {},
});

module.exports = {
  Keymap: {
    isModEvent: (event) =>
      Boolean(event && (event.metaKey || event.ctrlKey || event.button === 1)) && "tab",
  },
  moment: jest.requireActual("moment"),
  requestUrl: (...args) => requestUrlImpl(...args),
  __setRequestUrlImpl: (impl) => {
    requestUrlImpl = impl;
  },
  Vault: jest.fn().mockImplementation(() => {
    return {
      getMarkdownFiles: jest.fn().mockImplementation(() => {
        return [
          { path: "test/test2/note1.md" },
          { path: "test/note2.md" },
          { path: "test2/note3.md" },
          { path: "note4.md" },
        ];
      }),
      cachedRead: jest.fn().mockImplementation((file) => {
        const fileContents = {
          "test/test2/note1.md": "---\ntags: [Tag1, tag2]\n---\nContent of note1",
          "test/note2.md": "---\ntags: [tag2, tag3]\n---\nContent of note2",
          "test2/note3.md": "something else ---\ntags: [false_tag]\n---\nContent of note3",
          "note4.md": "---\ntags: [tag1, Tag4]\n---\nContent of note4",
        };
        return Promise.resolve(fileContents[file.path]);
      }),
    };
  }),
  Platform: {
    isDesktop: true,
    isDesktopApp: true,
    isMobile: false,
    isWin: false,
    isMacOS: false,
    isIosApp: false,
  },
  FileSystemAdapter: class FileSystemAdapter {
    constructor(basePath = "/vault") {
      this._basePath = basePath;
      this.read = jest.fn();
      this.write = jest.fn();
      this.exists = jest.fn().mockResolvedValue(true);
      this.mkdir = jest.fn().mockResolvedValue(undefined);
      this.list = jest.fn().mockResolvedValue({ files: [], folders: [] });
      this.remove = jest.fn().mockResolvedValue(undefined);
    }
    getBasePath() {
      return this._basePath;
    }
    getFullPath(p) {
      const rel = String(p).replace(/\\/g, "/").replace(/^\/+/, "");
      return rel ? `${this._basePath}/${rel}` : this._basePath;
    }
  },
  normalizePath: (p) => String(p).replace(/\\\\/g, "/").replace(/\/+/g, "/"),
  parseYaml: jest.fn().mockImplementation((content) => {
    return parseYamlString(content);
  }),
  stringifyYaml: (value) => stringifyYamlObject(value),
  getFrontMatterInfo,
  Modal: class Modal {
    constructor(app) {
      this.app = app;
      const doc = window.document;
      this.containerEl = doc.createElement("div");
      this.containerEl.className = "modal-container";
      this.modalEl = this.containerEl.appendChild(doc.createElement("div"));
      this.modalEl.className = "modal";
      this.headerEl = this.modalEl.appendChild(doc.createElement("div"));
      this.headerEl.className = "modal-header";
      this.titleEl = this.headerEl.appendChild(doc.createElement("div"));
      this.titleEl.className = "modal-title";
      this.contentEl = this.modalEl.appendChild(doc.createElement("div"));
      this.contentEl.className = "modal-content";
      this.open = jest.fn();
      this.close = jest.fn();
      this.onOpen = jest.fn();
      this.onClose = jest.fn();
    }
  },
  Component: class Component {
    load() {}
    unload() {}
    register() {}
  },
  FuzzySuggestModal: class FuzzySuggestModal {
    constructor(app) {
      this.app = app;
      this.open = jest.fn();
      this.close = jest.fn();
      this.setPlaceholder = jest.fn();
    }
  },
  SuggestModal: class SuggestModal {
    constructor(app) {
      this.app = app;
      this.limit = 100;
      const doc = window.document;
      this.modalEl = doc.createElement("div");
      const inputContainer = this.modalEl.appendChild(doc.createElement("div"));
      inputContainer.className = "prompt-input-container";
      this.inputEl = inputContainer.appendChild(doc.createElement("input"));
      // Stands in for Obsidian's undocumented result list, which AI boost re-sorts in place.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
      this.chooser = {
        values: null,
        selectedItem: 0,
        setSuggestions(values) {
          this.values = values;
          this.selectedItem = 0;
        },
        setSelectedItem(index) {
          this.selectedItem = index;
        },
      };
      this.scope = { register: jest.fn() };
      this.selectActiveSuggestion = jest.fn();
      this.open = jest.fn();
      this.close = jest.fn();
      this.setPlaceholder = jest.fn();
    }
    onOpen() {}
    onClose() {}
  },
  ToggleComponent: class ToggleComponent {
    constructor(containerEl) {
      this.toggleEl = containerEl.appendChild(window.document.createElement("div"));
      this.toggleEl.className = "checkbox-container";
      this.value = false;
      this.changeCallback = null;
      this.toggleEl.addEventListener("click", () => this.setValue(!this.value));
    }
    setValue(on) {
      const changed = this.value !== on;
      this.value = on;
      this.toggleEl.classList.toggle("is-enabled", on);
      if (changed && this.changeCallback) this.changeCallback(on);
      return this;
    }
    getValue() {
      return this.value;
    }
    setTooltip(tooltip) {
      this.toggleEl.setAttribute("aria-label", tooltip);
      return this;
    }
    onChange(callback) {
      this.changeCallback = callback;
      return this;
    }
  },
  getAllTags: (cache) => {
    const raw = cache?.frontmatter?.tags ?? cache?.frontmatter?.tag;
    const frontmatterTags = Array.isArray(raw)
      ? raw
      : typeof raw === "string"
        ? raw.split(/[,\s]+/)
        : [];
    const tags = frontmatterTags
      .filter((tag) => typeof tag === "string" && tag.trim())
      .map((tag) => (tag.startsWith("#") ? tag.trim() : `#${tag.trim()}`));
    for (const { tag } of cache?.tags ?? []) tags.push(tag);
    return tags;
  },
  App: jest.fn().mockImplementation(() => ({
    workspace: {
      getActiveFile: jest.fn(),
    },
    vault: {
      read: jest.fn(),
    },
  })),
  ItemView: class ItemView {
    constructor(leaf) {
      this.leaf = leaf;
      this.app = leaf?.app;
      this.containerEl = window.document.createElement("div");
      this.containerEl.createDiv({ cls: "view-header" });
      this.containerEl.createDiv({ cls: "view-content" });
      this.registered = [];
    }
    register(cb) {
      this.registered.push(cb);
    }
  },
  Notice: jest.fn().mockImplementation(function (message) {
    this.message = message;
    this.noticeEl = window.document.createElement("div");
    this.hide = jest.fn();
  }),
  TFile: jest.fn().mockImplementation(function (path = "") {
    this.path = path;
    this.name = path.split("/").pop();
    this.basename = this.name.replace(/\.[^/.]+$/, "");
    this.extension = path.split(".").pop();
  }),
  TFolder: jest.fn().mockImplementation(function (path) {
    this.path = path || "";
    this.name = this.path.split("/").pop() || "";
  }),
  WorkspaceLeaf: jest.fn().mockImplementation(function () {
    this.view = null;
    this.setViewState = jest.fn();
    this.detach = jest.fn();
    this.getViewState = jest.fn().mockReturnValue({});
  }),
};

window.app = {
  vault: {
    getAbstractFileByPath: jest.fn().mockReturnValue({
      name: "test-file.md",
      path: "test-file.md",
    }),
    read: jest.fn().mockResolvedValue("test content"),
    modify: jest.fn().mockResolvedValue(undefined),
    getMarkdownFiles: jest.fn().mockReturnValue([]),
    getAllLoadedFiles: jest.fn().mockReturnValue([]),
  },
  workspace: {
    getActiveFile: jest.fn().mockReturnValue(null),
    getLeaf: jest.fn().mockReturnValue({
      openFile: jest.fn().mockResolvedValue(undefined),
    }),
  },
  metadataCache: {
    getFirstLinkpathDest: jest.fn().mockReturnValue(null),
    getFileCache: jest.fn().mockReturnValue(null),
  },
  fileManager: {
    trashFile: jest.fn().mockResolvedValue(undefined),
  },
};
