import { SessionClient } from "@copilot/protocol/client";
import type { CommandResult } from "@copilot/protocol/commands";
import type { ClientFrame, HostFrame } from "@copilot/protocol/frames";
import { EMPTY_HOST_STATE } from "@copilot/protocol/host";
import type { PickerCatalog } from "@copilot/protocol/pickerCatalog";
import { EMPTY_SESSION_STATE, type SessionState } from "@copilot/protocol/session";
import type { SessionUsage } from "@copilot/protocol/sessionUsage";
import type { ClientView } from "@copilot/protocol/view";

const USAGE: SessionUsage = { usedTokens: 1_000, contextWindow: 200_000, updatedAt: 1 };
const LATER_USAGE: SessionUsage = { usedTokens: 9_000, contextWindow: 200_000, updatedAt: 2 };
const STATE: SessionState = { ...EMPTY_SESSION_STATE, usage: USAGE, planUsage: null };

const CATALOG: PickerCatalog = { defaultAgent: "claude", agents: [] };
const LATER_CATALOG: PickerCatalog = { defaultAgent: "codex", agents: [] };

function hostSnapshot(seq: number, pickerCatalog: PickerCatalog = CATALOG): HostFrame {
  return { type: "snapshot", feed: "host", seq, state: { ...EMPTY_HOST_STATE, pickerCatalog } };
}

function catalogOps(from: number, pickerCatalog: PickerCatalog): HostFrame {
  return {
    type: "ops",
    feed: "host",
    from,
    ops: [{ type: "slice", key: "pickerCatalog", value: pickerCatalog }],
  };
}

const NOT_PENDING: CommandResult = {
  ok: false,
  code: "not_pending",
  message: "That question was already answered.",
};

function result(id: number, outcome: CommandResult, liveChatId = "chat-1"): HostFrame {
  return { type: "result", feed: "chat", liveChatId, id, result: outcome };
}

function connectedClient(): {
  client: SessionClient;
  sent: ClientFrame[];
  disconnect: jest.Mock;
} {
  const sent: ClientFrame[] = [];
  const disconnect = jest.fn();
  const client = new SessionClient((frame) => sent.push(frame), disconnect);
  return { client, sent, disconnect };
}

const VIEW: ClientView = { shown: "chat-1", scopeId: "garden" };

function viewSnapshot(seq: number, state: ClientView = VIEW): HostFrame {
  return { type: "snapshot", feed: "view", seq, state };
}

function shownOps(from: number, shown: string | null): HostFrame {
  return { type: "ops", feed: "view", from, ops: [{ type: "slice", key: "shown", value: shown }] };
}

function snapshot(seq: number, state: SessionState = STATE): HostFrame {
  return { type: "snapshot", feed: "chat", liveChatId: "chat-1", seq, state };
}

function usageOps(from: number, usage: SessionUsage): HostFrame {
  return {
    type: "ops",
    feed: "chat",
    liveChatId: "chat-1",
    from,
    ops: [{ type: "slice", key: "usage", value: usage }],
  };
}

describe("client", () => {
  describe("SessionClient", () => {
    describe("watch()", () => {
      it("subscribes to a live chat the first time it is watched, and not again for a second watcher", () => {
        const { client, sent } = connectedClient();

        client.watch("chat-1");
        client.watch("chat-1");

        expect(sent).toEqual([{ type: "subscribe", feed: "chat", liveChatId: "chat-1" }]);
      });

      it("unsubscribes and drops the replica once the last watcher releases the live chat", () => {
        const { client, sent } = connectedClient();
        const releaseFirst = client.watch("chat-1");
        const releaseSecond = client.watch("chat-1");
        client.receive(snapshot(0));

        releaseFirst();
        expect(client.getState("chat-1")).toEqual(STATE);
        expect(sent).not.toContainEqual({
          type: "unsubscribe",
          feed: "chat",
          liveChatId: "chat-1",
        });

        releaseSecond();
        expect(client.getState("chat-1")).toBeNull();
        expect(sent).toContainEqual({ type: "unsubscribe", feed: "chat", liveChatId: "chat-1" });
      });
    });

    describe("watchHost()", () => {
      it("subscribes to the host feed for its first watcher only, and unsubscribes and drops the replica after the last one releases it", () => {
        const { client, sent } = connectedClient();
        const releaseFirst = client.watchHost();
        const releaseSecond = client.watchHost();
        client.receive(hostSnapshot(0));

        releaseFirst();
        expect(client.getHostState()).toEqual({ ...EMPTY_HOST_STATE, pickerCatalog: CATALOG });
        releaseSecond();

        expect(sent).toEqual([
          { type: "subscribe", feed: "host" },
          { type: "unsubscribe", feed: "host" },
        ]);
        expect(client.getHostState()).toBeNull();
      });

      it("keeps the host feed apart from a live chat it also watches", () => {
        const { client, sent } = connectedClient();
        client.watch("chat-1");
        const releaseHost = client.watchHost();
        client.receive(snapshot(0));
        client.receive(hostSnapshot(7));

        releaseHost();

        expect(client.getState("chat-1")).toEqual(STATE);
        expect(client.getHostState()).toBeNull();
        expect(sent).not.toContainEqual({
          type: "unsubscribe",
          feed: "chat",
          liveChatId: "chat-1",
        });
      });
    });

    describe("watchView()", () => {
      it("subscribes to the connection's own view for its first watcher only, and unsubscribes and drops the replica after the last one releases it", () => {
        const { client, sent } = connectedClient();
        const releaseFirst = client.watchView();
        const releaseSecond = client.watchView();
        client.receive(viewSnapshot(0));

        releaseFirst();
        expect(client.getView()).toEqual(VIEW);
        releaseSecond();

        expect(sent).toEqual([
          { type: "subscribe", feed: "view" },
          { type: "unsubscribe", feed: "view" },
        ]);
        expect(client.getView()).toBeNull();
      });

      it("keeps the view apart from the host feed it also watches", () => {
        const { client } = connectedClient();
        client.watchHost();
        const releaseView = client.watchView();
        client.receive(hostSnapshot(4));
        client.receive(viewSnapshot(0));

        releaseView();

        expect(client.getView()).toBeNull();
        expect(client.getHostState()).toEqual({ ...EMPTY_HOST_STATE, pickerCatalog: CATALOG });
      });
    });

    describe("receive()", () => {
      it("applies view ops that continue the view's sequence, and asks the view for a fresh snapshot on a gap", () => {
        const { client, sent } = connectedClient();
        const listener = jest.fn();
        client.subscribe(listener);
        client.watchView();
        client.receive(viewSnapshot(1));
        client.receive(shownOps(2, "chat-2"));
        sent.length = 0;

        client.receive(shownOps(4, null));

        expect(client.getView()).toEqual({ shown: "chat-2", scopeId: "garden" });
        expect(listener).toHaveBeenCalledTimes(2);
        expect(sent).toEqual([{ type: "subscribe", feed: "view" }]);
      });

      it("ignores a view snapshot while nobody watches the view", () => {
        const { client } = connectedClient();

        client.receive(viewSnapshot(0));

        expect(client.getView()).toBeNull();
      });

      it("keeps the snapshot of a watched live chat as its replica and tells listeners", () => {
        const { client } = connectedClient();
        const listener = jest.fn();
        client.subscribe(listener);
        client.watch("chat-1");

        client.receive(snapshot(3));

        expect(client.getState("chat-1")).toEqual(STATE);
        expect(listener).toHaveBeenCalledTimes(1);
      });

      it("applies ops that continue the replica's sequence, in order", () => {
        const { client } = connectedClient();
        client.watch("chat-1");
        client.receive(snapshot(3, { ...EMPTY_SESSION_STATE, usage: null, planUsage: null }));

        client.receive({
          type: "ops",
          feed: "chat",
          liveChatId: "chat-1",
          from: 4,
          ops: [
            { type: "slice", key: "usage", value: USAGE },
            { type: "slice", key: "usage", value: LATER_USAGE },
          ],
        });
        client.receive(usageOps(6, USAGE));

        expect(client.getState("chat-1")).toEqual({
          ...EMPTY_SESSION_STATE,
          usage: USAGE,
          planUsage: null,
        });
      });

      it("asks for a fresh snapshot on a sequence gap and keeps the last good state until it arrives", () => {
        const { client, sent } = connectedClient();
        client.watch("chat-1");
        client.receive(snapshot(3));
        sent.length = 0;

        client.receive(usageOps(5, LATER_USAGE));

        expect(sent).toEqual([{ type: "subscribe", feed: "chat", liveChatId: "chat-1" }]);
        expect(client.getState("chat-1")).toEqual(STATE);
      });

      it("ignores ops after a gap until the fresh snapshot, then follows the snapshot's sequence", () => {
        const { client, sent } = connectedClient();
        client.watch("chat-1");
        client.receive(snapshot(3));
        client.receive(usageOps(5, LATER_USAGE));

        client.receive(usageOps(4, LATER_USAGE));
        client.receive(usageOps(6, LATER_USAGE));
        expect(client.getState("chat-1")).toEqual(STATE);
        expect(sent.filter((frame) => frame.type === "subscribe")).toHaveLength(2);

        client.receive(
          snapshot(6, { ...EMPTY_SESSION_STATE, usage: LATER_USAGE, planUsage: null })
        );
        client.receive(usageOps(7, USAGE));
        expect(client.getState("chat-1")).toEqual({
          ...EMPTY_SESSION_STATE,
          usage: USAGE,
          planUsage: null,
        });
      });

      it("treats ops that repeat sequence numbers it already applied as a gap", () => {
        const { client, sent } = connectedClient();
        client.watch("chat-1");
        client.receive(snapshot(3));
        sent.length = 0;

        client.receive(usageOps(3, LATER_USAGE));

        expect(sent).toEqual([{ type: "subscribe", feed: "chat", liveChatId: "chat-1" }]);
        expect(client.getState("chat-1")).toEqual(STATE);
      });

      it("applies host ops that continue the host feed's sequence, and asks the host feed for a fresh snapshot on a gap", () => {
        const { client, sent } = connectedClient();
        client.watchHost();
        client.receive(hostSnapshot(2));
        client.receive(catalogOps(3, LATER_CATALOG));
        sent.length = 0;

        client.receive(catalogOps(5, CATALOG));

        expect(client.getHostState()).toEqual({
          ...EMPTY_HOST_STATE,
          pickerCatalog: LATER_CATALOG,
        });
        expect(sent).toEqual([{ type: "subscribe", feed: "host" }]);
      });

      it("ignores a host snapshot while nobody watches the host feed", () => {
        const { client } = connectedClient();

        client.receive(hostSnapshot(0));

        expect(client.getHostState()).toBeNull();
      });

      it("ignores snapshots and ops for a live chat nobody watches", () => {
        const { client } = connectedClient();
        const listener = jest.fn();
        client.subscribe(listener);

        client.receive(snapshot(0));
        client.receive(usageOps(1, USAGE));

        expect(client.getState("chat-1")).toBeNull();
        expect(listener).not.toHaveBeenCalled();
      });
    });

    describe("command()", () => {
      it("sends the command to its live chat under a fresh id and settles with the result the host sends for that id", async () => {
        const { client, sent } = connectedClient();

        const settled = client.command("chat-1", {
          name: "resolvePermission",
          toolCallId: "call-1",
          optionId: "allow_once",
        });
        client.receive(result(1, { ok: true }));

        expect(sent).toEqual([
          {
            type: "command",
            feed: "chat",
            liveChatId: "chat-1",
            id: 1,
            command: { name: "resolvePermission", toolCallId: "call-1", optionId: "allow_once" },
          },
        ]);
        await expect(settled).resolves.toEqual({ ok: true });
      });

      it("settles each command in flight with its own result when the results arrive out of order", async () => {
        const { client } = connectedClient();

        const first = client.command("chat-1", {
          name: "resolvePlan",
          proposalId: "plan-1",
          decision: "reject",
        });
        const second = client.command("chat-2", {
          name: "answerQuestion",
          requestId: "ask-1",
          answers: {},
        });
        client.receive(result(2, NOT_PENDING, "chat-2"));
        client.receive(result(1, { ok: true }));

        await expect(first).resolves.toEqual({ ok: true });
        await expect(second).resolves.toEqual(NOT_PENDING);
      });

      it("settles with a result the host sends while the command is still being sent", async () => {
        const client: SessionClient = new SessionClient((frame) => {
          if (frame.type === "command") client.receive(result(frame.id, NOT_PENDING));
        });

        await expect(
          client.command("chat-1", {
            name: "resolvePlan",
            proposalId: "plan-1",
            decision: "reject",
          })
        ).resolves.toEqual(NOT_PENDING);
      });

      it("settles a command for a live chat nobody watches, and ignores a second result for the same id", async () => {
        const { client } = connectedClient();

        const settled = client.command("chat-1", {
          name: "resolvePlan",
          proposalId: "plan-1",
          decision: "reject",
        });
        client.receive(result(1, NOT_PENDING));
        client.receive(result(1, { ok: true }));

        await expect(settled).resolves.toEqual(NOT_PENDING);
        expect(client.getState("chat-1")).toBeNull();
      });
    });

    describe("hostCommand()", () => {
      it("sends a host command on the host feed under the same id sequence as chat commands, and settles with the host's result", async () => {
        const { client, sent } = connectedClient();

        const chat = client.command("chat-1", { name: "sendWaitingNow" });
        const host = client.hostCommand({
          name: "renameChat",
          liveChatId: "chat-1",
          label: "Plan",
        });
        client.receive({ type: "result", feed: "host", id: 2, result: NOT_PENDING });
        client.receive(result(1, { ok: true }));

        expect(sent).toEqual([
          {
            type: "command",
            feed: "chat",
            liveChatId: "chat-1",
            id: 1,
            command: { name: "sendWaitingNow" },
          },
          {
            type: "command",
            feed: "host",
            id: 2,
            command: { name: "renameChat", liveChatId: "chat-1", label: "Plan" },
          },
        ]);
        await expect(host).resolves.toEqual(NOT_PENDING);
        await expect(chat).resolves.toEqual({ ok: true });
      });

      it("settles a host command in flight as disconnected on dispose, and refuses one sent afterwards without sending it", async () => {
        const { client, sent } = connectedClient();
        const inFlight = client.hostCommand({ name: "createChat" });

        client.dispose();
        const late = client.hostCommand({ name: "createChat" });

        await expect(inFlight).resolves.toMatchObject({ ok: false, code: "disconnected" });
        await expect(late).resolves.toMatchObject({ ok: false, code: "disconnected" });
        expect(sent).toHaveLength(1);
      });
    });

    describe("dispose()", () => {
      it("tells its transport the connection ended, once, however often it is disposed", () => {
        const { client, disconnect } = connectedClient();

        client.dispose();
        client.dispose();

        expect(disconnect).toHaveBeenCalledTimes(1);
      });

      it("settles every command still in flight as disconnected and ignores results that arrive afterwards", async () => {
        const { client } = connectedClient();
        const settled = client.command("chat-1", {
          name: "resolvePermission",
          toolCallId: "call-1",
          optionId: "allow_once",
        });

        client.dispose();
        client.receive(result(1, { ok: true }));

        await expect(settled).resolves.toMatchObject({ ok: false, code: "disconnected" });
      });

      it("refuses a command sent after it was disposed as disconnected without sending it", async () => {
        const { client, sent } = connectedClient();
        client.dispose();

        await expect(
          client.command("chat-1", {
            name: "resolvePlan",
            proposalId: "plan-1",
            decision: "reject",
          })
        ).resolves.toMatchObject({
          ok: false,
          code: "disconnected",
        });
        expect(sent).toEqual([]);
      });
    });

    describe("subscribe()", () => {
      it("stops telling a listener about changes once it unsubscribes", () => {
        const { client } = connectedClient();
        const listener = jest.fn();
        const unsubscribe = client.subscribe(listener);
        client.watch("chat-1");

        unsubscribe();
        client.receive(snapshot(0));

        expect(listener).not.toHaveBeenCalled();
      });
    });

    describe("getHostState()", () => {
      it("returns null while the host feed is watched but its snapshot has not arrived", () => {
        const { client } = connectedClient();
        client.watchHost();

        expect(client.getHostState()).toBeNull();
      });
    });

    describe("getState()", () => {
      it("returns null for a watched live chat whose snapshot has not arrived", () => {
        const { client } = connectedClient();
        client.watch("chat-1");

        expect(client.getState("chat-1")).toBeNull();
      });

      it("returns the same state object until an op changes it, so React can skip renders", () => {
        const { client } = connectedClient();
        client.watch("chat-1");
        client.receive(snapshot(0));
        const first = client.getState("chat-1");

        expect(client.getState("chat-1")).toBe(first);
        client.receive(usageOps(1, LATER_USAGE));
        expect(client.getState("chat-1")).not.toBe(first);
      });
    });
  });
});
