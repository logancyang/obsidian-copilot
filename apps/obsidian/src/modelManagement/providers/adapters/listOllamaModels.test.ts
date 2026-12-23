import { findOllamaModel, listOllamaModels } from "./listOllamaModels";

jest.mock("@/utils", () => ({
  safeFetchNoThrow: jest.fn(),
}));

import { safeFetchNoThrow } from "@/utils";

const mockSafeFetch = safeFetchNoThrow as jest.MockedFunction<typeof safeFetchNoThrow>;

function fakeResponse(status: number, json: unknown): Response {
  return { status, json: async () => json, text: async () => "" } as unknown as Response;
}

type ShowPayloads = Record<string, { status?: number; json?: unknown }>;

function serveOllama(ids: string[], shows: ShowPayloads): void {
  mockSafeFetch.mockImplementation(async (url, init) => {
    if (url.endsWith("/v1/models")) {
      return fakeResponse(200, { data: ids.map((id) => ({ id })) });
    }
    if (url.endsWith("/api/show")) {
      const { model } = JSON.parse(init?.body as string) as { model: string };
      const show = shows[model];
      return fakeResponse(show?.status ?? 200, show?.json ?? {});
    }
    return fakeResponse(404, null);
  });
}

describe("listOllamaModels", () => {
  describe("listOllamaModels()", () => {
    beforeEach(() => {
      mockSafeFetch.mockReset();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 uses the num_ctx a model sets, over its trained context length", async () => {
      serveOllama(["qwen:gen"], {
        "qwen:gen": {
          json: {
            parameters: "num_ctx                        262144\ntemperature                    0.2",
            model_info: { "qwen3.context_length": 1048576 },
          },
        },
      });

      const result = await listOllamaModels("http://localhost:11434/v1");

      expect(result).toEqual({
        ok: true,
        modelIds: ["qwen:gen"],
        contextWindows: { "qwen:gen": 262144 },
      });
      expect(mockSafeFetch).toHaveBeenCalledWith("http://localhost:11434/api/show", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "qwen:gen" }),
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 falls back to the model's trained context length when it sets no num_ctx", async () => {
      serveOllama(["llama3.2"], {
        "llama3.2": {
          json: {
            parameters: "temperature                    0.7",
            model_info: { "general.architecture": "llama", "llama.context_length": 131072 },
          },
        },
      });

      const result = await listOllamaModels("http://localhost:11434/v1");

      expect(result).toEqual({
        ok: true,
        modelIds: ["llama3.2"],
        contextWindows: { "llama3.2": 131072 },
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 falls back to the trained context length when num_ctx is not a positive integer", async () => {
      serveOllama(["zero-ctx"], {
        "zero-ctx": {
          json: { parameters: "num_ctx 0", model_info: { "gemma3.context_length": 131072 } },
        },
      });

      const result = await listOllamaModels("http://localhost:11434/v1");

      expect(result).toEqual({
        ok: true,
        modelIds: ["zero-ctx"],
        contextWindows: { "zero-ctx": 131072 },
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 leaves a model without a context window when /api/show reports neither num_ctx nor a usable context length, keeping the others' windows", async () => {
      serveOllama(["known", "no-limits", "bad-limit"], {
        known: { json: { parameters: "num_ctx 8192" } },
        "no-limits": { json: { parameters: "temperature 0.7", model_info: {} } },
        "bad-limit": { json: { model_info: { "llama.context_length": "big" } } },
      });

      const result = await listOllamaModels("http://localhost:11434/v1");

      expect(result).toEqual({
        ok: true,
        modelIds: ["known", "no-limits", "bad-limit"],
        contextWindows: { known: 8192 },
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 still returns the model list without a context window when /api/show fails", async () => {
      mockSafeFetch.mockImplementation(async (url, init) => {
        if (url.endsWith("/v1/models")) {
          return fakeResponse(200, { data: [{ id: "broken" }, { id: "unreachable" }] });
        }
        const { model } = JSON.parse(init?.body as string) as { model: string };
        if (model === "broken") return fakeResponse(500, null);
        throw new Error("connection reset");
      });

      const result = await listOllamaModels("http://localhost:11434/v1");

      expect(result).toEqual({ ok: true, modelIds: ["broken", "unreachable"] });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 sends the API key to /api/show for Ollama behind an authenticating proxy", async () => {
      serveOllama(["gemma:gen"], {
        "gemma:gen": { json: { parameters: "num_ctx 131072" } },
      });

      const result = await listOllamaModels("https://ollama.example.com/v1/", { apiKey: "sk" });

      expect(result).toEqual({
        ok: true,
        modelIds: ["gemma:gen"],
        contextWindows: { "gemma:gen": 131072 },
      });
      expect(mockSafeFetch).toHaveBeenCalledWith("https://ollama.example.com/api/show", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer sk" },
        body: JSON.stringify({ model: "gemma:gen" }),
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 returns the listing error without calling /api/show", async () => {
      mockSafeFetch.mockResolvedValue(fakeResponse(401, null));

      const result = await listOllamaModels("http://localhost:11434/v1");

      expect(result).toEqual({ ok: false, message: "Authentication failed — check your API key." });
      expect(mockSafeFetch).toHaveBeenCalledTimes(1);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4980 also reports the context window of a saved name that Ollama runs but lists under another name", async () => {
      serveOllama(["notes:latest"], {
        "notes:latest": { json: { parameters: "num_ctx 12288" } },
        notes: { json: { parameters: "num_ctx 12288" } },
      });

      const result = await listOllamaModels("http://localhost:11434/v1", {
        savedModelIds: ["notes"],
      });

      expect(result).toEqual({
        ok: true,
        modelIds: ["notes:latest"],
        contextWindows: { "notes:latest": 12288, notes: 12288 },
      });
    });
  });

  describe("findOllamaModel()", () => {
    interface ServedModel {
      name: string;
      modifiedAt: string;
      numCtx: number;
      alsoAnswersTo: string[];
    }

    const NOTES: ServedModel = {
      name: "Team/Notes:Beta-3",
      modifiedAt: "2026-12-19T22:08:26.398668025-08:00",
      numCtx: 12288,
      alsoAnswersTo: ["team/notes:beta-3"],
    };
    const GEMMA: ServedModel = {
      name: "gemma4-obsidian:latest",
      modifiedAt: "2026-12-19T22:08:26.329697685-08:00",
      numCtx: 8192,
      alsoAnswersTo: ["gemma4-obsidian", "library/gemma4-obsidian"],
    };

    function serveNativeApi(models: ServedModel[], tagsStatus = 200): void {
      mockSafeFetch.mockImplementation(async (url, init) => {
        if (url.endsWith("/api/tags")) {
          return fakeResponse(tagsStatus, {
            models: models.map((m) => ({ name: m.name, modified_at: m.modifiedAt })),
          });
        }
        const { model } = JSON.parse(init?.body as string) as { model: string };
        if (model.includes(" ")) return fakeResponse(400, { error: "invalid model name" });
        const match = models.find((m) => m.name === model || m.alsoAnswersTo.includes(model));
        return match
          ? fakeResponse(200, {
              modified_at: match.modifiedAt,
              parameters: `num_ctx ${match.numCtx}`,
            })
          : fakeResponse(404, { error: `model '${model}' not found` });
      });
    }

    beforeEach(() => {
      mockSafeFetch.mockReset();
    });

    it.each([
      ["gemma4-obsidian", "gemma4-obsidian:latest", 8192],
      ["library/gemma4-obsidian", "gemma4-obsidian:latest", 8192],
      ["team/notes:beta-3", "Team/Notes:Beta-3", 12288],
      ["Team/Notes:Beta-3", "Team/Notes:Beta-3", 12288],
    ])(
      "https://github.com/logancyang/obsidian-copilot/issues/4980 finds the listed model that Ollama runs for the typed name %s",
      async (typed, id, contextWindow) => {
        serveNativeApi([NOTES, GEMMA]);

        expect(await findOllamaModel(typed, "http://localhost:11434/v1")).toEqual({
          id,
          contextWindow,
        });
      }
    );

    it("https://github.com/logancyang/obsidian-copilot/issues/4980 keeps the typed name, with its context window, when the list does not single out one model", async () => {
      serveNativeApi([GEMMA, { ...NOTES, modifiedAt: GEMMA.modifiedAt }]);

      expect(await findOllamaModel("gemma4-obsidian", "http://localhost:11434/v1")).toEqual({
        id: "gemma4-obsidian",
        contextWindow: 8192,
      });
    });

    it.each(["gemma5", "gemma4 obsidian"])(
      "https://github.com/logancyang/obsidian-copilot/issues/4980 finds nothing for %s, which Ollama does not have or accept",
      async (typed) => {
        serveNativeApi([GEMMA]);

        expect(await findOllamaModel(typed, "http://localhost:11434/v1")).toBeNull();
      }
    );

    it("https://github.com/logancyang/obsidian-copilot/issues/4980 keeps the typed name when the server has no native Ollama API to check it with", async () => {
      serveNativeApi([], 404);

      expect(await findOllamaModel("gemma5", "https://proxy.example/v1")).toEqual({ id: "gemma5" });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4980 keeps the typed name when Ollama cannot be reached", async () => {
      mockSafeFetch.mockRejectedValue(new Error("connection refused"));

      expect(await findOllamaModel("gemma5", "http://localhost:11434/v1")).toEqual({
        id: "gemma5",
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4980 sends the API key for Ollama behind an authenticating proxy", async () => {
      serveNativeApi([GEMMA]);

      await findOllamaModel("gemma4-obsidian", "https://ollama.example.com/v1/", { apiKey: "sk" });

      const headers = { "Content-Type": "application/json", Authorization: "Bearer sk" };
      expect(mockSafeFetch).toHaveBeenCalledWith("https://ollama.example.com/api/tags", {
        method: "GET",
        headers,
      });
      expect(mockSafeFetch).toHaveBeenCalledWith("https://ollama.example.com/api/show", {
        method: "POST",
        headers,
        body: JSON.stringify({ model: "gemma4-obsidian" }),
      });
    });
  });
});
