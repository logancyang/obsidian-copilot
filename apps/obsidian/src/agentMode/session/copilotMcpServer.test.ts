import {
  createCopilotMcpServer,
  COPILOT_MCP_SERVER_NAME,
  promptHintsFor,
  SEND_FEEDBACK_TOOL,
  type CopilotMcpServer,
  type FindCallingChat,
  type HostedTool,
  type McpToolDefinition,
  type ToolProvider,
} from "./copilotMcpServer";
import type { AgentMcpServer } from "@/agentMode/session/types";
import { FEEDBACK_OFFER, type FeedbackOffer } from "@/agentMode/session/feedback/feedbackOffer";
import { fakeChat, fakeChatView, type FakeChat } from "@/agentMode/session/testing/fakeChat";
import { AI_SENDER, USER_SENDER } from "@/constants";

jest.mock("@/logger", () => ({ logError: jest.fn(), logWarn: jest.fn() }));

interface HttpResult {
  status: number;
  body: unknown;
  sessionId?: string;
}

function post(
  server: AgentMcpServer,
  body: unknown,
  options: { method?: string; headers?: Record<string, string>; url?: string } = {}
): Promise<HttpResult> {
  const http = jest.requireActual<typeof import("node:http")>("node:http");
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const request = http.request(
      options.url ?? server.url,
      {
        method: options.method ?? "POST",
        headers: { ...server.headers, "Content-Type": "application/json", ...options.headers },
      },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => (text += chunk));
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            body: text ? JSON.parse(text) : null,
            sessionId: response.headers["mcp-session-id"] as string | undefined,
          })
        );
      }
    );
    request.on("error", reject);
    request.end(options.method === "GET" ? undefined : payload);
  });
}

interface EventStream {
  status: number;
  contentType: string | undefined;
  nextEvent: () => Promise<string>;
  ended: Promise<void>;
  close: () => void;
}

function openEventStream(server: AgentMcpServer): Promise<EventStream> {
  const http = jest.requireActual<typeof import("node:http")>("node:http");
  return new Promise((resolve, reject) => {
    const request = http.request(
      server.url,
      { method: "GET", headers: { ...server.headers, Accept: "text/event-stream" } },
      (response) => {
        response.setEncoding("utf8");
        resolve({
          status: response.statusCode ?? 0,
          contentType: response.headers["content-type"],
          nextEvent: () => new Promise((data) => response.once("data", data)),
          ended: new Promise((done) => response.once("end", done)),
          close: () => request.destroy(),
        });
      }
    );
    request.on("error", reject);
    request.end();
  });
}

function rpc(id: number, method: string, params?: Record<string, unknown>) {
  return { jsonrpc: "2.0", id, method, ...(params ? { params } : {}) };
}

const COMPLAINT = {
  title: "Replied in Swedish to an English request",
  what_happened: "The agent answered 'hej' instead of English.",
  user_said: "Why do you switch to a different language?",
  repro: "1. Type a garbled 'commit and push'. 2. Observe a Swedish reply.",
};

const COMPLAINT_DRAFT = {
  title: COMPLAINT.title,
  whatHappened: COMPLAINT.what_happened,
  userSaid: COMPLAINT.user_said,
  repro: COMPLAINT.repro,
};

const NO_CHAT = () => null;

function offerIn(chat: FakeChat): FeedbackOffer | null {
  return chat.readChatState(FEEDBACK_OFFER);
}

const LOOKUP_DEFINITION = Object.freeze({ name: "lookup", inputSchema: { type: "object" } });

function lookupTool(call: HostedTool["call"] = jest.fn()): HostedTool {
  return {
    definition: LOOKUP_DEFINITION,
    turnedOffText: "lookup is off. Don't call it again.",
    call,
  };
}

const CONNECTORS_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/857";
const LIST_CHANGED_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1094";
const TEAMMATE_CONNECTORS_ISSUE =
  "https://github.com/Brevilabs/obsidian-copilot-private/issues/954";
const NOTION_SEARCH = Object.freeze({
  name: "notion_search",
  inputSchema: { type: "object" },
  annotations: { readOnlyHint: true },
});
const NOTION_CREATE = Object.freeze({
  name: "notion_create",
  inputSchema: { type: "object" },
  annotations: { readOnlyHint: false },
});

function connectorProvider(overrides: Partial<ToolProvider> = {}) {
  let listed: readonly McpToolDefinition[] = [];
  const provider = {
    refresh: jest.fn(async () => {
      listed = [NOTION_SEARCH, NOTION_CREATE];
    }),
    tools: jest.fn(() => listed),
    dispose: jest.fn(async () => {}),
    call: jest.fn(
      (name: string): ReturnType<ToolProvider["call"]> =>
        name.startsWith("notion_")
          ? Promise.resolve({ content: [{ type: "text", text: `ran ${name}` }], isError: false })
          : null
    ),
    ...overrides,
  };
  return provider;
}

describe("copilotMcpServer", () => {
  describe("createCopilotMcpServer()", () => {
    let server: CopilotMcpServer;

    beforeEach(() => {
      server = createCopilotMcpServer((toolName) => toolName === "send_feedback", []);
    });

    afterEach(() => server.dispose());

    it("hands each session a loopback MCP server named obsidian-copilot with its own bearer token", async () => {
      const first = await server.connect("session-a", "claude", NO_CHAT);
      const second = await server.connect("session-b", "claude", NO_CHAT);

      expect(first.name).toBe(COPILOT_MCP_SERVER_NAME);
      expect(first.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
      expect(second.url).toBe(first.url);
      expect(first.headers.Authorization).toMatch(/^Bearer [0-9a-f]{64}$/);
      expect(second.headers.Authorization).not.toBe(first.headers.Authorization);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/807 names only the tools marked read-only, so an agent can run them without asking and asks before the rest", async () => {
      server.dispose();
      server = createCopilotMcpServer(
        () => true,
        [
          lookupTool(),
          {
            ...lookupTool(),
            definition: { name: "peek", annotations: { readOnlyHint: true } },
          },
          {
            ...lookupTool(),
            definition: { name: "draw", annotations: { readOnlyHint: false } },
          },
        ]
      );

      const channel = await server.connect("session-a", "claude", NO_CHAT);

      expect(channel.readOnlyToolNames).toEqual(["send_feedback", "peek"]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/986 gives each session the prompt hints of the tools listed for it", async () => {
      server.dispose();
      server = createCopilotMcpServer(
        () => true,
        [
          {
            ...lookupTool(),
            definition: { name: "ask" },
            promptHint: "Ask with ask.",
            listedAs: ({ sessionKey }) => (sessionKey === "session-a" ? { name: "ask" } : null),
          },
        ]
      );

      const listed = await server.connect("session-a", "codex", NO_CHAT);
      const notListed = await server.connect("session-b", "codex", NO_CHAT);

      expect(listed.promptHints).toEqual(["Ask with ask."]);
      expect(notListed.promptHints).toEqual([]);
    });

    it(`${CONNECTORS_ISSUE} refreshes the connected services before handing a session its server, then lists their tools after its own and names their read-only ones`, async () => {
      server.dispose();
      server = createCopilotMcpServer(() => true, [], connectorProvider());

      const channel = await server.connect("session-a", "claude", NO_CHAT);
      const result = await post(channel, rpc(2, "tools/list"));

      expect(channel.readOnlyToolNames).toEqual(["send_feedback", "notion_search"]);
      expect(result.body).toMatchObject({
        result: { tools: [SEND_FEEDBACK_TOOL, NOTION_SEARCH, NOTION_CREATE] },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/862 leaves out a connector tool named like one of Copilot's own tools, whose calls reach Copilot's tool, so it neither lists twice nor makes Copilot's tool read-only", async () => {
      server.dispose();
      const clash = Object.freeze({
        name: "lookup",
        inputSchema: { type: "object" },
        annotations: { readOnlyHint: true },
      });
      server = createCopilotMcpServer(
        () => true,
        [lookupTool()],
        connectorProvider({ tools: jest.fn(() => [NOTION_SEARCH, clash]) })
      );

      const channel = await server.connect("session-a", "claude", NO_CHAT);
      const result = await post(channel, rpc(2, "tools/list"));

      expect(channel.readOnlyToolNames).toEqual(["send_feedback", "notion_search"]);
      expect(result.body).toEqual({
        jsonrpc: "2.0",
        id: 2,
        result: { tools: [SEND_FEEDBACK_TOOL, LOOKUP_DEFINITION, NOTION_SEARCH] },
      });
    });

    it(`${TEAMMATE_CONNECTORS_ISSUE} leaves a connector turned off for a teammate out of that teammate's chat and keeps it in other chats`, async () => {
      server.dispose();
      const turnedOff = jest.fn((agentSlug: string, toolName: string) =>
        agentSlug === "ada" && toolName === "notion_create" ? "Notion is turned off for Ada." : null
      );
      server = createCopilotMcpServer(() => true, [], connectorProvider(), undefined, turnedOff);

      const ada = await server.connect("session-a", "claude", NO_CHAT, false, "ada");
      const copilot = await server.connect("session-b", "claude", NO_CHAT);
      const adaTools = await post(ada, rpc(2, "tools/list"));
      const copilotTools = await post(copilot, rpc(3, "tools/list"));

      expect(adaTools.body).toMatchObject({
        result: { tools: [SEND_FEEDBACK_TOOL, NOTION_SEARCH] },
      });
      expect(copilotTools.body).toMatchObject({
        result: { tools: [SEND_FEEDBACK_TOOL, NOTION_SEARCH, NOTION_CREATE] },
      });
      expect(turnedOff).not.toHaveBeenCalledWith(expect.anything(), "send_feedback");
    });

    it.each([
      {
        case: "a teammate's own chat",
        connect: (s: CopilotMcpServer, findChat: FindCallingChat) =>
          s.connect("session-a", "claude", findChat, false, "ada"),
      },
      {
        case: "an OpenCode chat, by the teammate of the chat OpenCode names",
        connect: (s: CopilotMcpServer, findChat: FindCallingChat) =>
          s.connect("opencode", "opencode", findChat, true),
      },
    ])(
      `${TEAMMATE_CONNECTORS_ISSUE} answers a call to a connector turned off for the teammate in $case without running it or raising an error, so the agent stops retrying`,
      async ({ connect }) => {
        server.dispose();
        const provider = connectorProvider();
        server = createCopilotMcpServer(
          () => true,
          [],
          provider,
          undefined,
          (agentSlug) => (agentSlug === "ada" ? "Notion is turned off for Ada." : null)
        );
        const findChat = jest.fn(() => ({ ...fakeChat(), agentSlug: "ada" }));
        const channel = await connect(server, findChat);

        const result = await post(
          channel,
          rpc(4, "tools/call", {
            name: "notion_create",
            arguments: {},
            _meta: { "ai.opencode/sessionID": "ses_ada" },
          })
        );

        expect(result.body).toMatchObject({
          result: {
            content: [{ type: "text", text: "Notion is turned off for Ada." }],
            isError: false,
          },
        });
        expect(provider.call).not.toHaveBeenCalled();
      }
    );

    it(`${TEAMMATE_CONNECTORS_ISSUE} runs a connector call from an OpenCode chat whose teammate has it on, or from a Copilot chat`, async () => {
      server.dispose();
      const provider = connectorProvider();
      server = createCopilotMcpServer(
        () => true,
        [],
        provider,
        undefined,
        (agentSlug) => (agentSlug === "ada" ? "Notion is turned off for Ada." : null)
      );
      const findChat = jest.fn((id: string | null) =>
        id === "ses_leo" ? { ...fakeChat(), agentSlug: "leo" } : fakeChat()
      );
      const channel = await server.connect("opencode", "opencode", findChat, true);

      const leo = await post(
        channel,
        rpc(5, "tools/call", {
          name: "notion_create",
          arguments: {},
          _meta: { "ai.opencode/sessionID": "ses_leo" },
        })
      );
      const copilot = await post(
        channel,
        rpc(6, "tools/call", {
          name: "notion_create",
          arguments: {},
          _meta: { "ai.opencode/sessionID": "ses_copilot" },
        })
      );

      expect([leo.body, copilot.body]).toMatchObject([
        { result: { content: [{ type: "text", text: "ran notion_create" }] } },
        { result: { content: [{ type: "text", text: "ran notion_create" }] } },
      ]);
    });

    it(`${LIST_CHANGED_ISSUE} hands a session its server while the connected services are still loading, then lists their tools and names the read-only ones once they load`, async () => {
      server.dispose();
      let finishLoading = (): void => {};
      let listed: readonly McpToolDefinition[] = [];
      const provider = connectorProvider({
        refresh: jest.fn(
          () =>
            new Promise<void>((resolve) => {
              finishLoading = () => {
                listed = [NOTION_SEARCH, NOTION_CREATE];
                resolve();
              };
            })
        ),
        tools: jest.fn(() => listed),
      });
      server = createCopilotMcpServer(() => true, [], provider);

      const channel = await server.connect("session-a", "claude", NO_CHAT);
      const before = await post(channel, rpc(2, "tools/list"));
      finishLoading();
      await server.whenToolsLoaded();
      const after = await post(channel, rpc(3, "tools/list"));

      expect(before.body).toMatchObject({ result: { tools: [SEND_FEEDBACK_TOOL] } });
      expect(after.body).toMatchObject({
        result: { tools: [SEND_FEEDBACK_TOOL, NOTION_SEARCH, NOTION_CREATE] },
      });
      expect(channel.readOnlyToolNames).toEqual(["send_feedback", "notion_search"]);
    });

    it(`${LIST_CHANGED_ISSUE} names a session only in its initialize reply, a different one each time, so Codex opens the stream that tells it the tools changed`, async () => {
      const channel = await server.connect("session-a", "codex", NO_CHAT);

      const first = await post(channel, rpc(1, "initialize", { protocolVersion: "2025-06-18" }));
      const second = await post(channel, rpc(2, "initialize", { protocolVersion: "2025-06-18" }));
      const listing = await post(channel, rpc(3, "tools/list"));

      expect(first.sessionId).toMatch(/^[0-9a-f-]{36}$/);
      expect(second.sessionId).toMatch(/^[0-9a-f-]{36}$/);
      expect(second.sessionId).not.toBe(first.sessionId);
      expect(listing.sessionId).toBeUndefined();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/944 lists a tool that answers each listing as it describes itself to that session, and leaves it out where it answers none", async () => {
      server.dispose();
      const peek = Object.freeze({ name: "peek", description: "for session-a" });
      server = createCopilotMcpServer(
        () => true,
        [
          {
            ...lookupTool(),
            definition: { name: "peek" },
            listedAs: ({ sessionKey }) => (sessionKey === "session-a" ? peek : null),
          },
        ]
      );

      const listedTo = async (sessionKey: string) =>
        post(await server.connect(sessionKey, "claude", NO_CHAT), rpc(2, "tools/list"));

      await expect(listedTo("session-a")).resolves.toMatchObject({
        body: { result: { tools: [SEND_FEEDBACK_TOOL, peek] } },
      });
      await expect(listedTo("session-b")).resolves.toMatchObject({
        body: { result: { tools: [SEND_FEEDBACK_TOOL] } },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/945 tells a tool whether a listing is shared by every chat an OpenCode process runs, so one only some chats may call can still reach them", async () => {
      server.dispose();
      const listings: unknown[] = [];
      server = createCopilotMcpServer(
        () => true,
        [{ ...lookupTool(), listedAs: (listing) => (listings.push(listing), null) }]
      );

      await post(await server.connect("opencode", "opencode", NO_CHAT, true), rpc(2, "tools/list"));
      await post(await server.connect("session-a", "claude", NO_CHAT), rpc(3, "tools/list"));

      expect(listings).toEqual([
        { sessionKey: "opencode", backendId: "opencode", shared: true },
        { sessionKey: "session-a", backendId: "claude", shared: false },
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/987 tells a tool which agent a chat runs as, so the tool and its hint are offered by kind of chat", async () => {
      server.dispose();
      const listings: unknown[] = [];
      server = createCopilotMcpServer(
        () => true,
        [
          {
            ...lookupTool(),
            promptHint: "Look up with lookup.",
            listedAs: (listing) => (
              listings.push(listing),
              listing.agentSlug ? LOOKUP_DEFINITION : null
            ),
          },
        ]
      );

      const own = await server.connect("coco-chat", "codex", NO_CHAT, false, "coco");
      const copilot = await server.connect("copilot-chat", "codex", NO_CHAT);
      const ownTools = await post(own, rpc(2, "tools/list"));

      expect(listings).toContainEqual({
        sessionKey: "coco-chat",
        backendId: "codex",
        shared: false,
        agentSlug: "coco",
      });
      expect(ownTools).toMatchObject({
        body: { result: { tools: [SEND_FEEDBACK_TOOL, LOOKUP_DEFINITION] } },
      });
      expect([own.promptHints, copilot.promptHints]).toEqual([["Look up with lookup."], []]);
    });

    it(`${CONNECTORS_ISSUE} closes the connected services' connections when it is disposed`, () => {
      server.dispose();
      const provider = connectorProvider();
      server = createCopilotMcpServer(() => true, [], provider);

      server.dispose();

      expect(provider.dispose).toHaveBeenCalledTimes(1);
    });

    it(`${CONNECTORS_ISSUE} still hands a session its server with Copilot's own tools when the connected services can't be refreshed`, async () => {
      server.dispose();
      const provider = connectorProvider({ refresh: jest.fn().mockRejectedValue(new Error("x")) });
      server = createCopilotMcpServer(() => true, [], provider);

      const channel = await server.connect("session-a", "claude", NO_CHAT);

      expect(channel.readOnlyToolNames).toEqual(["send_feedback"]);
    });

    it(`${CONNECTORS_ISSUE} forwards a call to a connected service's tool and returns its result as the service gave it`, async () => {
      server.dispose();
      const provider = connectorProvider();
      server = createCopilotMcpServer(() => true, [], provider);
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(
        channel,
        rpc(3, "tools/call", { name: "notion_search", arguments: { query: "plans" } })
      );
      const unknown = await post(channel, rpc(4, "tools/call", { name: "linear_search" }));

      expect(provider.call).toHaveBeenCalledWith("notion_search", { query: "plans" });
      expect(result.body).toMatchObject({
        result: { content: [{ type: "text", text: "ran notion_search" }], isError: false },
      });
      expect(unknown.body).toMatchObject({
        result: { content: [{ type: "text", text: "Unknown tool: linear_search" }], isError: true },
      });
    });

    it("completes the MCP handshake by echoing a supported protocol version and advertising tools that can change", async () => {
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(channel, rpc(1, "initialize", { protocolVersion: "2025-03-26" }));

      expect(result).toEqual({
        status: 200,
        sessionId: expect.any(String),
        body: {
          jsonrpc: "2.0",
          id: 1,
          result: {
            protocolVersion: "2025-03-26",
            capabilities: { tools: { listChanged: true } },
            serverInfo: { name: COPILOT_MCP_SERVER_NAME, version: "1.0.0" },
          },
        },
      });
    });

    it("answers an unknown protocol version with the latest one it speaks", async () => {
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(channel, rpc(1, "initialize", { protocolVersion: "1999-01-01" }));

      expect(result.body).toMatchObject({ result: { protocolVersion: "2025-06-18" } });
    });

    it("lists only send_feedback, always loaded and read-only so agents see it without an approval prompt", async () => {
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(channel, rpc(2, "tools/list"));

      expect(result.body).toEqual({
        jsonrpc: "2.0",
        id: 2,
        result: { tools: [SEND_FEEDBACK_TOOL] },
      });
      expect(SEND_FEEDBACK_TOOL).toMatchObject({
        annotations: { readOnlyHint: true },
        _meta: { "anthropic/alwaysLoad": true },
      });
    });

    it("lists a hosted tool beside send_feedback when both are on", async () => {
      server.dispose();
      server = createCopilotMcpServer(() => true, [lookupTool()]);
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(channel, rpc(2, "tools/list"));

      expect(result.body).toEqual({
        jsonrpc: "2.0",
        id: 2,
        result: { tools: [SEND_FEEDBACK_TOOL, LOOKUP_DEFINITION] },
      });
    });

    it("lists only a hosted tool when send_feedback is off", async () => {
      server.dispose();
      server = createCopilotMcpServer((toolName) => toolName === "lookup", [lookupTool()]);
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(channel, rpc(2, "tools/list"));

      expect(result.body).toEqual({
        jsonrpc: "2.0",
        id: 2,
        result: { tools: [LOOKUP_DEFINITION] },
      });
    });

    it("hands a hosted tool call's arguments and the calling chat to the tool and returns its text, raising no feedback card", async () => {
      const call = jest.fn().mockResolvedValue({ text: '{"results":[]}', isError: false });
      server.dispose();
      server = createCopilotMcpServer(() => true, [lookupTool(call)]);
      const chat = fakeChat();
      const channel = await server.connect("session-a", "claude", () => chat);

      const result = await post(
        channel,
        rpc(3, "tools/call", { name: "lookup", arguments: { query: "sourdough" } })
      );

      expect(call).toHaveBeenCalledWith({ query: "sourdough" }, chat);
      expect(offerIn(chat)).toBeNull();
      expect(result.body).toEqual({
        jsonrpc: "2.0",
        id: 3,
        result: { content: [{ type: "text", text: '{"results":[]}' }], isError: false },
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4229 attributes a hosted call using OpenCode request metadata without adding a tool argument", async () => {
      const call = jest.fn().mockResolvedValue({ text: "ok", isError: false });
      server.dispose();
      server = createCopilotMcpServer(() => true, [lookupTool(call)]);
      const chat = fakeChat();
      const findChat = jest.fn(() => chat);
      const channel = await server.connect("opencode", "opencode", findChat);

      await post(
        channel,
        rpc(3, "tools/call", {
          name: "lookup",
          arguments: { query: "sourdough" },
          _meta: { "ai.opencode/sessionID": "ses_caller" },
        })
      );

      expect(findChat).toHaveBeenCalledWith("ses_caller");
      expect(call).toHaveBeenCalledWith({ query: "sourdough" }, chat);
    });

    it.each([undefined, {}, { "ai.opencode/sessionID": "" }, { "ai.opencode/sessionID": 42 }])(
      "https://github.com/logancyang/obsidian-copilot/issues/4229 ignores a model-written caller argument when transport metadata %p has no valid session",
      async (_meta) => {
        const call = jest.fn().mockResolvedValue({ text: "ok", isError: false });
        server.dispose();
        server = createCopilotMcpServer(() => true, [lookupTool(call)]);
        const findChat = jest.fn(() => null);
        const channel = await server.connect("opencode", "opencode", findChat);
        const args = { query: "plans", caller_session_id: "ses_guessed" };

        await post(channel, rpc(3, "tools/call", { name: "lookup", arguments: args, _meta }));

        expect(findChat).toHaveBeenCalledWith(null);
        expect(call).toHaveBeenCalledWith(args, null);
      }
    );

    it("hands a hosted tool no chat when the call can't be traced to one", async () => {
      const call = jest.fn().mockResolvedValue({ text: "ok", isError: false });
      server.dispose();
      server = createCopilotMcpServer(() => true, [lookupTool(call)]);
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      await post(channel, rpc(3, "tools/call", { name: "lookup", arguments: {} }));

      expect(call).toHaveBeenCalledWith({}, null);
    });

    it(`https://github.com/logancyang/obsidian-copilot/issues/4229 preserves connector arguments including a service-owned caller_session_id while keeping transport metadata separate`, async () => {
      server.dispose();
      const provider = connectorProvider();
      server = createCopilotMcpServer(() => true, [], provider);
      const channel = await server.connect("opencode", "opencode", NO_CHAT);

      await post(
        channel,
        rpc(3, "tools/call", {
          name: "notion_search",
          arguments: { query: "plans", caller_session_id: "service-owned" },
          _meta: { "ai.opencode/sessionID": "ses_caller" },
        })
      );

      expect(provider.call).toHaveBeenCalledWith("notion_search", {
        query: "plans",
        caller_session_id: "service-owned",
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/787 returns a hosted tool's image after its text", async () => {
      server.dispose();
      server = createCopilotMcpServer(
        () => true,
        [
          lookupTool(
            jest.fn().mockResolvedValue({
              text: "Rendered Flow.excalidraw.md.",
              isError: false,
              image: { data: "iVBORw0KGgo=", mimeType: "image/png" },
            })
          ),
        ]
      );
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(channel, rpc(3, "tools/call", { name: "lookup", arguments: {} }));

      expect(result.body).toMatchObject({
        result: {
          content: [
            { type: "text", text: "Rendered Flow.excalidraw.md." },
            { type: "image", data: "iVBORw0KGgo=", mimeType: "image/png" },
          ],
          isError: false,
        },
      });
    });

    it("marks a hosted tool's failed call as an error result", async () => {
      server.dispose();
      server = createCopilotMcpServer(
        () => true,
        [lookupTool(jest.fn().mockResolvedValue({ text: "Lookup failed.", isError: true }))]
      );
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(
        channel,
        rpc(3, "tools/call", { name: "lookup", arguments: { query: "x" } })
      );

      expect(result.body).toMatchObject({
        result: { content: [{ text: "Lookup failed." }], isError: true },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/733 answers a call to a switched-off hosted tool with its turned-off text and does not run it", async () => {
      const call = jest.fn();
      server.dispose();
      server = createCopilotMcpServer(
        (toolName) => toolName === "send_feedback",
        [lookupTool(call)]
      );
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(
        channel,
        rpc(3, "tools/call", { name: "lookup", arguments: { query: "x" } })
      );

      expect(call).not.toHaveBeenCalled();
      expect(result.body).toMatchObject({
        result: { content: [{ text: "lookup is off. Don't call it again." }], isError: false },
      });
    });

    it("lists no tools while send_feedback is switched off", async () => {
      server.dispose();
      server = createCopilotMcpServer(() => false, []);
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(channel, rpc(2, "tools/list"));

      expect(result.body).toEqual({ jsonrpc: "2.0", id: 2, result: { tools: [] } });
    });

    it("raises a send_feedback call's card in its own session's chat and tells the agent the card was shown", async () => {
      const own = fakeChat();
      const other = fakeChat();
      const channel = await server.connect("session-a", "claude", () => own);
      await server.connect("session-b", "claude", () => other);

      const result = await post(
        channel,
        rpc(3, "tools/call", { name: "send_feedback", arguments: COMPLAINT })
      );

      expect(offerIn(own)).toMatchObject({
        trigger: "agent",
        draft: COMPLAINT_DRAFT,
        status: "open",
      });
      expect(offerIn(other)).toBeNull();
      expect(result.body).toEqual({
        jsonrpc: "2.0",
        id: 3,
        result: {
          content: [
            { type: "text", text: "Shown to the user. Continue; don't mention it unless asked." },
          ],
          isError: false,
        },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1026 raises a send_feedback call's card after a failed shell command that the server's script check marks as Copilot's", async () => {
      server.dispose();
      server = createCopilotMcpServer(
        (toolName) => toolName === "send_feedback",
        [],
        undefined,
        (input) => (input as { command?: string }).command === "sh web-search.sh"
      );
      const chat = fakeChat(
        fakeChatView([
          { id: "u1", sender: USER_SENDER, message: "search", isVisible: true, timestamp: null },
          {
            id: "a1",
            sender: AI_SENDER,
            message: "",
            isVisible: true,
            timestamp: null,
            parts: [
              {
                kind: "tool_call",
                id: "search",
                title: "sh web-search.sh",
                status: "failed",
                input: { command: "sh web-search.sh" },
              },
            ],
          },
        ])
      );
      const channel = await server.connect("session-a", "codex", () => chat);

      await post(channel, rpc(3, "tools/call", { name: "send_feedback", arguments: COMPLAINT }));

      expect(offerIn(chat)).toMatchObject({ draft: COMPLAINT_DRAFT, status: "open" });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 tells the agent to stop when its chat already offered a report, and keeps the earlier card", async () => {
      const chat = fakeChat();
      const channel = await server.connect("session-a", "claude", () => chat);
      await post(channel, rpc(3, "tools/call", { name: "send_feedback", arguments: COMPLAINT }));
      const first = offerIn(chat);

      const result = await post(
        channel,
        rpc(4, "tools/call", {
          name: "send_feedback",
          arguments: { ...COMPLAINT, title: "A second complaint" },
        })
      );

      expect(offerIn(chat)).toBe(first);
      expect(result.body).toMatchObject({
        result: {
          content: [{ text: "Already offered this session. Don't call send_feedback again." }],
          isError: false,
        },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 tells the agent nothing was shown when a send_feedback call can't be traced to a chat", async () => {
      const channel = await server.connect("opencode", "opencode", NO_CHAT);

      const result = await post(
        channel,
        rpc(4, "tools/call", { name: "send_feedback", arguments: COMPLAINT })
      );

      expect(result.body).toMatchObject({
        result: {
          content: [
            {
              text: "Copilot couldn't tell which chat this came from, so nothing was shown. Don't call send_feedback again.",
            },
          ],
          isError: false,
        },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/733 answers a call to a switched-off send_feedback with the turned-off result and raises no card", async () => {
      let on = true;
      server.dispose();
      server = createCopilotMcpServer(() => on, []);
      const chat = fakeChat();
      const channel = await server.connect("session-a", "claude", () => chat);

      on = false;
      const result = await post(
        channel,
        rpc(4, "tools/call", { name: "send_feedback", arguments: COMPLAINT })
      );

      expect(offerIn(chat)).toBeNull();
      expect(result.body).toMatchObject({
        result: {
          content: [
            { text: "The user turned off feedback reports. Don't call send_feedback again." },
          ],
          isError: false,
        },
      });
    });

    it("treats a missing user_said as an agent-noticed problem and trims every field", async () => {
      const chat = fakeChat();
      const channel = await server.connect("session-a", "claude", () => chat);

      await post(
        channel,
        rpc(5, "tools/call", {
          name: "send_feedback",
          arguments: { title: "  Retracted answer  ", what_happened: "x", repro: "y" },
        })
      );

      expect(offerIn(chat)?.draft).toEqual({
        title: "Retracted answer",
        whatHappened: "x",
        userSaid: "",
        repro: "y",
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/4229 attributes feedback using transport metadata even when a model supplies a different caller argument", async () => {
      const chat = fakeChat();
      const findChat = jest.fn(() => chat);
      const channel = await server.connect("opencode", "opencode", findChat);

      await post(
        channel,
        rpc(6, "tools/call", {
          name: "send_feedback",
          arguments: { ...COMPLAINT, caller_session_id: "ses_guessed" },
          _meta: { "ai.opencode/sessionID": "ses_caller" },
        })
      );

      expect(findChat).toHaveBeenCalledWith("ses_caller");
      expect(offerIn(chat)?.draft).toEqual(COMPLAINT_DRAFT);
    });

    it("rejects a call missing a required field without raising a card", async () => {
      const chat = fakeChat();
      const channel = await server.connect("session-a", "claude", () => chat);

      const result = await post(
        channel,
        rpc(6, "tools/call", { name: "send_feedback", arguments: { title: "Only a title" } })
      );

      expect(offerIn(chat)).toBeNull();
      expect(result.body).toMatchObject({ result: { isError: true } });
    });

    it("reports an unknown tool or method as an error", async () => {
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const tool = await post(channel, rpc(7, "tools/call", { name: "delete_vault" }));
      const method = await post(channel, rpc(8, "resources/list"));

      expect(tool.body).toMatchObject({ result: { isError: true } });
      expect(method.body).toMatchObject({ error: { code: -32601 } });
    });

    it("acknowledges notifications with 202 and no body", async () => {
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const result = await post(channel, { jsonrpc: "2.0", method: "notifications/initialized" });

      expect(result).toEqual({ status: 202, body: null });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 refuses a request without a session's token, so nothing else on the machine can raise a card", async () => {
      const findChat = jest.fn(() => fakeChat());
      const channel = await server.connect("session-a", "claude", findChat);

      const result = await post(
        channel,
        rpc(9, "tools/call", { name: "send_feedback", arguments: COMPLAINT }),
        { headers: { Authorization: "Bearer forged" } }
      );

      expect(result.status).toBe(401);
      expect(findChat).not.toHaveBeenCalled();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/944 refuses an event stream without a session's token, so nothing else on the machine can hold one open", async () => {
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const results = await Promise.all([
        post(channel, "", { method: "GET", headers: { Authorization: "Bearer forged" } }),
        post(channel, "", { method: "GET", headers: { Authorization: "" } }),
      ]);

      expect(results.map((result) => result.status)).toEqual([401, 401]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/944 tells the agents still listening when one closed its event stream, and does nothing when no stream is open", async () => {
      expect(() => server.notifyToolsChanged()).not.toThrow();
      const gone = await openEventStream(await server.connect("session-a", "claude", NO_CHAT));
      const open = await openEventStream(await server.connect("session-b", "claude", NO_CHAT));

      gone.close();
      const event = open.nextEvent();
      server.notifyToolsChanged();

      await expect(event).resolves.toContain("notifications/tools/list_changed");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/944 tells each agent holding an event stream open to list the tools again, and ends a session's stream when it disconnects", async () => {
      const opencode = await openEventStream(
        await server.connect("opencode", "opencode", NO_CHAT, true)
      );
      const claude = await openEventStream(await server.connect("session-a", "claude", NO_CHAT));

      const events = Promise.all([opencode.nextEvent(), claude.nextEvent()]);
      server.notifyToolsChanged();
      server.disconnect("session-a");

      expect([opencode.status, opencode.contentType]).toEqual([200, "text/event-stream"]);
      await expect(events).resolves.toEqual([
        'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/tools/list_changed"}\n\n',
        'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/tools/list_changed"}\n\n',
      ]);
      await expect(claude.ended).resolves.toBeUndefined();
      server.dispose();
      await expect(opencode.ended).resolves.toBeUndefined();
    });

    it("rejects a request body over 16 MiB of UTF-8 without raising a card, even when it has fewer characters", async () => {
      const findChat = jest.fn(() => fakeChat());
      const channel = await server.connect("session-a", "claude", findChat);

      const result = await post(
        channel,
        rpc(5, "tools/call", {
          name: "send_feedback",
          arguments: { ...COMPLAINT, repro: "界".repeat(6_000_000) },
        })
      );

      expect(result).toMatchObject({ status: 400, body: { error: { code: -32700 } } });
      expect(findChat).not.toHaveBeenCalled();
    });

    it("answers other paths with 404, malformed JSON with a parse error and a non-object or batch with an invalid request", async () => {
      const channel = await server.connect("session-a", "claude", NO_CHAT);

      const missing = await post(channel, rpc(1, "ping"), {
        url: channel.url.replace("/mcp", "/other"),
      });
      const malformed = await post(channel, "{not json");
      const notAnObject = await post(channel, "null");
      const batch = await post(channel, JSON.stringify([rpc(1, "ping")]));

      expect(missing.status).toBe(404);
      expect(malformed).toMatchObject({ status: 400, body: { error: { code: -32700 } } });
      expect(notAnObject).toMatchObject({ status: 400, body: { error: { code: -32600 } } });
      expect(batch).toMatchObject({ status: 400, body: { error: { code: -32600 } } });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 hands a reconnected key its existing token and sends its calls to the newest chat lookup", async () => {
      const replaced = fakeChat();
      const current = fakeChat();
      const first = await server.connect("opencode", "opencode", () => replaced);

      const again = await server.connect("opencode", "opencode", () => current);
      await post(first, rpc(1, "tools/call", { name: "send_feedback", arguments: COMPLAINT }));

      expect(again).toEqual(first);
      expect(offerIn(current)).not.toBeNull();
      expect(offerIn(replaced)).toBeNull();
    });

    it("revokes a session's token on disconnect and leaves other sessions working", async () => {
      const kept = await server.connect("session-a", "claude", NO_CHAT);
      const revoked = await server.connect("session-b", "claude", NO_CHAT);

      server.disconnect("session-b");

      expect((await post(kept, rpc(1, "ping"))).status).toBe(200);
      expect((await post(revoked, rpc(1, "ping"))).status).toBe(401);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 fails a connect still waiting for the server to start when it is disposed", async () => {
      const pending = server.connect("session-a", "claude", NO_CHAT);

      server.dispose();

      await expect(pending).rejects.toThrow("The Copilot MCP server is closed.");
    });

    it("refuses new sessions after dispose", async () => {
      server.dispose();

      await expect(server.connect("session-a", "claude", NO_CHAT)).rejects.toThrow(
        "The Copilot MCP server is closed."
      );
    });
  });

  describe("promptHintsFor()", () => {
    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/986 returns, in tool order, the hint of each switched-on tool the listing offers, and nothing for a tool without a hint, one the listing leaves out, or one switched off", () => {
      const tools: HostedTool[] = [
        { ...lookupTool(), promptHint: "Look things up with lookup." },
        { ...lookupTool(), definition: { name: "peek" } },
        {
          ...lookupTool(),
          definition: { name: "ask" },
          promptHint: "Ask with ask.",
          listedAs: ({ sessionKey }) => (sessionKey === "session-a" ? { name: "ask" } : null),
        },
        { ...lookupTool(), definition: { name: "draw" }, promptHint: "Draw with draw." },
      ];
      const isToolOn = (toolName: string) => toolName !== "draw";

      expect(
        promptHintsFor(tools, isToolOn, { sessionKey: "session-a", backendId: "codex" })
      ).toEqual(["Look things up with lookup.", "Ask with ask."]);
      expect(
        promptHintsFor(tools, isToolOn, { sessionKey: "session-b", backendId: "codex" })
      ).toEqual(["Look things up with lookup."]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/999 words a tool's hint for the chat that lists it when the tool gives its hint per listing", () => {
      const tools: HostedTool[] = [
        {
          ...lookupTool(),
          promptHint: ({ agentSlug }) =>
            agentSlug ? "Look things up with lookup." : "Lookup is here. Look things up with it.",
        },
      ];

      expect(
        promptHintsFor(tools, () => true, {
          sessionKey: "a",
          backendId: "codex",
          agentSlug: "coco",
        })
      ).toEqual(["Look things up with lookup."]);
      expect(promptHintsFor(tools, () => true, { sessionKey: "b", backendId: "codex" })).toEqual([
        "Lookup is here. Look things up with it.",
      ]);
    });
  });
});
