import { listOpenAICompatibleModels } from "./listOpenAICompatibleModels";

jest.mock("@/utils", () => ({
  safeFetchNoThrow: jest.fn(),
}));

import { safeFetchNoThrow } from "@/utils";

const mockSafeFetch = safeFetchNoThrow as jest.MockedFunction<typeof safeFetchNoThrow>;

function fakeResponse(status: number, json: unknown, text = ""): Response {
  return { status, json: async () => json, text: async () => text } as unknown as Response;
}

describe("listOpenAICompatibleModels", () => {
  describe("listOpenAICompatibleModels()", () => {
    beforeEach(() => {
      mockSafeFetch.mockReset();
    });

    it("returns the model ids from the OpenAI data list", async () => {
      mockSafeFetch.mockResolvedValue(
        fakeResponse(200, { data: [{ id: "llama3.2" }, { id: "qwen2.5-coder:7b" }] })
      );
      const result = await listOpenAICompatibleModels("http://localhost:11434/v1");
      expect(result).toEqual({
        ok: true,
        modelIds: ["llama3.2", "qwen2.5-coder:7b"],
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3840 returns the context window each model reports under a known context field, skipping models that report none", async () => {
      mockSafeFetch.mockResolvedValue(
        fakeResponse(200, {
          data: [
            { id: "vllm-model", max_model_len: 262144 },
            { id: "router-model", context_length: 131072 },
            { id: "groq-model", context_window: 32768 },
            { id: "mistral-model", max_context_length: 128000 },
            { id: "plain-model" },
            { id: "bad-model", context_length: "big" },
          ],
        })
      );
      const result = await listOpenAICompatibleModels("http://localhost:8000/v1");
      expect(result).toEqual({
        ok: true,
        modelIds: [
          "vllm-model",
          "router-model",
          "groq-model",
          "mistral-model",
          "plain-model",
          "bad-model",
        ],
        contextWindows: {
          "vllm-model": 262144,
          "router-model": 131072,
          "groq-model": 32768,
          "mistral-model": 128000,
        },
      });
    });

    it("requests /models from the base URL without its trailing slash", async () => {
      mockSafeFetch.mockResolvedValue(fakeResponse(200, { data: [] }));
      await listOpenAICompatibleModels("http://localhost:1234/v1/");
      expect(mockSafeFetch).toHaveBeenCalledWith("http://localhost:1234/v1/models", {
        method: "GET",
        headers: {},
      });
    });

    it("sends the Bearer key and organization headers when provided", async () => {
      mockSafeFetch.mockResolvedValue(fakeResponse(200, { data: [] }));
      await listOpenAICompatibleModels("https://api.example/v1", {
        apiKey: "sk-123",
        openAIOrgId: "org-9",
      });
      expect(mockSafeFetch).toHaveBeenCalledWith("https://api.example/v1/models", {
        method: "GET",
        headers: { Authorization: "Bearer sk-123", "OpenAI-Organization": "org-9" },
      });
    });

    it("fails without sending a request when the base URL is blank", async () => {
      const result = await listOpenAICompatibleModels("   ");
      expect(result.ok).toBe(false);
      expect(mockSafeFetch).not.toHaveBeenCalled();
    });

    it("reports an authentication failure without a /v1 hint for a 401", async () => {
      mockSafeFetch.mockResolvedValue(fakeResponse(401, {}));
      const result = await listOpenAICompatibleModels("http://localhost:1234", { apiKey: "bad" });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toMatch(/API key/i);
        expect(result.message).not.toMatch(/\/v1/);
      }
      expect(mockSafeFetch).toHaveBeenCalledTimes(1);
    });

    it("reports the message of a thrown network error", async () => {
      mockSafeFetch.mockRejectedValue(new Error("ECONNREFUSED"));
      const result = await listOpenAICompatibleModels("u");
      expect(result).toEqual({ ok: false, message: "ECONNREFUSED" });
    });

    it("reports a timeout when the request hangs past timeoutMs", async () => {
      mockSafeFetch.mockImplementation(() => new Promise(() => {}));
      const result = await listOpenAICompatibleModels("u", { timeoutMs: 5 });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.message).toMatch(/timed out/i);
    });

    it("sends a single request and adds a /v1 hint to a 404 when the base URL has no /v1", async () => {
      mockSafeFetch.mockResolvedValue(fakeResponse(404, undefined, "Not Found"));
      const result = await listOpenAICompatibleModels("http://127.0.0.1:1234");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toMatch(/HTTP 404/);
        expect(result.message).toMatch(/\/v1/);
      }
      expect(mockSafeFetch).toHaveBeenCalledTimes(1);
      expect(mockSafeFetch).toHaveBeenCalledWith("http://127.0.0.1:1234/models", {
        method: "GET",
        headers: {},
      });
    });

    it("adds no /v1 hint to a 404 when the base URL already ends in /v1", async () => {
      mockSafeFetch.mockResolvedValue(fakeResponse(404, undefined, "Not Found"));
      const result = await listOpenAICompatibleModels("http://localhost:1234/v1");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.message).not.toMatch(/add it to the base URL/);
      expect(mockSafeFetch).toHaveBeenCalledTimes(1);
    });

    it("adds no /v1 hint to a 404 when /v1 appears mid-path such as Groq's /openai/v1", async () => {
      mockSafeFetch.mockResolvedValue(fakeResponse(404, undefined, "Not Found"));
      const result = await listOpenAICompatibleModels("https://api.groq.com/openai/v1");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.message).not.toMatch(/add it to the base URL/);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 returns the num_ctx an Ollama server reports through /api/show for models its /v1 list leaves without a context window", async () => {
      const parameters: Record<string, string> = {
        "qwen:gen":
          'num_ctx                        262144\nstop                           "<|im_end|>"',
        "bonsai:dev": "num_ctx                        90112",
        "gemma4:12b": "draft_num_predict              3",
      };
      mockSafeFetch.mockImplementation(async (url, init) => {
        if (url === "http://localhost:11434/v1/models") {
          return fakeResponse(200, {
            data: [{ id: "qwen:gen" }, { id: "bonsai:dev" }, { id: "gemma4:12b" }],
          });
        }
        if (url === "http://localhost:11434/api/version") {
          return fakeResponse(200, { version: "0.13.0" });
        }
        const { model } = JSON.parse(init?.body as string) as { model: string };
        return fakeResponse(200, { parameters: parameters[model] });
      });
      const result = await listOpenAICompatibleModels("http://localhost:11434/v1");
      expect(result).toEqual({
        ok: true,
        modelIds: ["qwen:gen", "bonsai:dev", "gemma4:12b"],
        contextWindows: { "qwen:gen": 262144, "bonsai:dev": 90112 },
      });
      expect(mockSafeFetch).toHaveBeenCalledWith("http://localhost:11434/api/show", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "qwen:gen" }),
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 keeps the plain model list when the endpoint is not an Ollama server", async () => {
      mockSafeFetch.mockImplementation(async (url) =>
        url === "http://localhost:1234/v1/models"
          ? fakeResponse(200, { data: [{ id: "plain-model" }] })
          : fakeResponse(404, undefined, "Not Found")
      );
      const result = await listOpenAICompatibleModels("http://localhost:1234/v1");
      expect(result).toEqual({ ok: true, modelIds: ["plain-model"] });
      expect(mockSafeFetch).not.toHaveBeenCalledWith(
        "http://localhost:1234/api/show",
        expect.anything()
      );
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 sends the auth headers to the Ollama probes so a server behind an authenticating proxy is still read", async () => {
      const auth = { Authorization: "Bearer sk-proxy" };
      mockSafeFetch.mockImplementation(async (url, init) => {
        const authorized =
          (init?.headers as Record<string, string> | undefined)?.Authorization ===
          auth.Authorization;
        if (!authorized) return fakeResponse(401, {});
        if (url === "https://ollama.example/v1/models") {
          return fakeResponse(200, { data: [{ id: "qwen:gen" }] });
        }
        if (url === "https://ollama.example/api/version") {
          return fakeResponse(200, { version: "0.13.0" });
        }
        return fakeResponse(200, { parameters: "num_ctx                        32768" });
      });
      const result = await listOpenAICompatibleModels("https://ollama.example/v1", {
        apiKey: "sk-proxy",
      });
      expect(result).toEqual({
        ok: true,
        modelIds: ["qwen:gen"],
        contextWindows: { "qwen:gen": 32768 },
      });
      expect(mockSafeFetch).toHaveBeenCalledWith("https://ollama.example/api/version", {
        method: "GET",
        headers: auth,
      });
      expect(mockSafeFetch).toHaveBeenCalledWith("https://ollama.example/api/show", {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "qwen:gen" }),
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4710 keeps the listed models when an Ollama /api/show call fails", async () => {
      mockSafeFetch.mockImplementation(async (url) => {
        if (url === "http://localhost:11434/v1/models") {
          return fakeResponse(200, { data: [{ id: "qwen:gen" }] });
        }
        if (url === "http://localhost:11434/api/version") {
          return fakeResponse(200, { version: "0.13.0" });
        }
        throw new Error("ECONNRESET");
      });
      const result = await listOpenAICompatibleModels("http://localhost:11434/v1");
      expect(result).toEqual({ ok: true, modelIds: ["qwen:gen"] });
    });
  });
});
