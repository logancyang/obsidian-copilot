import { logInfo, logError } from "@/logger";
import {
  MiyoClient,
  MiyoRequestError,
  type MiyoSearchResult,
  subscribeToMiyoFolderNotRegistered,
} from "@/miyo/MiyoClient";
import { MiyoServiceDiscovery } from "@/miyo/MiyoServiceDiscovery";
import { getSettings } from "@/settings/model";
import { requestUrl, type RequestUrlResponse } from "obsidian";
import type { CopilotSettings } from "@/settings/model";

jest.mock("obsidian", () => ({
  requestUrl: jest.fn(),
}));

jest.mock("@/settings/model", () => ({
  getSettings: jest.fn(),
}));

const mockResolveBaseUrl = jest.fn();

jest.mock("@/miyo/MiyoServiceDiscovery", () => ({
  MiyoServiceDiscovery: {
    getInstance: jest.fn(() => ({
      resolveBaseUrl: (...args: unknown[]): unknown => mockResolveBaseUrl(...args),
    })),
  },
}));

jest.mock("@/logger", () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
}));

describe("MiyoClient", () => {
  const mockedRequestUrl = requestUrl as jest.MockedFunction<typeof requestUrl>;
  const mockedGetSettings = getSettings as jest.MockedFunction<typeof getSettings>;
  const mockedGetInstance = MiyoServiceDiscovery.getInstance as unknown as jest.Mock;
  const mockedLogInfo = logInfo as jest.MockedFunction<typeof logInfo>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedRequestUrl.mockReset();
    mockedGetSettings.mockReturnValue({
      plusLicenseKey: "plus-test-license",
      debug: false,
    } as CopilotSettings);
    mockResolveBaseUrl.mockResolvedValue("http://127.0.0.1:8742");
    mockedGetInstance.mockReturnValue({
      resolveBaseUrl: mockResolveBaseUrl,
    });
  });

  describe("MiyoRequestError", () => {
    describe("constructor()", () => {
      it("preserves the Miyo status and detail without changing the request message (https://github.com/Brevilabs/obsidian-copilot-private/issues/280)", () => {
        const error = new MiyoRequestError(404, "folder not registered");
        const errorWithoutDetail = new MiyoRequestError(503, "");
        const unsupportedEndpoint = new MiyoRequestError(
          501,
          '{"error":"not_implemented"}',
          "not_implemented"
        );

        expect(error).toBeInstanceOf(Error);
        expect(error).toMatchObject({
          name: "MiyoRequestError",
          status: 404,
          detail: "folder not registered",
          message: "Miyo request failed with status 404: folder not registered",
        });
        expect(errorWithoutDetail.message).toBe("Miyo request failed with status 503");
        expect(unsupportedEndpoint.errorCode).toBe("not_implemented");
      });
    });
  });

  describe("parseDoc()", () => {
    it("posts the vault-relative path to /v0/parse-doc and returns the parsed document", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: {
          text: "parsed text",
          format: "pdf",
          source_path: "docs/sample.pdf",
          title: "Sample",
          page_count: 3,
        },
        text: "",
      } as RequestUrlResponse);

      const client = new MiyoClient();
      const result = await client.parseDoc("http://127.0.0.1:8742", "TestVault", "docs/sample.pdf");

      expect(result).toEqual({
        text: "parsed text",
        format: "pdf",
        source_path: "docs/sample.pdf",
        title: "Sample",
        page_count: 3,
      });
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "http://127.0.0.1:8742/v0/parse-doc",
          method: "POST",
          headers: {
            Authorization: "Bearer plus-test-license",
          },
          contentType: "application/json",
          body: JSON.stringify({ folder_name: "TestVault", path: "docs/sample.pdf" }),
        })
      );
      expect(mockedLogInfo).toHaveBeenCalledWith(
        "Miyo request:",
        expect.objectContaining({
          method: "POST",
          url: "http://127.0.0.1:8742/v0/parse-doc",
          hasAuthorizationHeader: true,
        })
      );
    });
  });

  describe("search()", () => {
    it("sends folder_name in /v0/search requests", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { results: [] },
        text: "",
      } as RequestUrlResponse);

      const client = new MiyoClient();
      await client.search("http://127.0.0.1:8742", "/vault", "project notes", 10, {
        filters: [{ field: "mtime", gte: 1, lte: 2 }],
      });

      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "http://127.0.0.1:8742/v0/search",
          method: "POST",
          body: JSON.stringify({
            query: "project notes",
            folder_name: "/vault",
            limit: 10,
            filters: [{ field: "mtime", gte: 1, lte: 2 }],
          }),
        })
      );
    });

    it("sends paths in /v0/search requests when given (https://github.com/Brevilabs/obsidian-copilot-private/issues/527)", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { results: [] },
        text: "",
      } as RequestUrlResponse);

      await new MiyoClient().search("http://127.0.0.1:8742", "Vault", "stoicism", 30, {
        paths: [".pdf", ".epub"],
      });

      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          body: JSON.stringify({
            query: "stoicism",
            folder_name: "Vault",
            limit: 30,
            paths: [".pdf", ".epub"],
          }),
        })
      );
    });

    it.each([[undefined], [[]]])(
      "omits paths from /v0/search requests when %j (https://github.com/Brevilabs/obsidian-copilot-private/issues/527)",
      async (paths) => {
        mockedRequestUrl.mockResolvedValue({
          status: 200,
          json: { results: [] },
          text: "",
        } as RequestUrlResponse);

        await new MiyoClient().search("http://127.0.0.1:8742", "Vault", "stoicism", 30, { paths });

        expect(mockedRequestUrl).toHaveBeenCalledWith(
          expect.objectContaining({
            body: JSON.stringify({ query: "stoicism", folder_name: "Vault", limit: 30 }),
          })
        );
      }
    );

    it("returns snippet on /v0/search results as-is (https://github.com/Brevilabs/obsidian-copilot-private/issues/527)", async () => {
      const results: MiyoSearchResult[] = [
        { id: "a", score: 1, path: "a.md", snippet: "a short preview" },
        { id: "b", score: 0.5, path: "b.md", snippet: null },
      ];
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { results },
        text: "",
      } as RequestUrlResponse);

      const response = await new MiyoClient().search(
        "http://127.0.0.1:8742",
        "Vault",
        "stoicism",
        10
      );

      expect(response.results).toEqual(results);
    });

    it("sends folder_names alongside the folder_name anchor, so a Miyo without multi-folder search still searches only the anchor — https://github.com/logancyang/obsidian-copilot/issues/3508", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { results: [] },
        text: "",
      } as RequestUrlResponse);

      await new MiyoClient().search("http://127.0.0.1:8742", "Vault", "stoicism", 30, {
        folderNames: ["Vault", "Research", "ChatGPT"],
      });

      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          body: JSON.stringify({
            query: "stoicism",
            folder_name: "Vault",
            folder_names: ["Vault", "Research", "ChatGPT"],
            limit: 30,
          }),
        })
      );
    });

    it("sends alternative phrasings as expanded_queries — https://github.com/Brevilabs/obsidian-copilot-private/issues/734", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { results: [] },
        text: "",
      } as RequestUrlResponse);

      await new MiyoClient().search("http://127.0.0.1:8742", "Vault", "stoicism", 10, {
        variants: ["Marcus Aurelius", "Epictetus"],
      });

      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          body: JSON.stringify({
            query: "stoicism",
            folder_name: "Vault",
            limit: 10,
            expanded_queries: ["Marcus Aurelius", "Epictetus"],
          }),
        })
      );
    });

    it("omits expanded_queries when no phrasing is given — https://github.com/Brevilabs/obsidian-copilot-private/issues/734", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { results: [] },
        text: "",
      } as RequestUrlResponse);

      await new MiyoClient().search("http://127.0.0.1:8742", "Vault", "stoicism", 10, {
        variants: [],
      });

      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          body: JSON.stringify({ query: "stoicism", folder_name: "Vault", limit: 10 }),
        })
      );
    });
  });

  describe("listFolders()", () => {
    it("lists every folder registered with Miyo, including synced chat folders, from /v0/folder — https://github.com/logancyang/obsidian-copilot/issues/3508", async () => {
      const folders = [
        { path: "Vault", absolute_path: "/Users/me/Vault", origin: "user" },
        { path: "ChatGPT", absolute_path: "/Users/me/.miyo/chatgpt", origin: "chat_sync" },
      ];
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { folders },
        text: "",
      } as RequestUrlResponse);

      const response = await new MiyoClient().listFolders("http://127.0.0.1:8742");

      expect(response.folders).toEqual(folders);
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "http://127.0.0.1:8742/v0/folder",
          method: "GET",
          body: undefined,
        })
      );
    });
  });

  describe("listFiles()", () => {
    it("lists a folder's files modified in a range, leaving out an open end — https://github.com/Brevilabs/obsidian-copilot-private/issues/1173", async () => {
      const files = [{ path: "My Vault/a.md", mtime: 1500 }];
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { files, total: 1 },
        text: "",
      } as RequestUrlResponse);
      const client = new MiyoClient();

      const response = await client.listFiles("http://127.0.0.1:8742", "My Vault", {
        from: 1000,
        to: 2000,
      });
      await client.listFiles("http://127.0.0.1:8742", "My Vault", { from: 1000 });

      expect(response.files).toEqual(files);
      expect(mockedRequestUrl.mock.calls.map(([request]) => request)).toEqual([
        expect.objectContaining({
          url: "http://127.0.0.1:8742/v0/folder/files?folder_name=My+Vault&mtime_after=1000&mtime_before=2000",
          method: "GET",
        }),
        expect.objectContaining({
          url: "http://127.0.0.1:8742/v0/folder/files?folder_name=My+Vault&mtime_after=1000",
        }),
      ]);
    });
  });

  describe("getFolder()", () => {
    it("returns the folder Miyo registered at a path, whose path field is the folder's name", async () => {
      const folder = { path: "Notes", absolute_path: "/Users/me/Vedas", origin: "user" };
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: folder,
        text: "",
      } as RequestUrlResponse);

      const response = await new MiyoClient().getFolder("http://127.0.0.1:8742", "/Users/me/Vedas");

      expect(response).toEqual(folder);
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "http://127.0.0.1:8742/v0/folder?path=%2FUsers%2Fme%2FVedas",
          method: "GET",
        })
      );
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 returns null when Miyo has no folder at the path", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 404,
        json: { detail: "Folder not registered" },
        text: "",
      } as RequestUrlResponse);

      await expect(
        new MiyoClient().getFolder("http://127.0.0.1:8742", "/Users/me/Vedas")
      ).resolves.toBeNull();
    });

    it("throws any other Miyo failure", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 503,
        json: { detail: "Service unavailable" },
        text: "",
      } as RequestUrlResponse);

      await expect(
        new MiyoClient().getFolder("http://127.0.0.1:8742", "/Users/me/Vedas")
      ).rejects.toMatchObject({ status: 503 });
    });
  });

  describe("subscribeToMiyoFolderNotRegistered()", () => {
    const rejectScanWith = (detail: string) =>
      mockedRequestUrl.mockResolvedValue({
        status: 404,
        json: { detail },
        text: "",
      } as RequestUrlResponse);

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 tells subscribers which folder name Miyo rejected as not registered, and the request still rejects", async () => {
      const listener = jest.fn();
      const unsubscribe = subscribeToMiyoFolderNotRegistered(listener);
      rejectScanWith("Folder not registered: Vedas");

      await expect(
        new MiyoClient().scanFolder("http://127.0.0.1:8742", "Vedas")
      ).rejects.toMatchObject({ status: 404 });
      expect(listener).toHaveBeenCalledWith("Vedas");
      unsubscribe();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3690 tells subscribers without a name when chat-context retrieval rejects the vault as an unknown folder", async () => {
      const listener = jest.fn();
      const unsubscribe = subscribeToMiyoFolderNotRegistered(listener);
      mockedRequestUrl.mockResolvedValue({
        status: 400,
        json: { code: "unknown_folder", detail: "Vault is not registered" },
        text: "",
      } as RequestUrlResponse);

      await expect(
        new MiyoClient().recommend("http://127.0.0.1:8742", {
          folder_name: "Vedas",
          file_paths: ["Vedas/a.md"],
        })
      ).rejects.toMatchObject({ status: 400 });
      expect(listener).toHaveBeenCalledWith(undefined);
      unsubscribe();
    });

    it("stays quiet for a 404 that is not about an unregistered folder", async () => {
      const listener = jest.fn();
      const unsubscribe = subscribeToMiyoFolderNotRegistered(listener);
      rejectScanWith("No indexed context for source file");

      await expect(
        new MiyoClient().scanFolder("http://127.0.0.1:8742", "Vedas")
      ).rejects.toMatchObject({ status: 404 });
      expect(listener).not.toHaveBeenCalled();
      unsubscribe();
    });

    it("stops telling a subscriber once it unsubscribes", async () => {
      const listener = jest.fn();
      subscribeToMiyoFolderNotRegistered(listener)();
      rejectScanWith("Folder not registered: Vedas");

      await expect(
        new MiyoClient().scanFolder("http://127.0.0.1:8742", "Vedas")
      ).rejects.toMatchObject({ status: 404 });
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe("scanFolder()", () => {
    it("posts the folder path and force flag to /v0/scan and returns the scan status", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 202,
        json: { status: "started", path: "/vault" },
        text: "",
      } as RequestUrlResponse);

      const client = new MiyoClient();
      const result = await client.scanFolder("http://127.0.0.1:8742", "/vault", true);

      expect(result).toEqual({ status: "started", path: "/vault" });
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "http://127.0.0.1:8742/v0/scan",
          method: "POST",
          body: JSON.stringify({ path: "/vault", force: true }),
        })
      );
    });
  });

  describe("recommend()", () => {
    it("sends the agreed contract without logging conversation text even with debug enabled (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)", async () => {
      mockedGetSettings.mockReturnValue({ plusLicenseKey: "key", debug: true } as CopilotSettings);
      const response = {
        status: "ok",
        results: [],
        count: 0,
        skipped_files: [],
        context_truncated: true,
        execution_time_ms: 420,
      };
      mockedRequestUrl.mockResolvedValue({ status: 200, json: response } as RequestUrlResponse);
      const request = {
        folder_name: "Vault",
        messages: [{ role: "user" as const, content: "private conversation" }],
        draft: "private draft",
        excerpts: ["private excerpt"],
        file_paths: ["Vault/file.md"],
      };
      expect(await new MiyoClient().recommend("http://localhost:8742", request)).toEqual(response);
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "http://localhost:8742/v0/recommend",
          body: JSON.stringify(request),
        })
      );
      expect(JSON.stringify(mockedLogInfo.mock.calls)).not.toContain("private");
    });
    it("redacts malformed response parse errors (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)", async () => {
      mockedGetSettings.mockReturnValue({ plusLicenseKey: "key", debug: true } as CopilotSettings);
      mockedRequestUrl.mockResolvedValue({
        status: 400,
        json: "private echoed draft",
      } as RequestUrlResponse);
      await expect(
        new MiyoClient().recommend("http://localhost:8742", {
          folder_name: "Vault",
          draft: "private echoed draft",
        })
      ).rejects.toBeInstanceOf(MiyoRequestError);
      expect(JSON.stringify((logError as jest.Mock).mock.calls)).not.toContain(
        "private echoed draft"
      );
    });
    it("retains error codes without retaining a server echo (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 400,
        json: { code: "empty_context", detail: "private draft" },
      } as RequestUrlResponse);
      await expect(
        new MiyoClient().recommend("http://localhost:8742", { folder_name: "Vault" })
      ).rejects.toMatchObject({
        status: 400,
        errorCode: "empty_context",
        message: expect.not.stringContaining("private draft") as unknown,
      });
    });
    it.each([true, false])(
      "confirms a gateway 404 against Miyo health before classifying support: %s (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)",
      async (healthy) => {
        mockedRequestUrl
          .mockResolvedValueOnce({ status: 404, json: {} } as RequestUrlResponse)
          .mockResolvedValueOnce({
            status: healthy ? 200 : 503,
            json: healthy ? { status: "ok" } : {},
          } as RequestUrlResponse);
        await expect(
          new MiyoClient().recommend("http://localhost:8742", {
            folder_name: "Vault",
            draft: "topic",
          })
        ).rejects.toMatchObject(
          healthy ? { status: 501, errorCode: "not_implemented" } : { status: 404 }
        );
        expect(mockedRequestUrl).toHaveBeenCalledTimes(2);
        expect(mockedRequestUrl).toHaveBeenNthCalledWith(
          2,
          expect.objectContaining({ url: "http://127.0.0.1:8742/v0/health" })
        );
      }
    );
    it.each([{}, { status: "error" }])(
      "does not classify unhealthy or malformed health as compatibility: %j (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)",
      async (health) => {
        mockedRequestUrl
          .mockResolvedValueOnce({ status: 404, json: {} } as RequestUrlResponse)
          .mockResolvedValueOnce({ status: 200, json: health } as RequestUrlResponse);
        await expect(
          new MiyoClient().recommend("http://localhost:8742", {
            folder_name: "Vault",
            draft: "topic",
          })
        ).rejects.toMatchObject({ status: 404 });
      }
    );
  });

  describe("searchRelated()", () => {
    const baseUrl = "http://localhost:8742";
    const response = {
      status: "ok",
      results: [{ path: "Vault/answer.md", score: 0.8 }],
      count: 1,
      skipped_files: [],
      context_truncated: false,
      execution_time_ms: 1,
    };
    it("uses one file reference and preserves server results (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)", async () => {
      mockedRequestUrl.mockResolvedValue({ status: 200, json: response } as RequestUrlResponse);
      expect(
        await new MiyoClient().searchRelated(baseUrl, "Vault/seed.md", {
          folderName: "Vault",
          limit: 20,
        })
      ).toEqual(response);
      expect(mockedRequestUrl).toHaveBeenCalledTimes(1);
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: `${baseUrl}/v0/recommend`,
          body: JSON.stringify({ folder_name: "Vault", file_paths: ["Vault/seed.md"], limit: 20 }),
        })
      );
    });
    it("falls back on an old service's structured 501 (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)", async () => {
      mockedRequestUrl
        .mockResolvedValueOnce({
          status: 501,
          json: { error: "not_implemented" },
        } as RequestUrlResponse)
        .mockResolvedValueOnce({
          status: 200,
          json: { results: response.results },
        } as RequestUrlResponse);
      expect(
        await new MiyoClient().searchRelated(baseUrl, "Vault/seed.md", {
          folderName: "Vault",
          limit: 20,
        })
      ).toEqual({ results: response.results });
      expect(mockedRequestUrl).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          url: `${baseUrl}/v0/search/related`,
          body: JSON.stringify({ file_path: "Vault/seed.md", folder_name: "Vault", limit: 20 }),
        })
      );
    });
    it("preserves folderless legacy calls (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { results: [] },
      } as RequestUrlResponse);
      await new MiyoClient().searchRelated(baseUrl, "Vault/seed.md");
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({ url: `${baseUrl}/v0/search/related` })
      );
    });
    it("keeps source classification without legacy retrieval for skipped context (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { ...response, status: "no_usable_context", results: [] },
      } as RequestUrlResponse);
      await expect(
        new MiyoClient().searchRelated(baseUrl, "Vault/seed.md", { folderName: "Vault" })
      ).rejects.toMatchObject({ status: 404 });
      expect(mockedRequestUrl).toHaveBeenCalledTimes(1);
    });
    it.each([400, 401, 403, 413, 500, 501, 503])(
      "does not fall back on HTTP %s without unsupported-route proof (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)",
      async (status) => {
        mockedRequestUrl.mockResolvedValue({
          status,
          json: { code: "failure" },
        } as RequestUrlResponse);
        await expect(
          new MiyoClient().searchRelated(baseUrl, "Vault/seed.md", { folderName: "Vault" })
        ).rejects.toMatchObject({ status });
        expect(mockedRequestUrl).toHaveBeenCalledTimes(1);
      }
    );
    it("does not fall back on empty results or a transport failure (https://github.com/Brevilabs/obsidian-copilot-private/issues/383)", async () => {
      mockedRequestUrl.mockResolvedValueOnce({
        status: 200,
        json: { ...response, results: [], count: 0 },
      } as RequestUrlResponse);
      expect(
        (await new MiyoClient().searchRelated(baseUrl, "Vault/seed.md", { folderName: "Vault" }))
          .results
      ).toEqual([]);
      mockedRequestUrl.mockRejectedValueOnce(new Error("offline"));
      await expect(
        new MiyoClient().searchRelated(baseUrl, "Vault/seed.md", { folderName: "Vault" })
      ).rejects.toThrow("offline");
      expect(mockedRequestUrl).toHaveBeenCalledTimes(2);
    });
  });

  describe("fileStatus()", () => {
    it("gets one file status using Miyo's encoded public path (https://github.com/Brevilabs/miyo/issues/543)", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: {
          status: "excluded",
          reason: "exclude_pattern",
          rule: "daily notes/**",
        },
        text: "",
      } as RequestUrlResponse);

      const result = await new MiyoClient().fileStatus(
        "http://127.0.0.1:8742",
        "Work Vault/daily notes/Today.md"
      );

      expect(result).toEqual({
        status: "excluded",
        reason: "exclude_pattern",
        rule: "daily notes/**",
      });
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "http://127.0.0.1:8742/v0/folder/file-status?file_path=Work+Vault%2Fdaily+notes%2FToday.md",
          method: "GET",
          throw: false,
        })
      );
    });

    it("preserves the old-build error code as structured data (https://github.com/Brevilabs/obsidian-copilot-private/issues/280)", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 501,
        json: { error: "not_implemented" },
        text: '{"error":"not_implemented"}',
      } as RequestUrlResponse);

      await expect(
        new MiyoClient().fileStatus("http://127.0.0.1:8742", "vault/source.md")
      ).rejects.toMatchObject({
        status: 501,
        errorCode: "not_implemented",
      });
    });
  });

  describe("checkFolderRegistration()", () => {
    it("returns 'registered' on HTTP 200 and queries /v0/folder with the folder path", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { path: "MyVault" },
        text: "",
      } as RequestUrlResponse);

      const client = new MiyoClient();
      const result = await client.checkFolderRegistration("MyVault");

      expect(result).toBe("registered");
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "http://127.0.0.1:8742/v0/folder?path=MyVault",
          method: "GET",
          throw: false,
        })
      );
    });

    it("checks registration under the proxy path and encodes the folder query (https://github.com/Brevilabs/obsidian-copilot-private/issues/466)", async () => {
      mockResolveBaseUrl.mockResolvedValue("https://host.example/gateway/search/");
      mockedRequestUrl.mockResolvedValue({ status: 200 } as RequestUrlResponse);
      await expect(new MiyoClient().checkFolderRegistration("Shared & Notes")).resolves.toBe(
        "registered"
      );
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "https://host.example/gateway/search/v0/folder?path=Shared+%26+Notes",
          method: "GET",
        })
      );
    });
    it("returns 'unregistered' on HTTP 404", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 404,
        json: { detail: "folder not registered" },
        text: "",
      } as RequestUrlResponse);

      const client = new MiyoClient();
      await expect(client.checkFolderRegistration("MyVault")).resolves.toBe("unregistered");
    });

    it("returns 'error' on a 5xx status (not misread as unregistered)", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 500,
        json: {},
        text: "",
      } as RequestUrlResponse);

      const client = new MiyoClient();
      await expect(client.checkFolderRegistration("MyVault")).resolves.toBe("error");
    });

    it("returns 'error' when the request throws (network failure)", async () => {
      mockedRequestUrl.mockRejectedValue(new Error("network down"));

      const client = new MiyoClient();
      await expect(client.checkFolderRegistration("MyVault")).resolves.toBe("error");
    });

    it("returns 'error' when the base URL can't be resolved", async () => {
      mockResolveBaseUrl.mockResolvedValue(null);

      const client = new MiyoClient();
      await expect(client.checkFolderRegistration("MyVault")).resolves.toBe("error");
      expect(mockedRequestUrl).not.toHaveBeenCalled();
    });

    it("honors an explicit override URL", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { path: "MyVault" },
        text: "",
      } as RequestUrlResponse);

      const client = new MiyoClient();
      await client.checkFolderRegistration("MyVault", "http://192.168.1.10:8742");

      expect(mockResolveBaseUrl).toHaveBeenCalledWith({ overrideUrl: "http://192.168.1.10:8742" });
    });
  });

  describe("constructor()", () => {
    it("authenticates with the snapshot it was given, not whatever settings hold later", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 201,
        json: { path: "/Users/me/vault" },
        text: "",
      } as RequestUrlResponse);
      const client = new MiyoClient({ plusLicenseKey: "key-of-the-vault-that-asked" });

      mockedGetSettings.mockReturnValue({
        plusLicenseKey: "key-of-a-different-vault",
        debug: false,
      } as CopilotSettings);
      await client.addFolder({ path: "/Users/me/vault" });

      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: { Authorization: "Bearer key-of-the-vault-that-asked" },
        })
      );
    });

    it("reads the live key when given no snapshot, as short-lived callers expect", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 201,
        json: { path: "/Users/me/vault" },
        text: "",
      } as RequestUrlResponse);
      await new MiyoClient().addFolder({ path: "/Users/me/vault" });

      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: { Authorization: "Bearer plus-test-license" },
        })
      );
    });
  });

  describe("addFolder()", () => {
    it("registers a folder under the proxy path (https://github.com/Brevilabs/obsidian-copilot-private/issues/466)", async () => {
      mockResolveBaseUrl.mockResolvedValue("https://host.example/gateway/search");
      const folder = { path: "/vault", name: "Vault" };
      mockedRequestUrl.mockResolvedValue({ status: 201, json: folder } as RequestUrlResponse);
      await expect(new MiyoClient().addFolder({ path: "/vault" })).resolves.toEqual(folder);
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "https://host.example/gateway/search/v0/folder",
          method: "POST",
          body: JSON.stringify({ path: "/vault" }),
        })
      );
    });
    it("POSTs the request to /v0/folder and returns the created record on 201", async () => {
      const folderRecord = { path: "/Users/me/vault", exclude_folders: ["copilot"] };
      mockedRequestUrl.mockResolvedValue({
        status: 201,
        json: folderRecord,
        text: "",
      } as RequestUrlResponse);

      const client = new MiyoClient();
      const result = await client.addFolder({
        path: "/Users/me/vault",
        exclude_folders: ["copilot"],
      });

      expect(result).toEqual(folderRecord);
      expect(mockedRequestUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "http://127.0.0.1:8742/v0/folder",
          method: "POST",
          contentType: "application/json",
          body: JSON.stringify({ path: "/Users/me/vault", exclude_folders: ["copilot"] }),
          throw: false,
        })
      );
    });

    it("accepts 409 only after verifying the absolute vault path with the original endpoint and credentials (https://github.com/Brevilabs/obsidian-copilot-private/issues/402)", async () => {
      mockedRequestUrl
        .mockImplementationOnce(() => {
          mockedGetSettings.mockReturnValue({
            plusLicenseKey: "changed-license",
            debug: false,
          } as CopilotSettings);
          mockResolveBaseUrl.mockResolvedValue("http://127.0.0.1:9999");
          return Promise.resolve({
            status: 409,
            json: { detail: "Folder already registered" },
            text: "",
          } as RequestUrlResponse) as ReturnType<typeof requestUrl>;
        })
        .mockResolvedValueOnce({
          status: 200,
          json: { path: "/canonical/vault", allow_writes: false },
          text: "",
        } as RequestUrlResponse);

      await expect(new MiyoClient().addFolder({ path: "/Users/me/vault" })).resolves.toBeNull();
      expect(mockedRequestUrl).toHaveBeenCalledTimes(2);
      expect(mockedRequestUrl).toHaveBeenNthCalledWith(2, {
        url: "http://127.0.0.1:8742/v0/folder?path=%2FUsers%2Fme%2Fvault",
        method: "GET",
        headers: { Authorization: "Bearer plus-test-license" },
        throw: false,
      });
    });

    it.each([
      "Folder overlaps with existing registration: /Users/me/vault/subfolder",
      "Folder overlaps with existing registration: /Users/me",
      'A folder named "vault" is already registered',
    ])(
      "rejects an unregistered absolute vault path while preserving conflict detail: %s (https://github.com/Brevilabs/obsidian-copilot-private/issues/402)",
      async (detail) => {
        mockedRequestUrl
          .mockResolvedValueOnce({ status: 409, json: { detail }, text: "" } as RequestUrlResponse)
          .mockResolvedValueOnce({
            status: 404,
            json: { detail: "Folder not registered" },
            text: "",
          } as RequestUrlResponse);

        await expect(new MiyoClient().addFolder({ path: "/Users/me/vault" })).rejects.toThrow(
          `Miyo add-folder failed with status 409: ${detail}`
        );
        expect(
          mockedRequestUrl.mock.calls.map(([request]) =>
            typeof request === "string" ? "GET" : request.method
          )
        ).toEqual(["POST", "GET"]);
        expect(mockedRequestUrl).toHaveBeenLastCalledWith(
          expect.objectContaining({
            url: "http://127.0.0.1:8742/v0/folder?path=%2FUsers%2Fme%2Fvault",
          })
        );
      }
    );

    it.each([401, 500])(
      "preserves the original conflict when verification returns HTTP %s (https://github.com/Brevilabs/obsidian-copilot-private/issues/402)",
      async (status) => {
        mockedRequestUrl
          .mockResolvedValueOnce({
            status: 409,
            json: { detail: "Original conflict" },
            text: "",
          } as RequestUrlResponse)
          .mockResolvedValueOnce({
            status,
            json: {},
            text: "verification failed",
          } as RequestUrlResponse);
        await expect(new MiyoClient().addFolder({ path: "/Users/me/vault" })).rejects.toThrow(
          "Miyo add-folder failed with status 409: Original conflict"
        );
      }
    );

    it("preserves the original conflict when verification fails at the network level (https://github.com/Brevilabs/obsidian-copilot-private/issues/402)", async () => {
      mockedRequestUrl
        .mockResolvedValueOnce({
          status: 409,
          json: { detail: "Original conflict" },
          text: "",
        } as RequestUrlResponse)
        .mockRejectedValueOnce(new Error("verification network failure"));
      await expect(new MiyoClient().addFolder({ path: "/Users/me/vault" })).rejects.toThrow(
        "Miyo add-folder failed with status 409: Original conflict"
      );
    });

    it("preserves the original conflict after eight seconds when verification never responds (https://github.com/Brevilabs/obsidian-copilot-private/issues/402)", async () => {
      jest.useFakeTimers();
      try {
        mockedRequestUrl
          .mockResolvedValueOnce({
            status: 409,
            json: { detail: "Original conflict" },
            text: "",
          } as RequestUrlResponse)
          .mockReturnValueOnce(new Promise<never>(() => {}) as never);
        const result = expect(
          new MiyoClient().addFolder({ path: "/Users/me/vault" })
        ).rejects.toThrow("Miyo add-folder failed with status 409: Original conflict");

        await jest.advanceTimersByTimeAsync(8001);

        expect(mockedRequestUrl).toHaveBeenCalledTimes(2);
        await result;
        expect(jest.getTimerCount()).toBe(0);
      } finally {
        jest.useRealTimers();
      }
    });

    it("throws a detailed validation error on 400", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 400,
        json: { detail: "path must be absolute" },
        text: "",
      } as RequestUrlResponse);

      const client = new MiyoClient();
      await expect(client.addFolder({ path: "relative/path" })).rejects.toThrow(
        "Miyo add-folder failed with status 400: path must be absolute"
      );
    });

    it("throws when the request fails at the network level", async () => {
      mockedRequestUrl.mockRejectedValue(new Error("network down"));

      const client = new MiyoClient();
      await expect(client.addFolder({ path: "/Users/me/vault" })).rejects.toThrow("network down");
    });

    it("honors an explicit override URL", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 201,
        json: { path: "/Users/me/vault" },
        text: "",
      } as RequestUrlResponse);

      const client = new MiyoClient();
      await client.addFolder({ path: "/Users/me/vault" }, "http://127.0.0.1:9999");

      expect(mockResolveBaseUrl).toHaveBeenCalledWith({ overrideUrl: "http://127.0.0.1:9999" });
    });

    it("refuses addFolder after the URL and credentials resolve, so nothing is sent (https://github.com/Brevilabs/obsidian-copilot-private/issues/284)", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 201,
        json: { path: "/Users/me/vault" },
        text: "",
      } as RequestUrlResponse);
      const client = new MiyoClient();

      await expect(
        client.addFolder({ path: "/Users/me/vault" }, undefined, () => {
          throw new Error("lifecycle expired");
        })
      ).rejects.toThrow("lifecycle expired");

      expect(mockResolveBaseUrl).toHaveBeenCalled();
      expect(mockedRequestUrl).not.toHaveBeenCalled();
    });
  });

  describe("resolveBaseUrl()", () => {
    it("returns the URL discovered for the given override", async () => {
      await expect(new MiyoClient().resolveBaseUrl("http://192.168.1.10:8742")).resolves.toBe(
        "http://127.0.0.1:8742"
      );
      expect(mockResolveBaseUrl).toHaveBeenCalledWith({ overrideUrl: "http://192.168.1.10:8742" });
    });

    it("throws when discovery finds no Miyo base URL", async () => {
      mockResolveBaseUrl.mockResolvedValue(null);

      await expect(new MiyoClient().resolveBaseUrl()).rejects.toThrow(
        "Miyo base URL not available"
      );
    });
  });

  describe("isBackendAvailable()", () => {
    it("is true when /v0/health reports status ok", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { status: "ok" },
      } as RequestUrlResponse);

      await expect(new MiyoClient().isBackendAvailable()).resolves.toBe(true);
    });

    it("is false when /v0/health reports a status other than ok", async () => {
      mockedRequestUrl.mockResolvedValue({
        status: 200,
        json: { status: "starting" },
      } as RequestUrlResponse);

      await expect(new MiyoClient().isBackendAvailable()).resolves.toBe(false);
    });

    it("is false when the health request fails", async () => {
      mockedRequestUrl.mockRejectedValue(new Error("network down"));

      await expect(new MiyoClient().isBackendAvailable()).resolves.toBe(false);
    });
  });

  describe("fetchHealth()", () => {
    it.each(["", "/", "/gateway/search", "/gateway/search/"])(
      "returns health through the configured base path %s (https://github.com/Brevilabs/obsidian-copilot-private/issues/466)",
      async (prefix) => {
        const baseUrl = `https://host.example${prefix}`;
        mockResolveBaseUrl.mockResolvedValue(baseUrl);
        mockedRequestUrl.mockResolvedValue({
          status: 200,
          json: { status: "ok" },
        } as RequestUrlResponse);
        await expect(new MiyoClient().fetchHealth(baseUrl)).resolves.toEqual({ status: "ok" });
        expect(mockedRequestUrl).toHaveBeenCalledWith(
          expect.objectContaining({
            url: `https://host.example${prefix.replace(/\/$/, "")}/v0/health`,
            method: "GET",
          })
        );
      }
    );
    it("resolves null once the probe timeout elapses when the request never responds", async () => {
      jest.useFakeTimers();
      try {
        mockedRequestUrl.mockReturnValue(new Promise<never>(() => {}) as never);

        const client = new MiyoClient();
        const resultPromise = client.fetchHealth("http://127.0.0.1:8742");

        await jest.advanceTimersByTimeAsync(8001);

        await expect(resultPromise).resolves.toBeNull();
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
