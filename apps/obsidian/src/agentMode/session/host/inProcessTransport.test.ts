import { EMPTY_SESSION_STATE } from "@copilot/protocol/session";
import { chatTabs } from "@/agentMode/session/host/chatTabs";
import { connectInProcess } from "@/agentMode/session/host/inProcessTransport";
import {
  FakeTabChat,
  FakeTabsManager,
  NO_HOST_TABS,
} from "@/agentMode/session/host/testing/fakeTabsManager";
import { SessionHost } from "@/agentMode/session/host/SessionHost";
import { NO_COMMAND_HOST } from "@/agentMode/session/host/chatCommands";
import {
  FakeHostChat,
  FakeHostChats,
  FakeHostSlice,
} from "@/agentMode/session/host/testing/fakeHostChats";
import { EMPTY_PICKER_CATALOG } from "@copilot/protocol/pickerCatalog";
import type { HostCommand } from "@copilot/protocol/commands";
import type { ClientFrame, HostFrame } from "@copilot/protocol/frames";
import { findNonPlainField } from "@copilot/protocol/plainData";
import { defineChatExtension } from "@/agentMode/session/chatExtension";
import { mockTFile } from "@/__tests__/mockObsidian";
import { writePermissionRequest } from "@/agentMode/session/testing/permissionPrompts";
import type { SessionUsage } from "@copilot/protocol/sessionUsage";
import type { LiveChatCommand, LiveChatCommandResult } from "@/agentMode/session/types";

jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));

const USAGE: SessionUsage = { usedTokens: 1_000, contextWindow: 200_000, updatedAt: 1 };
const LATER_USAGE: SessionUsage = { usedTokens: 2_000, contextWindow: 200_000, updatedAt: 2 };

function hostWith(chat: FakeHostChat): SessionHost {
  return new SessionHost(
    new FakeHostChats({ "chat-1": chat }),
    NO_COMMAND_HOST,
    new FakeHostSlice(EMPTY_PICKER_CATALOG),
    NO_HOST_TABS
  );
}

const EVERY_COMMAND: readonly LiveChatCommand[] = [
  {
    name: "send",
    text: "Summarize",
    context: { notes: [{ path: "Plan.md", basename: "Plan" }], urls: [], folders: ["Research"] },
    promptContent: [{ type: "image", mimeType: "image/png", data: "AQID" }],
  },
  { name: "cancel" },
  { name: "takeWithdrawnPrompts" },
  { name: "resolvePermission", toolCallId: "tc-write", optionId: "allow_once" },
  { name: "resolvePermission", toolCallId: "tc-write", optionId: "allow_always" },
  { name: "answerQuestion", requestId: "q-1", answers: { "Which?": "a" } },
  { name: "resolvePlan", proposalId: "plan-1", decision: "feedback", feedbackText: "Shorter" },
  { name: "stopTask", taskId: "task-1" },
  { name: "withdrawMessage", promptId: "p-1" },
  { name: "sendWaitingNow" },
  { name: "actOnChatCard", cardKey: "note", action: "set", args: { text: "Hi", tags: ["a"] } },
];

function asProductionBuild<T>(run: () => T): T {
  const nodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    return run();
  } finally {
    process.env.NODE_ENV = nodeEnv;
  }
}

describe("inProcessTransport", () => {
  describe("connectInProcess()", () => {
    it.each([
      ["a development build", <T>(connect: () => T) => connect()],
      ["a production build", asProductionBuild],
    ])(
      "in %s, connects a client that holds a watched chat's state as soon as watch returns",
      (_build, build) => {
        const { client } = build(() => connectInProcess(hostWith(new FakeHostChat(USAGE))));

        client.watch("chat-1");

        expect(client.getState("chat-1")).toEqual({
          ...EMPTY_SESSION_STATE,
          backendId: "claude",
          canSwitchAgent: true,
          usage: USAGE,
          planUsage: null,
        });
      }
    );

    it("delivers a chat change to the client before the chat's notification returns", () => {
      const chat = new FakeHostChat(USAGE);
      const { client } = connectInProcess(hostWith(chat));
      client.watch("chat-1");
      const seen: (SessionUsage | null | undefined)[] = [];
      client.subscribe(() => seen.push(client.getState("chat-1")?.usage));

      chat.change({ usage: LATER_USAGE });

      expect(seen).toEqual([LATER_USAGE]);
    });

    it("applies, in order, a change a listener causes while the previous change is being delivered", () => {
      const chat = new FakeHostChat(USAGE);
      const other = new FakeHostChat(LATER_USAGE);
      const { client } = connectInProcess(
        new SessionHost(
          new FakeHostChats({ "chat-1": chat, "chat-2": other }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        )
      );
      client.watch("chat-1");
      const seen: (number | undefined)[] = [];
      let reacted = false;
      client.subscribe(() => {
        seen.push(client.getState("chat-1")?.usage?.usedTokens);
        if (reacted) return;
        reacted = true;
        client.watch("chat-2");
        chat.change({ usage: { ...USAGE, usedTokens: 3_000 } });
      });

      chat.change({ usage: LATER_USAGE });

      expect(seen).toEqual([2_000, 2_000, 3_000]);
      expect(client.getState("chat-1")?.usage?.usedTokens).toBe(3_000);
      expect(client.getState("chat-2")?.usage).toEqual(LATER_USAGE);
    });

    it("carries every chat command and each kind of result as plain data a JSON round trip leaves unchanged", async () => {
      const note = mockTFile({ path: "Plan.md", basename: "Plan", extension: "md" });
      const chat = new FakeHostChat(null, null, { toolPermissions: [writePermissionRequest()] });
      chat.cancel.mockRejectedValue(new Error("cancel failed"));
      chat.takeWithdrawnPrompts.mockReturnValue([
        { id: "p-1", text: "Also this", context: { notes: [note], urls: [] } },
      ]);
      const host = new SessionHost(
        new FakeHostChats({ "chat-1": chat }),
        {
          ...NO_COMMAND_HOST,
          cardKinds: [
            defineChatExtension({ key: { id: "note", initial: "" }, actions: { set: () => "Hi" } }),
          ],
          findNote: (path) => (path === note.path ? note : null),
        },
        new FakeHostSlice(EMPTY_PICKER_CATALOG),
        NO_HOST_TABS
      );
      const crossed: (ClientFrame | HostFrame)[] = [];
      const { client } = connectInProcess({
        connect: (toClient) => {
          const toHost = host.connect((frame) => toClient(record(frame)));
          return {
            view: toHost.view,
            receive: (frame) => toHost.receive(record(frame)),
            close: toHost.close,
          };
        },
      });
      function record<F extends ClientFrame | HostFrame>(frame: F): F {
        crossed.push(frame);
        return frame;
      }

      const results: LiveChatCommandResult[] = await Promise.all([
        ...EVERY_COMMAND.map((command) => client.command("chat-1", command)),
        client.command("chat-closed", { name: "sendWaitingNow" }),
      ]);

      expect(new Set(results.map((result) => (result.ok ? "ok" : result.code)))).toEqual(
        new Set(["ok", "invalid", "not_pending", "unsupported", "failed", "unknown_chat"])
      );
      expect(crossed).toHaveLength(2 * (EVERY_COMMAND.length + 1));
      for (const frame of crossed) {
        expect(findNonPlainField(frame)).toBeNull();
        expect(JSON.parse(JSON.stringify(frame))).toEqual(frame);
      }
    });

    it("carries the tab set, every host command and each kind of host result as plain data a JSON round trip leaves unchanged", async () => {
      const manager = new FakeTabsManager([
        new FakeTabChat("chat-1", { label: "Plan", agentSlug: "leo", status: "running" }),
      ]);
      manager.createSession = async () => {
        throw new Error("no agent");
      };
      const host = new SessionHost(
        new FakeHostChats(),
        NO_COMMAND_HOST,
        new FakeHostSlice(EMPTY_PICKER_CATALOG),
        chatTabs(manager, ({ agentSlug }) => ({ agentSlug, askedAgentWaitsOn: "question" }))
      );
      const crossed: (ClientFrame | HostFrame)[] = [];
      const { client } = connectInProcess({
        connect: (toClient) => {
          const toHost = host.connect((frame) => toClient(record(frame)));
          return {
            view: toHost.view,
            receive: (frame) => toHost.receive(record(frame)),
            close: toHost.close,
          };
        },
      });
      function record<F extends ClientFrame | HostFrame>(frame: F): F {
        crossed.push(frame);
        return frame;
      }
      const commands: HostCommand[] = [
        { name: "createChat" },
        { name: "closeTab", liveChatId: "chat-1" },
        { name: "renameChat", liveChatId: "gone", label: "Plan" },
        { name: "renameChat", liveChatId: "chat-1", label: 7 as unknown as string },
      ];

      client.watchHost();
      const results = await Promise.all(commands.map((command) => client.hostCommand(command)));

      expect(client.getHostState()?.tabs[0]).toMatchObject({
        liveChatId: "chat-1",
        agentSlug: "leo",
      });
      expect(results.map((result) => (result.ok ? "ok" : result.code))).toEqual([
        "failed",
        "ok",
        "unknown_chat",
        "invalid",
      ]);
      for (const frame of crossed) {
        expect(findNonPlainField(frame)).toBeNull();
        expect(JSON.parse(JSON.stringify(frame))).toEqual(frame);
      }
    });

    it("ends the client's connection on the host when the client is disposed, so the host stops listening for it", () => {
      const chat = new FakeHostChat(USAGE);
      const { client } = connectInProcess(hostWith(chat));
      client.watch("chat-1");

      client.dispose();

      expect(chat.listeners.size).toBe(0);
    });

    it("outside production, carries the connection's view in frozen frames of plain data a JSON round trip leaves unchanged", () => {
      const manager = new FakeTabsManager([new FakeTabChat("chat-1")]);
      const crossed: HostFrame[] = [];
      const host = new SessionHost(
        new FakeHostChats(),
        NO_COMMAND_HOST,
        new FakeHostSlice(EMPTY_PICKER_CATALOG),
        chatTabs(manager, ({ agentSlug }) => ({ agentSlug, askedAgentWaitsOn: null }))
      );
      const { client, view } = connectInProcess({
        connect: (toClient) =>
          host.connect((frame) => {
            crossed.push(frame);
            toClient(frame);
          }),
      });

      manager.showChat(view, "chat-1");
      client.watchView();
      manager.setView(view, { shown: null, scopeId: "garden" });

      expect(client.getView()).toEqual({ shown: null, scopeId: "garden" });
      expect(crossed.map((frame) => frame.type)).toEqual(["snapshot", "ops"]);
      for (const frame of crossed) {
        expect(Object.isFrozen(frame)).toBe(true);
        expect(findNonPlainField(frame)).toBeNull();
        expect(JSON.parse(JSON.stringify(frame))).toEqual(frame);
      }
    });

    it("outside production, rejects a host frame holding a value JSON cannot carry and names its field", () => {
      const chat = new FakeHostChat(USAGE);
      const { client } = connectInProcess(hostWith(chat));
      client.watch("chat-1");
      const notPlain = { ...LATER_USAGE, read: () => 2_000 } as SessionUsage;

      expect(() => chat.change({ usage: notPlain })).toThrow(
        'A chat protocol frame holds function at "ops[0].value.read", which cannot cross to another process.'
      );
    });

    it("outside production, refuses to send a command holding a value JSON cannot carry", async () => {
      const { client } = connectInProcess(hostWith(new FakeHostChat()));

      await expect(
        client.command("chat-1", {
          name: "actOnChatCard",
          cardKey: "note",
          action: "set",
          args: { at: new Date(0) },
        })
      ).rejects.toThrow('holds Date at "command.args.at"');
    });

    it("outside production, rejects a snapshot holding a class instance before the client sees it", () => {
      const usageWithMap = { ...USAGE, byModel: new Map([["sonnet", 1_000]]) } as SessionUsage;
      const { client } = connectInProcess(hostWith(new FakeHostChat(usageWithMap)));

      expect(() => client.watch("chat-1")).toThrow('holds Map at "state.usage.byModel"');
      expect(client.getState("chat-1")).toBeNull();
    });

    it("outside production, freezes the state it hands over so neither side can change the other's copy", () => {
      const usage = { ...USAGE };
      const { client } = connectInProcess(hostWith(new FakeHostChat(usage)));

      client.watch("chat-1");

      const state = client.getState("chat-1");
      expect(Object.isFrozen(state)).toBe(true);
      expect(Object.isFrozen(state?.usage)).toBe(true);
      expect(Object.isFrozen(usage)).toBe(true);
    });

    it("in a production build, hands over the host's objects as they are", () => {
      const usage = { ...USAGE };
      const { client } = asProductionBuild(() =>
        connectInProcess(hostWith(new FakeHostChat(usage)))
      );

      client.watch("chat-1");

      expect(client.getState("chat-1")?.usage).toBe(usage);
      expect(Object.isFrozen(usage)).toBe(false);
    });
  });
});
