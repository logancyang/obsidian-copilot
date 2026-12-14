import { mockTFile } from "@/__tests__/mockObsidian";
import type { MiyoFolderEntry } from "@/miyo/MiyoClient";
import { checkMiyoMap, openMiyoMapFile } from "@/miyo/miyoMap";
import type { MiyoMapStatus } from "@/miyo/ui/MiyoMapPanel";
import { openFileInTab } from "@/utils/openVaultPath";
import { __resetVaultBaseCache } from "@/utils/vaultPath";
import * as obsidianModule from "obsidian";
import { type App, FileSystemAdapter, Notice, type TFile } from "obsidian";

jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));
jest.mock("@/utils/openVaultPath", () => ({ openFileInTab: jest.fn(async () => undefined) }));
const mockRealPaths: Record<string, string> = {};
jest.mock("@/utils/desktopRuntime", () => ({
  isDesktopRuntime: () => true,
  requireNodeModule: () => ({ realpathSync: (path: string) => mockRealPaths[path] ?? path }),
}));

const BASE_URL = "http://127.0.0.1:8742";
const { __setRequestUrlImpl: setRequestUrlImpl } = obsidianModule as unknown as {
  __setRequestUrlImpl: (impl: unknown) => void;
};
const FsAdapter = FileSystemAdapter as unknown as new (basePath: string) => FileSystemAdapter;

describe("miyoMap", () => {
  describe("checkMiyoMap()", () => {
    const discovery = { resolveBaseUrl: jest.fn<Promise<string | null>, [object?]>() };
    const answerWith = (status: number) =>
      setRequestUrlImpl(jest.fn().mockResolvedValue({ status }));

    beforeEach(() => {
      discovery.resolveBaseUrl.mockReset().mockResolvedValue(BASE_URL);
    });
    afterEach(() => {
      jest.useRealTimers();
      setRequestUrlImpl(jest.fn().mockResolvedValue({ status: 200 }));
    });

    it("is live at Miyo's address when Miyo serves the Map", async () => {
      const request = jest.fn().mockResolvedValue({ status: 200 });
      setRequestUrlImpl(request);

      await expect(checkMiyoMap(null, discovery)).resolves.toEqual({
        kind: "live",
        baseUrl: BASE_URL,
      });
      expect(request).toHaveBeenCalledWith({ url: `${BASE_URL}/map`, throw: false });
    });

    it("looks this computer's Miyo up again on every check, so a Miyo that restarts on another port is found", async () => {
      answerWith(200);

      await checkMiyoMap(null, discovery);

      expect(discovery.resolveBaseUrl).toHaveBeenCalledWith({ forceRefresh: true });
    });

    it("is outdated when a Miyo from before the Map page answers 501 — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", async () => {
      answerWith(501);

      await expect(checkMiyoMap(null, discovery)).resolves.toEqual({ kind: "outdated" });
    });

    it("is off when nothing listens at Miyo's address, even if the Map was live before", async () => {
      setRequestUrlImpl(jest.fn().mockRejectedValue(new Error("net::ERR_CONNECTION_REFUSED")));

      await expect(checkMiyoMap({ kind: "live", baseUrl: BASE_URL }, discovery)).resolves.toEqual({
        kind: "off",
      });
    });

    it("is off when another program answers at Miyo's address", async () => {
      answerWith(404);

      await expect(checkMiyoMap(null, discovery)).resolves.toEqual({ kind: "off" });
    });

    it("is off when Miyo's address cannot be read — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", async () => {
      discovery.resolveBaseUrl.mockResolvedValue(null);

      await expect(checkMiyoMap(null, discovery)).resolves.toEqual({ kind: "off" });
    });

    it.each<[string, MiyoMapStatus | null, MiyoMapStatus]>([
      [
        "keeps the live Map",
        { kind: "live", baseUrl: BASE_URL },
        { kind: "live", baseUrl: BASE_URL },
      ],
      ["is off on the first check", null, { kind: "off" }],
    ])(
      "%s when Miyo is too busy to answer in time — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104",
      async (_, previous, expected) => {
        jest.useFakeTimers();
        setRequestUrlImpl(jest.fn(() => new Promise(() => undefined)));

        const check = checkMiyoMap(previous, discovery);
        await jest.advanceTimersByTimeAsync(4_000);

        await expect(check).resolves.toEqual(expected);
      }
    );
  });

  describe("openMiyoMapFile()", () => {
    const note = mockTFile({ path: "Ideas/Tea.md" });
    const appAt = (vaultBase: string, files: TFile[] = [note]): App =>
      ({
        vault: {
          adapter: new FsAdapter(vaultBase),
          getAbstractFileByPath: (path: string) => files.find((file) => file.path === path) ?? null,
        },
      }) as unknown as App;
    const clientWith = (folders: Record<string, string>) => ({
      getFolder: jest.fn(
        async (_: string, name: string): Promise<MiyoFolderEntry | null> =>
          name in folders ? { path: name, absolute_path: folders[name] } : null
      ),
    });
    const notices = () => jest.mocked(Notice).mock.calls.map(([message]) => message);

    beforeEach(() => {
      __resetVaultBaseCache();
      jest.mocked(Notice).mockClear();
      jest.mocked(openFileInTab).mockClear();
      for (const path of Object.keys(mockRealPaths)) delete mockRealPaths[path];
    });

    it.each([
      ["the vault itself", "/Users/me/Vault", "/Users/me/Vault", "Vault/Ideas/Tea.md"],
      ["the vault under another name", "/Users/me/Vault", "/Users/me/Vault", "Notes/Ideas/Tea.md"],
      ["a folder that holds the vault", "/Users/me/Vault", "/Users/me", "me/Vault/Ideas/Tea.md"],
      ["a folder in the vault", "/Users/me/Vault", "/Users/me/Vault/Ideas", "Ideas/Tea.md"],
      ["a vault on Windows", "C:\\Users\\me\\Vault", "C:\\Users\\me\\Vault", "Vault/Ideas/Tea.md"],
    ])("opens the note when Miyo's folder is %s", async (_, vaultBase, folderPath, miyoPath) => {
      const app = appAt(vaultBase);
      const client = clientWith({ [miyoPath.split("/")[0]]: folderPath });

      await openMiyoMapFile(app, client, BASE_URL, miyoPath);

      expect(openFileInTab).toHaveBeenCalledWith(app, note);
      expect(notices()).toEqual([]);
    });

    it("opens the note when the vault is opened through a symlink — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", async () => {
      mockRealPaths["/Users/me/Vault"] = "/Volumes/Work/Vault";
      const app = appAt("/Users/me/Vault");

      await openMiyoMapFile(
        app,
        clientWith({ Vault: "/Volumes/Work/Vault" }),
        BASE_URL,
        "Vault/Ideas/Tea.md"
      );

      expect(openFileInTab).toHaveBeenCalledWith(app, note);
    });

    it("names the Miyo folder of a file outside the vault, even when the vault has a note at the same path — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", async () => {
      await openMiyoMapFile(
        appAt("/Users/me/Vault"),
        clientWith({ Work: "/Users/me/Work" }),
        BASE_URL,
        "Work/Ideas/Tea.md"
      );

      expect(openFileInTab).not.toHaveBeenCalled();
      expect(notices()).toEqual([
        'This file is outside this vault. It is in the Miyo folder "Work".',
      ]);
    });

    it("says so when the note was deleted after the Map was drawn — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", async () => {
      await openMiyoMapFile(
        appAt("/Users/me/Vault", []),
        clientWith({ Vault: "/Users/me/Vault" }),
        BASE_URL,
        "Vault/Ideas/Tea.md"
      );

      expect(openFileInTab).not.toHaveBeenCalled();
      expect(notices()).toEqual(["This file is no longer in the vault."]);
    });

    it("says the file could not be opened when Miyo stops before it answers — https://github.com/Brevilabs/obsidian-copilot-private/issues/1104", async () => {
      const client = { getFolder: jest.fn().mockRejectedValue(new Error("refused")) };

      await openMiyoMapFile(appAt("/Users/me/Vault"), client, BASE_URL, "Vault/Ideas/Tea.md");

      expect(notices()).toEqual(["Could not open this file. Check that Miyo is running."]);
    });
  });
});
