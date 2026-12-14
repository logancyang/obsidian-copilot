import {
  __resetVaultBaseCache,
  getVaultBase,
  isAbsolutePath,
  resolveImageSrc,
  toVaultRelative,
} from "@/utils/vaultPath";
import { FileSystemAdapter, TFile, TFolder, type App } from "obsidian";

const FsAdapter = FileSystemAdapter as unknown as new (basePath: string) => FileSystemAdapter;
const appWith = (adapter: unknown): App => ({ vault: { adapter } }) as unknown as App;

describe("vaultPath", () => {
  describe("getVaultBase()", () => {
    beforeEach(() => __resetVaultBaseCache());

    it("returns the desktop vault's base path without a trailing separator", () => {
      expect(getVaultBase(appWith(new FsAdapter("/Users/me/vault/")))).toBe("/Users/me/vault");
    });

    it("returns null when the vault adapter has no filesystem base path", () => {
      expect(getVaultBase(appWith({}))).toBeNull();
    });

    it("keeps returning the first resolved base until the cache is reset", () => {
      expect(getVaultBase(appWith(new FsAdapter("/Users/me/first")))).toBe("/Users/me/first");
      expect(getVaultBase(appWith(new FsAdapter("/Users/me/second")))).toBe("/Users/me/first");

      __resetVaultBaseCache();

      expect(getVaultBase(appWith(new FsAdapter("/Users/me/second")))).toBe("/Users/me/second");
    });
  });

  describe("toVaultRelative()", () => {
    const base = "/Users/me/vault";

    it("converts an absolute path inside the vault to a relative path", () => {
      expect(toVaultRelative("/Users/me/vault/notes/a.md", base)).toBe("notes/a.md");
    });

    it("returns the original path when it is outside the vault", () => {
      expect(toVaultRelative("/Users/me/other/x.md", base)).toBe("/Users/me/other/x.md");
    });

    it("leaves already-relative paths unchanged", () => {
      expect(toVaultRelative("notes/a.md", base)).toBe("notes/a.md");
    });

    it("returns the original path when no vault base is known", () => {
      expect(toVaultRelative("/Users/me/vault/notes/a.md", null)).toBe(
        "/Users/me/vault/notes/a.md"
      );
    });

    it("returns the original path when input is empty", () => {
      expect(toVaultRelative("", base)).toBe("");
    });

    it("returns the original path when it is the vault root itself", () => {
      expect(toVaultRelative("/Users/me/vault", base)).toBe("/Users/me/vault");
    });

    it("does not treat a sibling vault as inside (path-segment boundary)", () => {
      expect(toVaultRelative("/Users/me/vault-other/x.md", base)).toBe(
        "/Users/me/vault-other/x.md"
      );
    });
  });

  describe("resolveImageSrc()", () => {
    const vaultWith = (files: Record<string, unknown>): App =>
      ({
        vault: {
          getAbstractFileByPath: (path: string) => files[path] ?? null,
          getResourcePath: (file: TFile) => `app://local/vault/${file.path}`,
        },
      }) as unknown as App;
    const app = vaultWith({
      "Reading/chart.png": Object.assign(new TFile(), { path: "Reading/chart.png" }),
      Reading: new TFolder(),
    });

    it("returns the resource URL of an image saved in the vault", () => {
      expect(resolveImageSrc(app, "Reading/chart.png")).toBe("app://local/vault/Reading/chart.png");
    });

    it("returns a web image's http or https URL unchanged", () => {
      expect(resolveImageSrc(app, "https://example.com/a.png")).toBe("https://example.com/a.png");
      expect(resolveImageSrc(app, "HTTP://example.com/b.png")).toBe("HTTP://example.com/b.png");
    });

    it("returns undefined for a vault path that is missing or is a folder", () => {
      expect(resolveImageSrc(app, "Reading/deleted.png")).toBeUndefined();
      expect(resolveImageSrc(app, "Reading")).toBeUndefined();
    });
  });

  describe("isAbsolutePath()", () => {
    it("detects POSIX absolute paths", () => {
      expect(isAbsolutePath("/Users/me/vault/a.md")).toBe(true);
    });

    it("detects Windows drive-letter absolute paths", () => {
      expect(isAbsolutePath("C:\\Users\\me\\a.md")).toBe(true);
      expect(isAbsolutePath("C:/Users/me/a.md")).toBe(true);
    });

    it("treats relative paths as not absolute", () => {
      expect(isAbsolutePath("notes/a.md")).toBe(false);
      expect(isAbsolutePath("Some Note")).toBe(false);
    });
  });
});
