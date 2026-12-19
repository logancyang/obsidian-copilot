import { MiyoRequestError, type MiyoFileEntry, type MiyoSearchResult } from "@/miyo/MiyoClient";
import type { CopilotSettings } from "@/settings/model";
import { Settings } from "luxon";
import { MIYO_SEARCH_TOOL, runMiyoSearch, type MiyoSearchDeps } from "./miyoSearchTool";

jest.mock("@/logger", () => ({ logWarn: jest.fn() }));

const BASE_URL = "http://127.0.0.1:8742";
const ISSUE_1173 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1173";

const folder = (path: string, origin: "user" | "chat_sync" = "user") => ({ path, origin });

function chunk(overrides: Partial<MiyoSearchResult> & { path: string }): MiyoSearchResult {
  return {
    id: overrides.path,
    score: 1,
    chunk_index: 0,
    chunk_text: `\n\nNOTE TITLE: [[x]]\n\nNOTE BLOCK CONTENT:\n\nbody of ${overrides.path}\n`,
    ...overrides,
  };
}

function setup(
  settings: Partial<CopilotSettings> = {},
  {
    vaultName = "step-1",
    chunks = [],
    folders = [folder("step-1")],
    files = {},
  }: {
    vaultName?: string;
    chunks?: MiyoSearchResult[];
    folders?: ReturnType<typeof folder>[];
    files?: Record<string, MiyoFileEntry[]>;
  } = {}
) {
  const client = {
    resolveBaseUrl: jest.fn().mockResolvedValue(BASE_URL),
    search: jest.fn().mockResolvedValue({ results: chunks }),
    listFolders: jest.fn().mockResolvedValue({ folders }),
    listFiles: jest.fn((_baseUrl: string, name: string) =>
      Promise.resolve({ files: files[name] ?? [] })
    ),
  };
  const deps: MiyoSearchDeps = {
    client,
    getSettings: () =>
      ({
        miyoSearchAll: false,
        miyoExtraSearchFolders: [],
        miyoSearchMaxResults: 20,
        miyoSearchMaxVariants: 2,
        miyoConnectionMode: "local",
        miyoServerUrl: "",
        ...settings,
      }) as CopilotSettings,
    getVaultName: () => vaultName,
  };
  return { client, deps };
}

describe("miyoSearchTool", () => {
  describe("MIYO_SEARCH_TOOL", () => {
    it(`accepts a query, at most two variants and optional path, date and source filters, none of them required because a list by date has no query, and is read-only and always loaded (${ISSUE_1173})`, () => {
      expect(MIYO_SEARCH_TOOL.inputSchema).toMatchObject({
        properties: {
          query: { type: "string" },
          variants: { type: "array", maxItems: 2 },
          paths: { type: "array", items: { type: "string" } },
          modified_from: { type: "string" },
          modified_to: { type: "string" },
          source: { type: "string", enum: ["notes", "chats"] },
        },
      });
      expect(MIYO_SEARCH_TOOL.inputSchema).not.toHaveProperty("required");
      expect(MIYO_SEARCH_TOOL).toMatchObject({
        annotations: { readOnlyHint: true },
        _meta: { "anthropic/alwaysLoad": true },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1028 is used only when the user asks about their notes and skipped for general, coding or external questions", () => {
      expect(MIYO_SEARCH_TOOL.description).toContain(
        "skip it for general, coding or external questions"
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/736 tells the agent when to use it, how to read a result and what to do when it fails, without naming a skill or script", () => {
      const { description } = MIYO_SEARCH_TOOL;

      expect(description).toContain(
        "Use it only when the user asks about or for their notes, by topic or by date, their past ChatGPT or Claude chats, or what they wrote, saved, decided or planned, to find notes you don't know about yet"
      );
      expect(description).toContain(
        "Never use it to locate or read a note you already know, one that is attached, named, open or found earlier in this conversation"
      );
      expect(description).toContain("Use it alongside grep for exact names and terms");
      expect(description).toContain(
        "or everything Miyo has when Copilot's search scope is Unrestricted"
      );
      expect(description).toContain("Cite the path of any note you use");
      expect(description).toContain(
        "A note with a folder field lives in that Miyo folder outside the vault"
      );
      expect(description).toContain("If the search fails, continue with keyword search");
      expect(description).toContain(
        "when the message is a command, a skill invocation or pasted text rather than a question, the question you need the notes to answer"
      );
      expect(description).not.toMatch(/miyo-search|\.sh\b|miyo skill/i);
    });

    it(`${ISSUE_1173} tells the agent how to list by date and to filter only when the user's request calls for it`, () => {
      const { description } = MIYO_SEARCH_TOOL;

      expect(description).toContain(
        "To list what changed in a period, like today's notes, leave out query and give dates"
      );
      expect(description).toContain(
        "Set dates, source or paths only when the user's request calls for them"
      );
    });
  });

  describe("runMiyoSearch()", () => {
    beforeEach(() => {
      Settings.defaultZone = "America/Los_Angeles";
    });

    afterEach(() => {
      Settings.defaultZone = "system";
    });

    it("searches only the active vault in Current vault scope and returns the CLI's result shape without the note envelope", async () => {
      const { client, deps } = setup(
        {},
        {
          chunks: [
            chunk({ path: "step-1/notes/Trip planning.md", score: 1.5 }),
            chunk({ path: "step-1/notes/Sourdough starter.md", score: 0.6 }),
          ],
        }
      );

      const result = await runMiyoSearch({ query: "hiking trip" }, deps);

      expect(client.search).toHaveBeenCalledWith(BASE_URL, "step-1", "hiking trip", 1000, {
        variants: [],
        paths: [],
        folderNames: undefined,
      });
      expect(result.isError).toBe(false);
      expect(JSON.parse(result.text)).toEqual({
        results: [
          {
            path: "notes/Trip planning.md",
            content: "body of step-1/notes/Trip planning.md",
          },
          {
            path: "notes/Sourdough starter.md",
            content: "body of step-1/notes/Sourdough starter.md",
          },
        ],
        count: 2,
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/735 names the active vault's notes by vault-relative path and gives notes from other Miyo folders their folder apart", async () => {
      const { deps } = setup(
        { miyoExtraSearchFolders: ["Research"] },
        {
          chunks: [
            chunk({ path: "step-1/notes/Trip planning.md" }),
            chunk({ path: "Research/papers/Sleep.md" }),
            chunk({ path: "step-10/Other.md" }),
          ],
        }
      );

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(JSON.parse(result.text).results).toEqual([
        { path: "notes/Trip planning.md", content: "body of step-1/notes/Trip planning.md" },
        {
          folder: "Research",
          path: "papers/Sleep.md",
          content: "body of Research/papers/Sleep.md",
        },
        { folder: "step-10", path: "Other.md", content: "body of step-10/Other.md" },
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/735 keeps a ticked folder's note apart from a vault folder of the same name", async () => {
      const { deps } = setup(
        { miyoExtraSearchFolders: ["Research"] },
        {
          chunks: [
            chunk({ path: "step-1/Research/Sleep.md" }),
            chunk({ path: "Research/Interview.md" }),
            chunk({ path: "step-1/step-1/Nested.md" }),
          ],
        }
      );

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(
        JSON.parse(result.text).results.map(
          ({ folder, path }: { folder?: string; path: string }) => ({
            folder,
            path,
          })
        )
      ).toEqual([
        { folder: undefined, path: "Research/Sleep.md" },
        { folder: "Research", path: "Interview.md" },
        { folder: undefined, path: "step-1/Nested.md" },
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/735 turns a Windows path into a forward-slash path before splitting off the folder", async () => {
      const { deps } = setup(
        {},
        {
          chunks: [
            chunk({ path: "step-1\\notes\\Trip planning.md" }),
            chunk({ path: "Research\\Sleep.md" }),
          ],
        }
      );

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(
        JSON.parse(result.text).results.map(
          ({ folder, path }: { folder?: string; path: string }) => ({
            folder,
            path,
          })
        )
      ).toEqual([
        { folder: undefined, path: "notes/Trip planning.md" },
        { folder: "Research", path: "Sleep.md" },
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/735 strips the vault folder in Unrestricted scope too", async () => {
      const { deps } = setup(
        { miyoSearchAll: true },
        { chunks: [chunk({ path: "step-1/notes/Trip planning.md" })] }
      );

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(JSON.parse(result.text).results[0].path).toBe("notes/Trip planning.md");
    });

    it("returns an empty result list when Miyo finds nothing", async () => {
      const { deps } = setup();

      const result = await runMiyoSearch({ query: "nothing here" }, deps);

      expect(result).toEqual({ text: '{"results":[],"count":0}', isError: false });
    });

    it("merges one file's chunks in rank order and keeps files in Miyo's ranking", async () => {
      const { deps } = setup(
        {},
        {
          chunks: [
            chunk({ path: "step-1/b.md", chunk_text: "only" }),
            chunk({ path: "step-1/a.md", chunk_text: "better" }),
            chunk({ path: "step-1/a.md", chunk_text: "worse" }),
          ],
        }
      );

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(JSON.parse(result.text).results).toEqual([
        { path: "b.md", content: "only" },
        { path: "a.md", content: "better\n\nworse" },
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/734 still lists other notes when one note matches most chunks, and stops at 20 notes", async () => {
      const crowded = Array.from({ length: 30 }, (_, i) =>
        chunk({ path: "step-1/transcript.md", chunk_text: `part ${i}` })
      );
      const others = Array.from({ length: 25 }, (_, i) => chunk({ path: `step-1/other-${i}.md` }));
      const { deps } = setup({}, { chunks: [...crowded, ...others] });

      const { results, count } = JSON.parse((await runMiyoSearch({ query: "q" }, deps)).text) as {
        results: { path: string }[];
        count: number;
      };

      expect(count).toBe(20);
      expect(results[0].path).toBe("transcript.md");
      expect(results[1].path).toBe("other-0.md");
      expect(results[19].path).toBe("other-18.md");
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3825 stops at the result cap set in settings and shrinks the output budget with it", async () => {
      const chunks = Array.from({ length: 20 }, (_, i) =>
        chunk({ path: `step-1/note-${i}.md`, chunk_text: "x".repeat(10_000) })
      );
      const { deps } = setup({ miyoSearchMaxResults: 5 }, { chunks });

      const result = await runMiyoSearch({ query: "q" }, deps);

      const { results, count } = JSON.parse(result.text) as {
        results: { path: string }[];
        count: number;
      };
      expect(count).toBe(5);
      expect(results.map((r) => r.path)).toEqual([
        "note-0.md",
        "note-1.md",
        "note-2.md",
        "note-3.md",
        "note-4.md",
      ]);
      expect(new TextEncoder().encode(result.text).length).toBeLessThanOrEqual(8_000);
    });

    it.each([
      ["quotes and newlines", '"quoted"\n' + "x".repeat(50_000)],
      ["three-byte characters", "笔记".repeat(25_000)],
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/734 keeps every path and valid JSON within 32,000 bytes when the notes hold %s",
      async (_label, body) => {
        const chunks = Array.from({ length: 20 }, (_, i) =>
          chunk({ path: `step-1/note-${i}.md`, chunk_text: body })
        );
        const { deps } = setup({}, { chunks });

        const result = await runMiyoSearch({ query: "q" }, deps);

        const parsed = JSON.parse(result.text) as { results: { path: string; content: string }[] };
        expect(new TextEncoder().encode(result.text).length).toBeLessThanOrEqual(32_000);
        expect(result.isError).toBe(false);
        expect(parsed.results.map((r: { path: string }) => r.path)).toEqual(
          chunks.map((c) => c.path.replace("step-1/", ""))
        );
        expect(parsed.results[0].content.length).toBeGreaterThan(100);
      }
    );

    it("widens Current vault scope with the extra Miyo folders ticked in settings, leaving out the vault itself", async () => {
      const { client, deps } = setup({ miyoExtraSearchFolders: ["Research", "step-1", "ChatGPT"] });

      await runMiyoSearch({ query: "q" }, deps);

      expect(client.search).toHaveBeenCalledWith(BASE_URL, "step-1", "q", 1000, {
        variants: [],
        paths: [],
        folderNames: ["step-1", "Research", "ChatGPT"],
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3508 searches without a ticked folder that Miyo lacks and says so", async () => {
      const { client, deps } = setup(
        { miyoExtraSearchFolders: ["Research", "Gone"] },
        { chunks: [chunk({ path: "step-1/a.md" })] }
      );
      client.search.mockRejectedValueOnce(new MiyoRequestError(404, "Folder not registered: Gone"));

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(client.search).toHaveBeenCalledTimes(2);
      expect(client.search).toHaveBeenLastCalledWith(BASE_URL, "step-1", "q", 1000, {
        variants: [],
        paths: [],
        folderNames: ["step-1", "Research"],
      });
      expect(result.isError).toBe(false);
      expect(JSON.parse(result.text)).toMatchObject({
        count: 1,
        note: 'Miyo has no folder "Gone" ticked in Copilot settings, so it was not searched.',
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/734 returns no notes when the skipped-folder note alone overflows the budget", async () => {
      const missing = Array.from({ length: 40 }, (_, i) => `${i}-${"x".repeat(1_000)}`);
      const { client, deps } = setup({ miyoExtraSearchFolders: missing });
      for (const name of missing) {
        client.search.mockRejectedValueOnce(
          new MiyoRequestError(404, `Folder not registered: ${name}`)
        );
      }

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(result.isError).toBe(false);
      expect(JSON.parse(result.text)).toMatchObject({ results: [], count: 0 });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3508 reports an error without widening when the vault itself is missing from Miyo", async () => {
      const { client, deps } = setup({ miyoExtraSearchFolders: ["Research"] });
      client.search.mockRejectedValue(new MiyoRequestError(404, "Folder not registered: step-1"));

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(client.search).toHaveBeenCalledTimes(1);
      expect(result.isError).toBe(true);
      expect(result.text).toContain("Folder not registered: step-1");
    });

    it("searches every Miyo folder in Unrestricted scope, ignoring the vault and the ticked folders", async () => {
      const { client, deps } = setup({
        miyoSearchAll: true,
        miyoExtraSearchFolders: ["Research"],
      });

      await runMiyoSearch({ query: "q" }, deps);

      expect(client.search).toHaveBeenCalledWith(BASE_URL, undefined, "q", 1000, {
        variants: [],
        paths: [],
        folderNames: undefined,
      });
    });

    it("searches the configured remote Miyo URL", async () => {
      const { client, deps } = setup({
        miyoConnectionMode: "remote",
        miyoServerUrl: " https://miyo.example.com/base ",
      });
      client.resolveBaseUrl.mockResolvedValue("https://miyo.example.com/base");

      await runMiyoSearch({ query: "q" }, deps);

      expect(client.resolveBaseUrl).toHaveBeenCalledWith("https://miyo.example.com/base");
      expect(client.search).toHaveBeenCalledWith(
        "https://miyo.example.com/base",
        "step-1",
        "q",
        1000,
        expect.any(Object)
      );
    });

    it("passes up to two variants through and drops the rest", async () => {
      const { client, deps } = setup();

      await runMiyoSearch({ query: "q", variants: ["one", "two", "three"] }, deps);

      expect(client.search).toHaveBeenCalledWith(
        BASE_URL,
        "step-1",
        "q",
        1000,
        expect.objectContaining({ variants: ["one", "two"] })
      );
    });

    it.each([
      [1, ["one"]],
      [0, []],
    ])(
      "https://github.com/logancyang/obsidian-copilot/issues/3825 passes at most %i variants when settings allow that many",
      async (miyoSearchMaxVariants, expected) => {
        const { client, deps } = setup({ miyoSearchMaxVariants });

        await runMiyoSearch({ query: "q", variants: ["one", "two"] }, deps);

        expect(client.search).toHaveBeenCalledWith(
          BASE_URL,
          "step-1",
          "q",
          1000,
          expect.objectContaining({ variants: expected })
        );
      }
    );

    it("ignores variants that are not an array of strings", async () => {
      const { client, deps } = setup();

      await runMiyoSearch({ query: "q", variants: "one" }, deps);
      await runMiyoSearch({ query: "q", variants: ["one", 2, null] }, deps);

      expect(client.search).toHaveBeenNthCalledWith(
        1,
        BASE_URL,
        "step-1",
        "q",
        1000,
        expect.objectContaining({ variants: [] })
      );
      expect(client.search).toHaveBeenNthCalledWith(
        2,
        BASE_URL,
        "step-1",
        "q",
        1000,
        expect.objectContaining({ variants: ["one"] })
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/759 narrows the search to notes whose path contains any of the given paths, within the ticked folders", async () => {
      const { client, deps } = setup({ miyoExtraSearchFolders: ["Research"] });

      await runMiyoSearch({ query: "q", paths: ["Projects/Acme", "meetings"] }, deps);

      expect(client.search).toHaveBeenCalledWith(BASE_URL, "step-1", "q", 1000, {
        variants: [],
        paths: ["Projects/Acme", "meetings"],
        folderNames: ["step-1", "Research"],
      });
    });

    it("ignores paths that are not an array of strings", async () => {
      const { client, deps } = setup();

      await runMiyoSearch({ query: "q", paths: "Projects" }, deps);
      await runMiyoSearch({ query: "q", paths: ["Projects", 2, null] }, deps);

      expect(client.search).toHaveBeenNthCalledWith(
        1,
        BASE_URL,
        "step-1",
        "q",
        1000,
        expect.objectContaining({ paths: [] })
      );
      expect(client.search).toHaveBeenNthCalledWith(
        2,
        BASE_URL,
        "step-1",
        "q",
        1000,
        expect.objectContaining({ paths: ["Projects"] })
      );
    });

    it.each([[undefined], [null], [{}], [{ query: "" }], [{ query: "   " }], [{ query: 5 }]])(
      "returns an error and searches nothing when the arguments are %j",
      async (args) => {
        const { client, deps } = setup();

        const result = await runMiyoSearch(args, deps);

        expect(client.search).not.toHaveBeenCalled();
        expect(result).toEqual({
          text: "Give a query, or modified_from or modified_to to list by date.",
          isError: true,
        });
      }
    );

    it("tells the agent to continue with keyword search and ask the user to open Miyo when Miyo is unreachable", async () => {
      const { client, deps } = setup();
      client.resolveBaseUrl.mockRejectedValue(new Error("Miyo base URL not available"));

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(result.isError).toBe(true);
      expect(result.text).toContain("Continue with keyword search");
      expect(result.text).toContain("tell the user to open Miyo");
      expect(result.text).toContain("Miyo base URL not available");
    });

    it("gives the same instruction when the search request itself fails", async () => {
      const { client, deps } = setup();
      client.search.mockRejectedValue(new MiyoRequestError(503, "Embedding service is not ready"));

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(result.isError).toBe(true);
      expect(result.text).toContain("Continue with keyword search");
      expect(result.text).toContain("Embedding service is not ready");
    });

    const at = (iso: string) => Date.parse(iso);
    const FOLDERS = [
      folder("step-1"),
      folder("Research"),
      folder("ChatGPT chats", "chat_sync"),
      folder("Claude AI chats", "chat_sync"),
    ];

    it.each([
      [
        "from a day",
        { modified_from: "2026-12-14" },
        { gte: at("2026-12-14T00:00:00-08:00"), lte: undefined },
      ],
      [
        "up to and including a day",
        { modified_to: "2026-12-18" },
        { gte: undefined, lte: at("2026-12-18T23:59:59.999-08:00") },
      ],
      [
        "within one day that loses an hour to daylight saving",
        { modified_from: "2026-03-08", modified_to: "2026-03-08" },
        { gte: at("2026-03-08T00:00:00-08:00"), lte: at("2026-03-08T23:59:59.999-07:00") },
      ],
    ])(
      `${ISSUE_1173} limits a search to notes modified %s in the user's time zone, alongside variants and paths`,
      async (_label, dates, range) => {
        const { client, deps } = setup();

        await runMiyoSearch(
          { query: "pricing", variants: ["cost"], paths: ["Work"], ...dates },
          deps
        );

        expect(client.search).toHaveBeenCalledWith(BASE_URL, "step-1", "pricing", 1000, {
          variants: ["cost"],
          paths: ["Work"],
          folderNames: undefined,
          filters: [{ field: "mtime", ...range }],
        });
        expect(client.listFolders).not.toHaveBeenCalled();
      }
    );

    it(`${ISSUE_1173} gives each result its modified time in the user's time zone and whether it is a note or a chat`, async () => {
      const { deps } = setup(
        { miyoExtraSearchFolders: ["ChatGPT chats"] },
        {
          chunks: [
            chunk({
              path: "step-1/a.md",
              chunk_text: "a",
              mtime: at("2026-12-19T05:30:00Z"),
              source: "documents",
            }),
            chunk({
              path: "ChatGPT chats/b.md",
              chunk_text: "b",
              mtime: at("2026-12-18T20:00:00Z"),
              source: "chats",
            }),
          ],
        }
      );

      const result = await runMiyoSearch({ query: "q" }, deps);

      expect(JSON.parse(result.text).results).toEqual([
        { path: "a.md", modified: "2026-12-18 21:30", source: "notes", content: "a" },
        {
          folder: "ChatGPT chats",
          path: "b.md",
          modified: "2026-12-18 12:00",
          source: "chats",
          content: "b",
        },
      ]);
    });

    it.each([
      ["notes", "step-1", ["step-1", "Research"]],
      ["chats", "ChatGPT chats", undefined],
    ])(
      `${ISSUE_1173} searches only the %s among the vault and the ticked folders`,
      async (source, folderName, folderNames) => {
        const { client, deps } = setup(
          { miyoExtraSearchFolders: ["Research", "ChatGPT chats"] },
          { folders: FOLDERS }
        );

        await runMiyoSearch({ query: "q", source }, deps);

        expect(client.search).toHaveBeenCalledTimes(1);
        expect(client.search).toHaveBeenCalledWith(BASE_URL, folderName, "q", 1000, {
          variants: [],
          paths: [],
          folderNames,
        });
      }
    );

    it.each([
      ["notes", ["step-1", "Research"]],
      ["chats", ["ChatGPT chats", "Claude AI chats"]],
    ])(
      `${ISSUE_1173} searches only the %s of every Miyo folder in Unrestricted scope`,
      async (source, folderNames) => {
        const { client, deps } = setup({ miyoSearchAll: true }, { folders: FOLDERS });

        await runMiyoSearch({ query: "q", source }, deps);

        expect(client.search).toHaveBeenCalledWith(
          BASE_URL,
          folderNames[0],
          "q",
          1000,
          expect.objectContaining({ folderNames })
        );
      }
    );

    it(`${ISSUE_1173} searches nothing and says how to add a chat folder when the user ticked none, instead of widening the scope`, async () => {
      const { client, deps } = setup(
        { miyoExtraSearchFolders: ["Research"] },
        { folders: FOLDERS }
      );

      const result = await runMiyoSearch({ query: "q", source: "chats" }, deps);

      expect(client.search).not.toHaveBeenCalled();
      expect(result.isError).toBe(false);
      expect(JSON.parse(result.text)).toEqual({
        results: [],
        count: 0,
        note: "No synced chats are in Copilot's search scope, so none were searched. The user can tick a chat folder under Search scope in Copilot's Miyo settings.",
      });
    });

    it(`${ISSUE_1173} says Miyo has no chats when none are synced`, async () => {
      const { client, deps } = setup({ miyoSearchAll: true });

      const result = await runMiyoSearch({ query: "q", source: "chats" }, deps);

      expect(client.search).not.toHaveBeenCalled();
      expect(JSON.parse(result.text).note).toBe("Miyo has no folder of chats to search.");
    });

    it(`${ISSUE_1173} lists what was modified in a period without a query, newest first across the vault and the ticked folders`, async () => {
      const { client, deps } = setup(
        { miyoExtraSearchFolders: ["ChatGPT chats"] },
        {
          folders: FOLDERS,
          files: {
            "step-1": [
              { path: "step-1/Work/new.md", mtime: at("2026-12-19T18:00:00Z") },
              { path: "step-1/old.md", mtime: at("2026-12-19T10:00:00Z") },
            ],
            "ChatGPT chats": [{ path: "ChatGPT chats/mid.md", mtime: at("2026-12-19T12:00:00Z") }],
          },
        }
      );

      const result = await runMiyoSearch(
        { modified_from: "2026-12-19", modified_to: "2026-12-19" },
        deps
      );

      const range = {
        from: at("2026-12-19T00:00:00-08:00"),
        to: at("2026-12-19T23:59:59.999-08:00"),
      };
      expect(client.listFiles.mock.calls).toEqual([
        [BASE_URL, "step-1", range],
        [BASE_URL, "ChatGPT chats", range],
      ]);
      expect(client.search).not.toHaveBeenCalled();
      expect(result.isError).toBe(false);
      expect(JSON.parse(result.text)).toEqual({
        results: [
          { path: "Work/new.md", modified: "2026-12-19 10:00", source: "notes" },
          {
            folder: "ChatGPT chats",
            path: "mid.md",
            modified: "2026-12-19 04:00",
            source: "chats",
          },
          { path: "old.md", modified: "2026-12-19 02:00", source: "notes" },
        ],
        count: 3,
      });
    });

    it(`${ISSUE_1173} lists only the paths and the source asked for, matching paths as a search does`, async () => {
      const { client, deps } = setup(
        { miyoExtraSearchFolders: ["ChatGPT chats"] },
        {
          folders: FOLDERS,
          files: {
            "step-1": [
              { path: "step-1\\Work\\a.md", mtime: 2 },
              { path: "step-1/Home/b.md", mtime: 1 },
            ],
          },
        }
      );

      const result = await runMiyoSearch(
        { modified_from: "2026-12-19", source: "notes", paths: ["work/", " "] },
        deps
      );

      expect(client.listFiles).toHaveBeenCalledTimes(1);
      expect(JSON.parse(result.text).results).toEqual([
        expect.objectContaining({ path: "Work/a.md" }),
      ]);
    });

    it.each([
      [20, 32_000],
      [5, 8_000],
    ])(
      `${ISSUE_1173} keeps the newest files that fit and says the list is cut short, with a result cap of %i`,
      async (miyoSearchMaxResults, budget) => {
        const files = Array.from({ length: 1_000 }, (_, i) => ({
          path: `step-1/note-${i}.md`,
          mtime: at("2026-12-19T12:00:00Z") + i,
        }));
        const { deps } = setup({ miyoSearchMaxResults }, { files: { "step-1": files } });

        const result = await runMiyoSearch({ modified_from: "2026-12-19" }, deps);

        const { results, count, note } = JSON.parse(result.text) as {
          results: { path: string }[];
          count: number;
          note: string;
        };
        expect(new TextEncoder().encode(result.text).length).toBeLessThanOrEqual(budget);
        expect(count).toBeGreaterThan(miyoSearchMaxResults);
        expect(results).toHaveLength(count);
        expect(results[0].path).toBe("note-999.md");
        expect(note).toContain(`Cut short: only the ${count} newest of 1000.`);
      }
    );

    it(`${ISSUE_1173} lists the rest and says so when Miyo lacks a ticked folder`, async () => {
      const { client, deps } = setup({ miyoExtraSearchFolders: ["Gone"] });

      const result = await runMiyoSearch({ modified_from: "2026-12-19" }, deps);

      expect(client.listFiles).toHaveBeenCalledTimes(1);
      expect(JSON.parse(result.text)).toEqual({
        results: [],
        count: 0,
        note: 'Miyo has no folder "Gone" ticked in Copilot settings, so it was not searched.',
      });
    });

    it(`${ISSUE_1173} reports an error instead of an empty list when the vault is missing from Miyo`, async () => {
      const { client, deps } = setup({}, { folders: [folder("Research")] });

      const result = await runMiyoSearch({ modified_from: "2026-12-19" }, deps);

      expect(client.listFiles).not.toHaveBeenCalled();
      expect(result.isError).toBe(true);
      expect(result.text).toContain("Folder not registered: step-1");
    });

    it.each([
      [{ modified_from: "last week" }, "modified_from must be a real date as YYYY-MM-DD."],
      [{ modified_to: "2026-02-30" }, "modified_to must be a real date as YYYY-MM-DD."],
      [{ modified_from: 20261219 }, "modified_from must be a real date as YYYY-MM-DD."],
      [
        { modified_from: "2026-12-19", modified_to: "2026-12-18" },
        "modified_from must not be after modified_to.",
      ],
      [{ source: "documents" }, 'source must be "notes" or "chats".'],
    ])(
      `${ISSUE_1173} returns a clear error and searches nothing for the filters %j`,
      async (filters, text) => {
        const { client, deps } = setup();

        const result = await runMiyoSearch({ query: "q", ...filters }, deps);

        expect(result).toEqual({ text, isError: true });
        expect(client.search).not.toHaveBeenCalled();
      }
    );

    it(`${ISSUE_1173} treats null filters as absent and sends the request it sends without them`, async () => {
      const { client, deps } = setup();

      await runMiyoSearch(
        { query: "q", modified_from: null, modified_to: null, source: null },
        deps
      );

      expect(client.listFolders).not.toHaveBeenCalled();
      expect(client.search).toHaveBeenCalledWith(BASE_URL, "step-1", "q", 1000, {
        variants: [],
        paths: [],
        folderNames: undefined,
        filters: undefined,
      });
    });
  });
});
