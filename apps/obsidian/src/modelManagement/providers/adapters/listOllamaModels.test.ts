import { listOllamaModels } from "./listOllamaModels";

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

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 keeps a context window /v1/models already reports and asks /api/show only for the rest", async () => {
      mockSafeFetch.mockImplementation(async (url) =>
        url.endsWith("/v1/models")
          ? fakeResponse(200, {
              data: [{ id: "reported", context_length: 32768 }, { id: "unreported" }],
            })
          : fakeResponse(200, { parameters: "num_ctx 16384" })
      );

      const result = await listOllamaModels("http://localhost:11434/v1");

      expect(result).toEqual({
        ok: true,
        modelIds: ["reported", "unreported"],
        contextWindows: { reported: 32768, unreported: 16384 },
      });
      const shown = mockSafeFetch.mock.calls
        .filter(([url]) => url.endsWith("/api/show"))
        .map(([, init]) => JSON.parse(init?.body as string) as unknown);
      expect(shown).toEqual([{ model: "unreported" }]);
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
  });
});
