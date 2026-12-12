jest.mock("@/miyo/miyoStatusStore", () => ({
  isMiyoAvailableForCapability: jest.fn(),
  getMiyoStatusSnapshot: jest.fn(),
  refreshMiyoStatus: jest.fn(),
}));

const mockGetVaultBase = jest.fn();
let mockFolderNotRegisteredListener: ((folderName: string | undefined) => void) | undefined;
jest.mock("@/miyo/MiyoClient", () => ({
  ...jest.requireActual<typeof import("@/miyo/MiyoClient")>("@/miyo/MiyoClient"),
  subscribeToMiyoFolderNotRegistered: (listener: (folderName: string | undefined) => void) => {
    mockFolderNotRegisteredListener = listener;
    return () => {
      mockFolderNotRegisteredListener = undefined;
    };
  },
}));
jest.mock("@/utils/vaultPath", () => ({
  getVaultBase: (...args: unknown[]): unknown => mockGetVaultBase(...args),
}));

import { Platform, type App } from "obsidian";
import { type CopilotSettings, setSettings } from "@/settings/model";
import {
  canProcessDocumentsWithMiyo,
  getExtraSearchFolderOptions,
  getMiyoFilePath,
  getMiyoFolderName,
  getSearchBackend,
  getVaultRelativeMiyoPath,
  isCurrentVaultMiyoPath,
  isLocalMiyoUrl,
  miyoChunkBody,
  isMiyoParseActive,
  isMiyoSearchActive,
  refreshMiyoFolderName,
  subscribeToMiyoFolderName,
  watchMiyoFolderName,
} from "@/miyo/miyoUtils";
import {
  getMiyoStatusSnapshot,
  isMiyoAvailableForCapability,
  refreshMiyoStatus,
} from "@/miyo/miyoStatusStore";

const capSettings = (over: Partial<CopilotSettings>): CopilotSettings =>
  ({ enableMiyo: false, miyoServerUrl: "", ...over }) as CopilotSettings;

const buildApp = (vaultName: string): App =>
  ({
    vault: {
      getName: () => vaultName,
    },
  }) as unknown as App;

describe("miyoUtils", () => {
  describe("getMiyoFolderName()", () => {
    it("uses the vault folder name before Miyo has resolved one, even when an adapter exposes an absolute path", () => {
      const folderName = getMiyoFolderName({
        vault: {
          getName: () => "graham-essays-main",
          adapter: {
            getBasePath: () => "\\\\Mac\\Home\\Downloads\\graham-essays-main",
          },
        },
      } as unknown as App);

      expect(folderName).toBe("graham-essays-main");
    });
  });

  describe("refreshMiyoFolderName()", () => {
    const BASE_URL = "http://127.0.0.1:8742";
    const app = buildApp("Vedas");
    const miyoWithFolder = (name: string | null) => ({
      resolveBaseUrl: jest.fn().mockResolvedValue(BASE_URL),
      getFolder: jest.fn().mockResolvedValue(name === null ? null : { path: name }),
    });

    beforeEach(() => {
      (Platform as { isMobile: boolean }).isMobile = false;
      setSettings({ enableMiyo: true, miyoConnectionMode: "local", miyoServerUrl: "" });
      mockGetVaultBase.mockReturnValue("/Users/me/Vedas");
    });

    afterEach(async () => {
      await refreshMiyoFolderName(app, miyoWithFolder(null));
      setSettings({ enableMiyo: false });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 looks the vault up by its absolute path and makes Miyo's name for it the vault's Miyo folder name", async () => {
      const miyo = miyoWithFolder("Notes");

      await refreshMiyoFolderName(app, miyo);

      expect(miyo.getFolder).toHaveBeenCalledWith(BASE_URL, "/Users/me/Vedas");
      expect(getMiyoFolderName(app)).toBe("Notes");
      expect(getMiyoFilePath(app, "daily/today.md")).toBe("Notes/daily/today.md");
      expect(getVaultRelativeMiyoPath(app, "Notes/daily/today.md")).toBe("daily/today.md");
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 falls back to the vault's name when Miyo has no folder at the vault's path, as on another computer", async () => {
      await refreshMiyoFolderName(app, miyoWithFolder("Notes"));

      await refreshMiyoFolderName(app, miyoWithFolder(null));

      expect(getMiyoFolderName(app)).toBe("Vedas");
    });

    it("uses the vault's name without asking Miyo when Miyo is off or the vault has no absolute path", async () => {
      const miyo = miyoWithFolder("Notes");
      setSettings({ enableMiyo: false });
      await refreshMiyoFolderName(app, miyo);
      setSettings({ enableMiyo: true });
      mockGetVaultBase.mockReturnValue(null);
      await refreshMiyoFolderName(app, miyo);

      expect(miyo.getFolder).not.toHaveBeenCalled();
      expect(getMiyoFolderName(app)).toBe("Vedas");
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 keeps the newest lookup's answer when an older one, such as against a Miyo the user just left, finishes last", async () => {
      let answerOldLookup: (folder: { path: string }) => void = () => {};
      const oldMiyo = miyoWithFolder(null);
      oldMiyo.getFolder.mockReturnValue(
        new Promise((resolve) => {
          answerOldLookup = resolve;
        })
      );
      const oldLookup = refreshMiyoFolderName(app, oldMiyo);
      await refreshMiyoFolderName(app, miyoWithFolder("Vault"));

      answerOldLookup({ path: "Notes" });
      await oldLookup;

      expect(getMiyoFolderName(app)).toBe("Vault");
    });

    it("rejects with the lookup's error and keeps the last known name when Miyo cannot answer", async () => {
      await refreshMiyoFolderName(app, miyoWithFolder("Notes"));
      const offline = miyoWithFolder(null);
      offline.getFolder.mockRejectedValue(new Error("offline"));

      await expect(refreshMiyoFolderName(app, offline)).rejects.toThrow("offline");
      expect(getMiyoFolderName(app)).toBe("Notes");
    });
  });

  describe("subscribeToMiyoFolderName()", () => {
    const app = buildApp("Vedas");
    const miyoWithFolder = (name: string | null) => ({
      resolveBaseUrl: jest.fn().mockResolvedValue("http://127.0.0.1:8742"),
      getFolder: jest.fn().mockResolvedValue(name === null ? null : { path: name }),
    });

    beforeEach(() => {
      (Platform as { isMobile: boolean }).isMobile = false;
      setSettings({ enableMiyo: true, miyoConnectionMode: "local", miyoServerUrl: "" });
      mockGetVaultBase.mockReturnValue("/Users/me/Vedas");
    });

    afterEach(async () => {
      await refreshMiyoFolderName(app, miyoWithFolder(null));
      setSettings({ enableMiyo: false });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 tells subscribers each time a lookup changes the vault's Miyo folder name", async () => {
      const listener = jest.fn();
      const unsubscribe = subscribeToMiyoFolderName(listener);

      await refreshMiyoFolderName(app, miyoWithFolder("Notes"));
      expect(listener).toHaveBeenCalledTimes(1);
      await refreshMiyoFolderName(app, miyoWithFolder(null));
      expect(listener).toHaveBeenCalledTimes(2);
      unsubscribe();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 stays quiet while a lookup runs and when it confirms the name in use, so a request Miyo keeps rejecting cannot make Relevant Notes ask again in a loop", async () => {
      await refreshMiyoFolderName(app, miyoWithFolder("Notes"));
      const listener = jest.fn();
      const unsubscribe = subscribeToMiyoFolderName(listener);

      const lookup = refreshMiyoFolderName(app, miyoWithFolder("Notes"));
      expect(getMiyoFolderName(app)).toBe("Notes");
      await lookup;

      expect(listener).not.toHaveBeenCalled();
      unsubscribe();
    });

    it("stays quiet when a lookup leaves the name as it was, as for a vault Miyo knows by its own name", async () => {
      const listener = jest.fn();
      const unsubscribe = subscribeToMiyoFolderName(listener);

      await refreshMiyoFolderName(app, miyoWithFolder(null));

      expect(listener).not.toHaveBeenCalled();
      unsubscribe();
    });

    it("stops telling a subscriber once it unsubscribes", async () => {
      const listener = jest.fn();
      subscribeToMiyoFolderName(listener)();

      await refreshMiyoFolderName(app, miyoWithFolder("Notes"));

      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe("watchMiyoFolderName()", () => {
    const BASE_URL = "http://127.0.0.1:8742";
    const app = buildApp("Vedas");
    const miyoWithFolder = (name: string | null) => ({
      resolveBaseUrl: jest.fn().mockResolvedValue(BASE_URL),
      getFolder: jest.fn().mockResolvedValue(name === null ? null : { path: name }),
    });
    let stopWatching: () => void = () => {};

    beforeEach(() => {
      (Platform as { isMobile: boolean }).isMobile = false;
      setSettings({ enableMiyo: true, miyoConnectionMode: "local", miyoServerUrl: "" });
      mockGetVaultBase.mockReturnValue("/Users/me/Vedas");
    });

    afterEach(async () => {
      stopWatching();
      await refreshMiyoFolderName(app, miyoWithFolder(null));
      setSettings({ enableMiyo: false });
    });

    it("looks the vault's folder up as soon as it starts watching", () => {
      const miyo = miyoWithFolder("Notes");

      stopWatching = watchMiyoFolderName(app, miyo);

      expect(miyo.resolveBaseUrl).toHaveBeenCalledTimes(1);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 looks again on the new Miyo when the Miyo address changes, so the old Miyo's name is replaced by the new one's answer", async () => {
      const miyo = miyoWithFolder("Notes");
      stopWatching = watchMiyoFolderName(app, miyo);
      await refreshMiyoFolderName(app, miyo);
      miyo.resolveBaseUrl.mockClear();

      setSettings({ miyoConnectionMode: "remote", miyoServerUrl: "http://miyo.remote:8742" });

      expect(miyo.resolveBaseUrl).toHaveBeenCalledWith("http://miyo.remote:8742");
    });

    it("ignores settings changes that leave Miyo's switch and address alone", () => {
      const miyo = miyoWithFolder("Notes");
      stopWatching = watchMiyoFolderName(app, miyo);
      miyo.resolveBaseUrl.mockClear();

      setSettings({ debug: true });

      expect(miyo.resolveBaseUrl).not.toHaveBeenCalled();
      setSettings({ debug: false });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 looks again when Miyo rejects the vault's folder name, as after the folder is renamed in Miyo, and not when it rejects another folder", () => {
      const miyo = miyoWithFolder("Notes");
      stopWatching = watchMiyoFolderName(app, miyo);
      miyo.resolveBaseUrl.mockClear();

      mockFolderNotRegisteredListener?.("Research");
      expect(miyo.resolveBaseUrl).not.toHaveBeenCalled();

      mockFolderNotRegisteredListener?.("Vedas");
      expect(miyo.resolveBaseUrl).toHaveBeenCalledTimes(1);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 looks again when Miyo rejects a request as an unknown folder without naming it, as Relevant Notes' chat retrieval does after a rename", () => {
      const miyo = miyoWithFolder("Notes");
      stopWatching = watchMiyoFolderName(app, miyo);
      miyo.resolveBaseUrl.mockClear();

      mockFolderNotRegisteredListener?.(undefined);

      expect(miyo.resolveBaseUrl).toHaveBeenCalledTimes(1);
    });

    it("stops looking again once watching stops", () => {
      const miyo = miyoWithFolder("Notes");
      watchMiyoFolderName(app, miyo)();
      miyo.resolveBaseUrl.mockClear();

      setSettings({ miyoConnectionMode: "remote", miyoServerUrl: "http://miyo.remote:8742" });
      mockFolderNotRegisteredListener?.("Vedas");

      expect(miyo.resolveBaseUrl).not.toHaveBeenCalled();
    });
  });

  describe("getVaultRelativeMiyoPath()", () => {
    it("strips the current vault folder-name prefix", () => {
      expect(getVaultRelativeMiyoPath(buildApp("MyVault"), "MyVault/notes/foo.md")).toBe(
        "notes/foo.md"
      );
    });

    it("returns the normalized path unchanged when the prefix matches a different vault", () => {
      expect(getVaultRelativeMiyoPath(buildApp("MyVault"), "OtherVault/notes/foo.md")).toBe(
        "OtherVault/notes/foo.md"
      );
    });

    it("normalizes separators even when the prefix does not match", () => {
      expect(getVaultRelativeMiyoPath(buildApp("MyVault"), "OtherVault\\notes\\foo.md")).toBe(
        "OtherVault/notes/foo.md"
      );
    });

    it("only strips the leading prefix once", () => {
      expect(getVaultRelativeMiyoPath(buildApp("Test"), "Test/Test/foo.md")).toBe("Test/foo.md");
    });

    it("normalizes backslash separators before stripping", () => {
      expect(getVaultRelativeMiyoPath(buildApp("MyVault"), "MyVault\\notes\\foo.md")).toBe(
        "notes/foo.md"
      );
    });

    it("returns the normalized path when the vault folder name is empty", () => {
      expect(getVaultRelativeMiyoPath(buildApp(""), "notes\\foo.md")).toBe("notes/foo.md");
    });
  });

  describe("isCurrentVaultMiyoPath()", () => {
    it("owns a raw path prefixed with the current vault's folder name", () => {
      expect(isCurrentVaultMiyoPath(buildApp("MyVault"), "MyVault/copilot/x.md")).toBe(true);
    });

    it("disowns a raw path prefixed with another folder's name, even one matching a system root", () => {
      expect(isCurrentVaultMiyoPath(buildApp("MyVault"), "copilot/notes/foo.md")).toBe(false);
    });

    it("claims ownership when no folder name is resolvable (conservative: filters still apply)", () => {
      expect(isCurrentVaultMiyoPath(buildApp(""), "notes/foo.md")).toBe(true);
    });
  });

  describe("getMiyoFilePath()", () => {
    it("prefixes the vault folder name to a vault-relative path", () => {
      expect(getMiyoFilePath(buildApp("MyVault"), "notes/foo.md")).toBe("MyVault/notes/foo.md");
    });

    it("normalizes backslash separators before prefixing", () => {
      expect(getMiyoFilePath(buildApp("MyVault"), "notes\\foo.md")).toBe("MyVault/notes/foo.md");
    });

    it("strips a leading slash from the input so the result has no duplicate separator", () => {
      expect(getMiyoFilePath(buildApp("MyVault"), "/notes/foo.md")).toBe("MyVault/notes/foo.md");
    });

    it("round-trips with getVaultRelativeMiyoPath", () => {
      const app = buildApp("MyVault");
      const original = "notes/foo.md";
      expect(getVaultRelativeMiyoPath(app, getMiyoFilePath(app, original))).toBe(original);
    });

    it("returns the normalized path when the vault folder name is empty", () => {
      expect(getMiyoFilePath(buildApp(""), "notes/foo.md")).toBe("notes/foo.md");
    });
  });

  describe("getExtraSearchFolderOptions()", () => {
    it("offers the other Miyo folders in Miyo's order and marks synced chat folders as chats", () => {
      expect(
        getExtraSearchFolderOptions(
          [
            { path: "Research", origin: "user" },
            { path: "ChatGPT", origin: "chat_sync" },
            { path: "Archive" },
          ],
          "Vault"
        )
      ).toEqual([
        { name: "Research", isChat: false },
        { name: "ChatGPT", isChat: true },
        { name: "Archive", isChat: false },
      ]);
    });

    it("leaves out the vault's own folder, which every Current vault search already covers — https://github.com/logancyang/obsidian-copilot/issues/3508", () => {
      expect(
        getExtraSearchFolderOptions([{ path: "Vault" }, { path: "Research" }], "Vault")
      ).toEqual([{ name: "Research", isChat: false }]);
    });

    it("leaves out names the saved folder list would reject and a name two Miyo folders share, which Miyo rejects as ambiguous — https://github.com/logancyang/obsidian-copilot/issues/3508", () => {
      expect(
        getExtraSearchFolderOptions(
          [
            { path: "Research" },
            { path: "Research", origin: "chat_sync" },
            { path: "Notes" },
            { path: "a/b" },
            { path: " Padded " },
            { path: 'say "hi"' },
          ],
          "Vault"
        )
      ).toEqual([{ name: "Notes", isChat: false }]);
    });
  });

  describe("getSearchBackend()", () => {
    afterEach(() => {
      (Platform as { isMobile: boolean }).isMobile = false;
    });

    it("returns 'miyo' when Miyo is enabled on desktop", () => {
      expect(getSearchBackend(capSettings({ enableMiyo: true }))).toBe("miyo");
    });

    it("returns 'keyword' when Miyo is disabled", () => {
      expect(getSearchBackend(capSettings({ enableMiyo: false }))).toBe("keyword");
    });

    it("returns 'keyword' on mobile without a server URL even when Miyo is enabled", () => {
      (Platform as { isMobile: boolean }).isMobile = true;
      expect(getSearchBackend(capSettings({ enableMiyo: true, miyoServerUrl: "" }))).toBe(
        "keyword"
      );
    });

    it("returns 'miyo' on mobile when a server URL is configured", () => {
      (Platform as { isMobile: boolean }).isMobile = true;
      expect(
        getSearchBackend(capSettings({ enableMiyo: true, miyoServerUrl: "http://host:8742" }))
      ).toBe("miyo");
    });
  });

  describe("isMiyoSearchActive()", () => {
    it.each([
      [true, true, true],
      [true, false, false],
      [false, true, false],
      [false, false, false],
    ])(
      "with Miyo connected=%s and the agent search switch=%s the miyo_search tool is active=%s https://github.com/Brevilabs/obsidian-copilot-private/issues/716",
      (enableMiyo, enableMiyoSearchSkill, active) => {
        expect(isMiyoSearchActive({ enableMiyo, enableMiyoSearchSkill })).toBe(active);
      }
    );
  });

  describe("isMiyoParseActive()", () => {
    it.each([
      [true, true, true],
      [true, false, false],
      [false, true, false],
      [false, false, false],
    ])(
      "with Miyo connected=%s and document processing=%s the miyo_parse tool is active=%s https://github.com/Brevilabs/obsidian-copilot-private/issues/740",
      (enableMiyo, enableMiyoDocumentProcessing, active) => {
        expect(isMiyoParseActive({ enableMiyo, enableMiyoDocumentProcessing })).toBe(active);
      }
    );
  });

  describe("canProcessDocumentsWithMiyo()", () => {
    const mockedSnapshot = getMiyoStatusSnapshot as jest.Mock;
    const mockedAvailable = isMiyoAvailableForCapability as jest.Mock;
    const mockedRefresh = refreshMiyoStatus as jest.Mock;
    const miyoSettings = (over: Partial<CopilotSettings> = {}): CopilotSettings =>
      capSettings({ enableMiyo: true, enableMiyoDocumentProcessing: true, ...over });

    beforeEach(() => {
      jest.clearAllMocks();
      mockedSnapshot.mockReturnValue({ documentProcessor: "available" });
      mockedAvailable.mockReturnValue(true);
    });

    it("returns true when Miyo document processing is on and its document processor is available", async () => {
      await expect(canProcessDocumentsWithMiyo(miyoSettings())).resolves.toBe(true);
      expect(mockedRefresh).not.toHaveBeenCalled();
    });

    it("returns false without consulting Miyo when Miyo document processing is off", async () => {
      await expect(
        canProcessDocumentsWithMiyo(miyoSettings({ enableMiyoDocumentProcessing: false }))
      ).resolves.toBe(false);
      expect(mockedRefresh).not.toHaveBeenCalled();
    });

    it("returns false when Miyo document processing is on but Miyo is disabled in settings", async () => {
      await expect(canProcessDocumentsWithMiyo(miyoSettings({ enableMiyo: false }))).resolves.toBe(
        false
      );
    });

    it.each(["unknown", "stale"])(
      "refreshes Miyo status before deciding when the document processor status is %s",
      async (status) => {
        mockedSnapshot.mockReturnValue({ documentProcessor: status });

        await expect(canProcessDocumentsWithMiyo(miyoSettings())).resolves.toBe(true);
        expect(mockedRefresh).toHaveBeenCalledTimes(1);
      }
    );

    it("returns false when the document processor is not available after checking", async () => {
      mockedSnapshot.mockReturnValue({ documentProcessor: "unavailable" });
      mockedAvailable.mockReturnValue(false);

      await expect(canProcessDocumentsWithMiyo(miyoSettings())).resolves.toBe(false);
    });
  });

  describe("miyoChunkBody()", () => {
    it("returns a chunk's note text without the title header Miyo puts above it", () => {
      expect(
        miyoChunkBody("\n\nNOTE TITLE: [[CRM]]\n\nNOTE BLOCK CONTENT:\n\nAnna runs procurement.\n")
      ).toBe("Anna runs procurement.");
    });

    it("returns text without a header as it is, and an empty string when Miyo sent none", () => {
      expect(miyoChunkBody("Anna runs procurement.")).toBe("Anna runs procurement.");
      expect(miyoChunkBody(null)).toBe("");
    });
  });

  describe("isLocalMiyoUrl()", () => {
    it("treats an empty/blank URL as local (discovery)", () => {
      expect(isLocalMiyoUrl("")).toBe(true);
      expect(isLocalMiyoUrl("   ")).toBe(true);
    });

    it("treats loopback hosts as local", () => {
      expect(isLocalMiyoUrl("http://localhost:8742")).toBe(true);
      expect(isLocalMiyoUrl("http://127.0.0.1:8742")).toBe(true);
      expect(isLocalMiyoUrl("http://127.1.2.3:8742")).toBe(true);
      expect(isLocalMiyoUrl("http://[::1]:8742")).toBe(true);
      expect(isLocalMiyoUrl("http://app.localhost:8742")).toBe(true);
    });

    it("treats LAN / public hosts as remote", () => {
      expect(isLocalMiyoUrl("http://192.168.1.10:8742")).toBe(false);
      expect(isLocalMiyoUrl("https://miyo.example.com")).toBe(false);
    });

    it("treats an unparseable URL as remote (safe default)", () => {
      expect(isLocalMiyoUrl("not a url")).toBe(false);
    });
  });
});
