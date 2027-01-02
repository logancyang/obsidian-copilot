import { ChunkManager } from "@/search/v3/chunks";
import { FullTextEngine } from "@/search/v3/engines/FullTextEngine";
import { App, TFile } from "obsidian";

jest.mock("@/logger", () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
}));

jest.mock("@/settings/model", () => ({
  getSettings: () => ({ lexicalSearchRamLimit: 100 }),
}));

async function buildIndex(notes: Record<string, string>): Promise<FullTextEngine> {
  const paths = Object.keys(notes);
  const files = new Map(
    paths.map((path) => [
      path,
      Object.assign(new TFile(), {
        path,
        name: path,
        basename: path.slice(0, -3),
        extension: "md",
        stat: { mtime: 1, ctime: 1, size: notes[path].length },
      }),
    ])
  );
  const app = {
    vault: {
      getAbstractFileByPath: (path: string) => files.get(path) ?? null,
      cachedRead: (file: TFile) => Promise.resolve(notes[file.path]),
    },
    metadataCache: {
      getFileCache: () => null,
      resolvedLinks: {},
      getBacklinksForFile: () => undefined,
    },
  } as unknown as App;

  const engine = new FullTextEngine(app, new ChunkManager(app));
  await engine.buildFromCandidates(paths);
  return engine;
}

describe("FullTextEngine", () => {
  describe("FullTextEngine", () => {
    describe("search()", () => {
      it("matches ASCII words and the segments of nested hashtags", async () => {
        const engine = await buildIndex({
          "orchard.md": "Plant blueberries #garden/orchard",
          "unrelated.md": "Cook potatoes",
        });

        expect(engine.search(["BLUEBERRIES"]).map(({ id }) => id)).toEqual(["orchard.md#0"]);
        expect(engine.search(["#garden/orchard"]).map(({ id }) => id)).toEqual(["orchard.md#0"]);
        expect(engine.search(["#garden"]).map(({ id }) => id)).toEqual(["orchard.md#0"]);
      });

      it("keeps CJK bigrams and Latin words searchable where the scripts meet", async () => {
        const engine = await buildIndex({ "city.md": "東京都JavaScript" });

        expect(engine.search(["京都"]).map(({ id }) => id)).toEqual(["city.md#0"]);
        expect(engine.search(["javascript"]).map(({ id }) => id)).toEqual(["city.md#0"]);
      });

      it.each([
        ["Cyrillic", "ЗИМНА ГРАДИНА", "градина"],
        ["Greek", "ΣΆΒΒΑΤΟ", "σάββατο"],
        ["Arabic", "ملاحظات الحديقة", "الحديقة"],
        ["Hebrew", "תצפית כוכבים", "כוכבים"],
        ["Devanagari", "बागवानी की किताब", "किताब"],
      ])(
        "returns the note containing the %s query word https://github.com/logancyang/obsidian-copilot/issues/4919",
        async (_script, body, query) => {
          const engine = await buildIndex({
            "matching.md": body,
            "unrelated.md": "An unrelated note",
          });

          expect(engine.search([query]).map(({ id }) => id)).toEqual(["matching.md#0"]);
        }
      );

      it("matches a decomposed accented query without treating its ASCII fragment as a match https://github.com/logancyang/obsidian-copilot/issues/4919", async () => {
        const engine = await buildIndex({
          "matching.md": "Le café du quartier",
          "unrelated.md": "CAF hours",
        });

        expect(engine.search(["cafe\u0301"]).map(({ id }) => id)).toEqual(["matching.md#0"]);
      });
    });
  });
});
