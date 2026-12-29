import { OpencodeChildTaskRouter } from "./OpencodeChildTaskRouter";
import type { OpencodeChildUpdateNotification } from "./wireTranslate";
import type { SessionEvent } from "@/agentMode/session/types";
import type { SessionNotification } from "@agentclientprotocol/sdk";

type WireUpdate = SessionNotification["update"];

const ISSUE = "https://github.com/logancyang/obsidian-copilot/issues/5035";

interface Harness {
  router: OpencodeChildTaskRouter;
  events: SessionEvent[];
  chats: Set<string>;
  triggers: string[];
  parent: (sessionId: string, update: Record<string, unknown>) => void;
  child: (over: Record<string, unknown>) => void;
  dispatch: (sessionId: string, callId: string, description: string) => void;
  nameChild: (sessionId: string, callId: string, childId: string, status?: string) => void;
  failCall: (sessionId: string, callId: string) => void;
  started: (taskId: string) => Record<string, unknown>[];
  ended: (taskId: string) => Record<string, unknown>[];
  content: (taskIdCallId: string) => SessionEvent[];
}

function harness(chatIds = ["ses_root", "ses_other"]): Harness {
  const events: SessionEvent[] = [];
  const chats = new Set(chatIds);
  const triggers: string[] = [];
  const router = new OpencodeChildTaskRouter({
    emit: (event) => {
      events.push(event);
    },
    isChatSession: (sessionId) => chats.has(sessionId),
    compactionTriggerFor: (sessionId) => {
      triggers.push(sessionId);
      return "manual";
    },
    enrich: (event) => event,
  });
  const h: Harness = {
    router,
    events,
    chats,
    triggers,
    parent: (sessionId, update) =>
      router.onParentUpdate(sessionId, update as unknown as WireUpdate),
    child: (over) =>
      router.onChildFrame({
        rootSessionId: "ses_root",
        parentSessionId: "ses_root",
        depth: 1,
        title: "Read notes",
        type: "status",
        status: "created",
        ...over,
      } as unknown as OpencodeChildUpdateNotification),
    dispatch: (sessionId, callId, description) =>
      h.parent(sessionId, {
        sessionUpdate: "tool_call",
        toolCallId: callId,
        title: "subagent",
        rawInput: { description, prompt: `prompt of ${description}` },
        status: "in_progress",
      }),
    nameChild: (sessionId, callId, childId, status = "completed") =>
      h.parent(sessionId, {
        sessionUpdate: "tool_call_update",
        toolCallId: callId,
        status,
        rawOutput: { metadata: { sessionID: childId } },
      }),
    failCall: (sessionId, callId) =>
      h.parent(sessionId, {
        sessionUpdate: "tool_call_update",
        toolCallId: callId,
        status: "failed",
      }),
    started: (taskId) =>
      events
        .map((event) => event.update as Record<string, unknown>)
        .filter((update) => update.sessionUpdate === "task_started" && update.taskId === taskId),
    ended: (taskId) =>
      events
        .map((event) => event.update as Record<string, unknown>)
        .filter((update) => update.sessionUpdate === "task_ended" && update.taskId === taskId),
    content: (taskToolCallId) =>
      events.filter(
        (event) =>
          event.taskToolCallId === taskToolCallId &&
          event.update.sessionUpdate !== "task_started" &&
          event.update.sessionUpdate !== "task_ended"
      ),
  };
  return h;
}

const chunk = (text: string) => ({
  type: "update" as const,
  update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } },
});

describe("OpencodeChildTaskRouter", () => {
  describe("OpencodeChildTaskRouter", () => {
    describe("onParentUpdate()", () => {
      it(`binds a child named by result metadata and starts exactly one card with the dispatch metadata (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        h.child({ childSessionId: "ses_child1", ...chunk("hello") });
        expect(h.started("ses_child1")).toEqual([
          {
            sessionUpdate: "task_started",
            toolCallId: "call_A",
            taskId: "ses_child1",
            kind: "subagent",
            description: "Read notes",
            prompt: "prompt of Read notes",
          },
        ]);
        expect(h.content("call_A")).toHaveLength(1);
        h.child({ childSessionId: "ses_child1", status: "completed" });
        h.child({ childSessionId: "ses_child1", status: "completed" });
        expect(h.ended("ses_child1")).toEqual([
          { sessionUpdate: "task_ended", taskId: "ses_child1", status: "completed" },
        ]);
        expect(h.started("ses_child1")).toHaveLength(1);
      });

      it(`delivers frames buffered before the bind ahead of the frames that follow it (${ISSUE})`, () => {
        const h = harness();
        // The child's first frames arrive before any claim exists: they buffer. https://github.com/logancyang/obsidian-copilot/issues/5035
        h.child({ childSessionId: "ses_child1", ...chunk("first") });
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1", ...chunk("later") });
        const kinds = h.events.map(
          (event) => (event.update as { sessionUpdate?: string }).sessionUpdate ?? ""
        );
        expect(kinds[0]).toBe("task_started");
        expect(h.content("call_A")).toHaveLength(2);
        expect(h.started("ses_child1")).toHaveLength(1);
      });

      it(`an unclaimed child renders nothing, and one claimed after its end starts and settles in one drain (${ISSUE})`, () => {
        const h = harness();
        h.child({ childSessionId: "ses_ghost", ...chunk("work") });
        h.child({ childSessionId: "ses_ghost", status: "completed" });
        expect(h.events).toHaveLength(0);
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_ghost");
        // The buffered record renders whole: one card, started then completed by its own frames. https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(h.started("ses_ghost")).toHaveLength(1);
        expect(h.ended("ses_ghost")).toEqual([
          { sessionUpdate: "task_ended", taskId: "ses_ghost", status: "completed" },
        ]);
        expect(h.content("call_A")).toHaveLength(1);
      });

      it(`refuses another chat's result-metadata claim on an already routed child (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.dispatch("ses_other", "call_B", "Other work");
        h.nameChild("ses_other", "call_B", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        expect(h.started("ses_child1")).toHaveLength(1);
        const owners = new Set(h.events.map((event) => event.sessionId));
        expect(owners).toEqual(new Set(["ses_root"]));
      });

      it(`a chat whose stream a child first streamed under keeps it against another chat's later metadata (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_other", "call_B", "Read notes");
        h.child({
          childSessionId: "ses_child1",
          rootSessionId: "ses_other",
          parentSessionId: "ses_other",
          title: "Read notes",
        });
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({
          childSessionId: "ses_child1",
          rootSessionId: "ses_root",
          ...chunk("late claim"),
        });
        // The child stays delivered to its first claimer, regardless of the frame's declared root. https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(
          h.events
            .map((event) => event.update as Record<string, unknown>)
            .filter((update) => update.sessionUpdate === "task_started")
        ).toHaveLength(1);
        expect(new Set(h.events.map((event) => event.sessionId))).toEqual(new Set(["ses_other"]));
      });

      it(`a chat session id named as a child is never bound by either door (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_other");
        h.dispatch("ses_root", "call_B", "subagent other");
        h.child({ childSessionId: "ses_other", title: "subagent other" });
        expect(h.events).toHaveLength(0);
      });

      it(`a resume dispatch re-points the card: the old card ends stopped, then a new card starts (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        h.parent("ses_root", {
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read notes", sessionID: "ses_child1" },
          status: "in_progress",
        });
        // The swap rides the next delivered frame, in order with the child's stream. https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(h.ended("ses_child1")).toHaveLength(0);
        h.child({ childSessionId: "ses_child1", status: "running" });
        const kinds = h.events
          .map(
            (event) =>
              event.update as {
                sessionUpdate?: string;
                taskId?: string;
                toolCallId?: string;
                status?: string;
              }
          )
          .filter((update) => update.taskId === "ses_child1")
          .map(
            (update) => `${update.sessionUpdate ?? ""}:${update.toolCallId ?? update.status ?? ""}`
          );
        expect(kinds).toEqual(["task_started:call_A", "task_ended:stopped", "task_started:call_B"]);
      });

      it(`a resume rebind takes its card metadata from the newer dispatch (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1", "in_progress");
        h.child({ childSessionId: "ses_child1", title: "" });
        h.parent("ses_root", {
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Resumed notes", sessionID: "ses_child1" },
          status: "in_progress",
        });
        h.child({ childSessionId: "ses_child1", status: "running", title: "" });
        const starts = h.started("ses_child1");
        expect(starts).toHaveLength(2);
        expect(starts[1]).toMatchObject({ toolCallId: "call_B", description: "Resumed notes" });
      });

      it(`dispatch records evict the oldest beyond the cap, so an evicted title never binds (${ISSUE})`, () => {
        const h = harness();
        // 65 dispatches under a cap of 64: the first is gone, the newest remain live evidence.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        for (let i = 0; i < 65; i++) h.dispatch("ses_root", `call_${i}`, `title ${i}`);
        h.child({ childSessionId: "ses_child1", title: "title 0" });
        expect(h.started("ses_child1")).toHaveLength(0);
        h.child({ childSessionId: "ses_child2", title: "title 64" });
        expect(h.started("ses_child2")).toHaveLength(1);
      });

      it(`a failed dispatch settles the card its own call started (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1", "in_progress");
        h.child({ childSessionId: "ses_child1" });
        h.failCall("ses_root", "call_A");
        expect(h.ended("ses_child1")).toEqual([
          { sessionUpdate: "task_ended", taskId: "ses_child1", status: "failed" },
        ]);
        // A card under a different live call must survive this failure untouched. https://github.com/logancyang/obsidian-copilot/issues/5035
        h.dispatch("ses_root", "call_B", "Other");
        h.nameChild("ses_root", "call_B", "ses_child2", "in_progress");
        h.child({ childSessionId: "ses_child2" });
        h.failCall("ses_root", "call_A");
        expect(h.ended("ses_child2")).toHaveLength(0);
      });

      it(`a late-starting child of a failed call is settled at start, and a failed frame acquires nothing (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1", "in_progress");
        h.failCall("ses_root", "call_A");
        // The failure came before the child's first frame: the card is a record, ended at start. https://github.com/logancyang/obsidian-copilot/issues/5035
        h.child({ childSessionId: "ses_child1" });
        expect(h.started("ses_child1")).toHaveLength(1);
        expect(h.ended("ses_child1")).toEqual([
          { sessionUpdate: "task_ended", taskId: "ses_child1", status: "failed" },
        ]);
        // A failed frame naming a fresh child binds nothing. https://github.com/logancyang/obsidian-copilot/issues/5035
        h.parent("ses_root", {
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "failed",
          rawOutput: { metadata: { sessionID: "ses_fresh" } },
        });
        h.child({ childSessionId: "ses_fresh" });
        expect(h.started("ses_fresh")).toHaveLength(0);
      });

      it(`ignores non-tool frames carrying tool-call-shaped fields (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1", "in_progress");
        h.child({ childSessionId: "ses_child1" });
        // A crafted chunk frame wearing tool-call fields must change nothing: the live card stays
        // live and the id is not pre-marked failed.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.parent("ses_root", {
          sessionUpdate: "agent_message_chunk",
          toolCallId: "call_A",
          status: "failed",
          content: { type: "text", text: "x" },
        });
        expect(h.ended("ses_child1")).toHaveLength(0);
        h.parent("ses_root", {
          sessionUpdate: "agent_message_chunk",
          toolCallId: "call_Z",
          status: "failed",
          content: { type: "text", text: "x" },
        });
        h.dispatch("ses_root", "call_Z", "Late task");
        h.nameChild("ses_root", "call_Z", "ses_late");
        h.child({ childSessionId: "ses_late" });
        expect(h.started("ses_late")).toHaveLength(1);
        expect(h.ended("ses_late")).toHaveLength(0);
      });

      it(`refuses new binds beyond the routing-table cap without disturbing live cards (${ISSUE})`, () => {
        const h = harness();
        for (let i = 0; i < 300; i++) {
          h.dispatch("ses_root", `call_${i}`, `task ${i}`);
          h.nameChild("ses_root", `call_${i}`, `ses_child_${i}`);
          h.child({ childSessionId: `ses_child_${i}` });
        }
        expect(
          h.events.filter(
            (e) => (e.update as { sessionUpdate?: string }).sessionUpdate === "task_started"
          )
        ).toHaveLength(256);
        // The 257th child is not bound: its frames buffer; no card, no crash. https://github.com/logancyang/obsidian-copilot/issues/5035
        h.child({ childSessionId: "ses_child_299", ...chunk("x") });
        expect(h.started("ses_child_299")).toHaveLength(0);
      });

      it(`records nothing and binds nothing for a session that is not a live chat (${ISSUE})`, () => {
        const h = harness();
        // A child session's own forwarded stream is not dispatch evidence, and a
        // never-registered id can never own a card: both doors are closed at the entry.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.dispatch("ses_stranger", "call_A", "Read notes");
        h.child({
          childSessionId: "ses_child1",
          title: "Read notes",
          rootSessionId: "ses_stranger",
        });
        h.nameChild("ses_stranger", "call_A", "ses_child1");
        expect(h.events).toHaveLength(0);
      });

      it(`retires a completed dispatch so its title can no longer bind a later child (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.parent("ses_root", {
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "completed",
        });
        // The dispatch closed without naming a child; a later child showing the same title is not
        // evidence enough to pair it with a finished call.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.child({ childSessionId: "ses_late", title: "Read notes" });
        expect(h.started("ses_late")).toHaveLength(0);
      });

      it(`keeps the previous card metadata when a resume dispatch carries none (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1", title: "" });
        // A resume frame naming only the child session must not blank the running card's prompt.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.parent("ses_root", {
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { sessionID: "ses_child1" },
          status: "in_progress",
        });
        h.child({ childSessionId: "ses_child1", status: "running", title: "" });
        const starts = h.started("ses_child1");
        expect(starts).toHaveLength(2);
        expect(starts[1]).toMatchObject({ toolCallId: "call_B", prompt: "prompt of Read notes" });
      });

      it(`binds nothing for a late claim from a chat that has closed (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.chats.delete("ses_root");
        h.router.onChatClosed("ses_root");
        h.dispatch("ses_root", "call_B", "Read notes");
        h.nameChild("ses_root", "call_B", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        // A closed chat's late frames must not rebuild routing: the child buffers briefly, renders
        // nothing, and spends nothing.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(h.started("ses_child1")).toHaveLength(0);
        expect(h.ended("ses_child1")).toHaveLength(0);
      });
    });

    describe("onChildFrame()", () => {
      it(`maps interrupted to a stopped card end (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        h.child({ childSessionId: "ses_child1", status: "interrupted" });
        expect(h.ended("ses_child1")).toEqual([
          { sessionUpdate: "task_ended", taskId: "ses_child1", status: "stopped" },
        ]);
      });

      it(`binds a never-bound child by its unique live-dispatch title, and the title wins for the card description (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.child({ childSessionId: "ses_child1", title: "Read notes" });
        expect(h.started("ses_child1")).toHaveLength(1);
        expect(h.started("ses_child1")[0]).toMatchObject({ toolCallId: "call_A" });
      });

      it(`starts the card with the child's own title when it differs from the dispatch description (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Dispatch notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1", title: "Child label" });
        expect(h.started("ses_child1")).toHaveLength(1);
        expect(h.started("ses_child1")[0]).toMatchObject({ description: "Child label" });
      });

      it(`drains a child's own buffered frames when a later frame binds it by title (${ISSUE})`, () => {
        const h = harness();
        // The first frame arrives while nothing can bind it; the second finds the dispatch and
        // binds, so the buffered one must render first, under the same card.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.child({ childSessionId: "ses_child1", ...chunk("early") });
        h.dispatch("ses_root", "call_A", "Read notes");
        h.child({ childSessionId: "ses_child1" });
        expect(h.started("ses_child1")).toHaveLength(1);
        const texts = h
          .content("call_A")
          .map((event) => (event.update as { content?: { text?: string } }).content?.text);
        expect(texts).toEqual(["early"]);
      });

      it(`defers an ambiguous title to result metadata and never pairs the wrong dispatch (${ISSUE})`, () => {
        const h = harness();
        // Two Task-shape dispatches share one description: the title cannot say which owns the
        // child, so the door defers to the authoritative claim.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.dispatch("ses_root", "call_B1", "Read notes");
        h.dispatch("ses_root", "call_B2b", "Read notes");
        h.child({ childSessionId: "ses_child1", title: "Read notes" });
        expect(h.started("ses_child1")).toHaveLength(0);
        h.nameChild("ses_root", "call_B2b", "ses_child1");
        expect(h.started("ses_child1")).toHaveLength(1);
        expect(h.started("ses_child1")[0]).toMatchObject({ toolCallId: "call_B2b" });
      });

      it(`a terminal first frame never binds by title, only the authoritative door renders it (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        // Only the child's completed frame is ever seen: the title door refuses to conjure a card
        // from a mid-run join; a metadata claim renders the buffered record.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.child({ childSessionId: "ses_child1", status: "completed" });
        expect(h.started("ses_child1")).toHaveLength(0);
        h.nameChild("ses_root", "call_A", "ses_child1", "completed");
        expect(h.started("ses_child1")).toHaveLength(1);
        expect(h.ended("ses_child1")).toHaveLength(1);
      });

      it(`a title matching an ordinary tool call without a prompt is not dispatch evidence (${ISSUE})`, () => {
        const h = harness();
        h.parent("ses_root", {
          sessionUpdate: "tool_call",
          toolCallId: "call_note",
          title: "write",
          rawInput: { description: "Fix the note", path: "note.md" },
          status: "in_progress",
        });
        h.child({ childSessionId: "ses_child1", title: "Fix the note" });
        expect(h.started("ses_child1")).toHaveLength(0);
        // The authoritative door is unaffected: metadata on this very call still binds.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.nameChild("ses_root", "call_note", "ses_child1");
        expect(h.started("ses_child1")).toHaveLength(1);
      });

      it(`refuses a title bind when another buffered child shares the title (${ISSUE})`, () => {
        const h = harness();
        // First child buffers with no dispatch to bind it yet. https://github.com/logancyang/obsidian-copilot/issues/5035
        h.child({ childSessionId: "ses_child1", title: "Read notes" });
        h.dispatch("ses_root", "call_A", "Read notes");
        // A second child now presents the same unique-title evidence; binding it would guess. https://github.com/logancyang/obsidian-copilot/issues/5035
        h.child({ childSessionId: "ses_child2", title: "Read notes" });
        expect(h.started("ses_child2")).toHaveLength(0);
        expect(h.started("ses_child1")).toHaveLength(0);
        h.nameChild("ses_root", "call_A", "ses_child2");
        expect(h.started("ses_child2")).toHaveLength(1);
      });

      it(`never binds a second child to one dispatch (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.child({ childSessionId: "ses_child1", title: "Read notes" });
        h.child({ childSessionId: "ses_child2", title: "Read notes" });
        expect(h.started("ses_child1")).toHaveLength(1);
        expect(h.started("ses_child2")).toHaveLength(0);
      });

      it(`a frame whose declared root contradicts the bound owner still delivers to the bound owner (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        h.child({ childSessionId: "ses_child1", rootSessionId: "ses_other", ...chunk("x") });
        expect(new Set(h.events.map((event) => event.sessionId))).toEqual(new Set(["ses_root"]));
        expect(h.content("call_A")).toHaveLength(1);
      });

      it(`ignores sub-subagent frames at any depth (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1", "in_progress");
        h.child({ childSessionId: "ses_child1" });
        // A second, unrouted live dispatch bears the grandchild's title: only the depth guard can
        // keep its frames from title-binding onto it.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.dispatch("ses_root", "call_C", "Nested work");
        h.child({
          childSessionId: "ses_grandchild",
          parentSessionId: "ses_child1",
          depth: 2,
          title: "Nested work",
        });
        h.child({
          childSessionId: "ses_grandchild",
          parentSessionId: "ses_child1",
          depth: 2,
          title: "Nested work",
          ...chunk("nested"),
        });
        expect(h.started("ses_grandchild")).toHaveLength(0);
        expect(h.events.filter((event) => event.sessionId === "ses_root")).toHaveLength(1); // just the child's start https://github.com/logancyang/obsidian-copilot/issues/5035
      });

      it(`translates a child's frames against the owner chat's compaction context (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1", ...chunk("x") });
        expect(h.triggers).toContain("ses_root");
      });

      it(`buffers per child drop the oldest frames and the shared buffer bounds the children (${ISSUE})`, () => {
        const h = harness();
        for (let i = 0; i < 70; i++) h.child({ childSessionId: "ses_child1", ...chunk(`c${i}`) });
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        expect(h.content("call_A")).toHaveLength(64);
        // The six oldest frames went; the drain starts at the seventh.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(
          (h.content("call_A")[0].update as { content?: { text?: string } }).content?.text
        ).toBe("c6");
        // Many single-frame unbound children: the oldest are evicted, the newest keep their frames. https://github.com/logancyang/obsidian-copilot/issues/5035
        const many = harness();
        for (let i = 0; i < 130; i++)
          many.child({ childSessionId: `ses_buf_${i}`, ...chunk(`b${i}`) });
        many.dispatch("ses_root", "call_0", "Read notes");
        many.nameChild("ses_root", "call_0", "ses_buf_0");
        many.dispatch("ses_root", "call_1", "Read notes");
        many.nameChild("ses_root", "call_1", "ses_buf_129");
        expect(many.content("call_0")).toHaveLength(0);
        expect(many.content("call_1")).toHaveLength(1);
      });

      it(`refuses new title binds beyond the routing-table cap (${ISSUE})`, () => {
        const h = harness();
        // Fill the routing table through the authoritative door...
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        for (let i = 0; i < 256; i++) {
          h.dispatch("ses_root", `fill_${i}`, `filler ${i}`);
          h.nameChild("ses_root", `fill_${i}`, `ses_fill_${i}`);
        }
        // ...the title door must refuse at the same line the claim door holds.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.dispatch("ses_root", "call_T", "One more");
        h.child({ childSessionId: "ses_overflow", title: "One more" });
        expect(h.started("ses_overflow")).toHaveLength(0);
      });
    });

    describe("onChatClosed()", () => {
      it(`chat close settles its children's cards stopped and forgets their routing (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        h.router.onChatClosed("ses_root");
        expect(h.ended("ses_child1")).toEqual([
          { sessionUpdate: "task_ended", taskId: "ses_child1", status: "stopped" },
        ]);
        const before = h.events.length;
        h.child({ childSessionId: "ses_child1", ...chunk("after close") });
        expect(h.events).toHaveLength(before);
      });

      it(`closing one chat never touches another chat's cards (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_other", "call_B", "Other work");
        h.nameChild("ses_other", "call_B", "ses_childB");
        h.child({ childSessionId: "ses_childB", rootSessionId: "ses_other" });
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_childA");
        h.child({ childSessionId: "ses_childA" });
        const eventsBefore = h.events.length;
        h.router.onChatClosed("ses_other");
        expect(h.ended("ses_childB")).toHaveLength(1);
        expect(h.ended("ses_childA")).toHaveLength(0);
        // ses_root's child keeps streaming. https://github.com/logancyang/obsidian-copilot/issues/5035
        h.child({ childSessionId: "ses_childA", ...chunk("still running") });
        expect(h.events).toHaveLength(eventsBefore + 2); // one stopped end + one content frame https://github.com/logancyang/obsidian-copilot/issues/5035
      });

      it(`emits nothing for a claimed child that never started when its chat closes (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        // Claimed through metadata but the child never streamed: no card exists, so closing the
        // chat must not end one.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        h.router.onChatClosed("ses_root");
        expect(h.events).toHaveLength(0);
      });
    });

    describe("reset()", () => {
      it(`reset forgets all routing without emitting anything (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        const before = h.events.length;
        h.router.reset();
        expect(h.events).toHaveLength(before);
      });

      it(`after reset the same child binds afresh and starts one clean card (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        h.router.reset();
        h.dispatch("ses_root", "call_B", "Read notes");
        h.nameChild("ses_root", "call_B", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        // A stale route surviving the reset would surface as a stopped card before the new one.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(h.started("ses_child1")).toHaveLength(2);
        expect(h.ended("ses_child1")).toHaveLength(0);
      });

      it(`after reset another chat can claim what the previous connection routed (${ISSUE})`, () => {
        const h = harness();
        h.dispatch("ses_root", "call_A", "Read notes");
        h.nameChild("ses_root", "call_A", "ses_child1");
        h.child({ childSessionId: "ses_child1" });
        h.router.reset();
        h.dispatch("ses_other", "call_B", "Other notes");
        h.nameChild("ses_other", "call_B", "ses_child1");
        h.child({ childSessionId: "ses_child1", rootSessionId: "ses_other" });
        // The reset table must not carry the old owner's veto into the new connection.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const owners = new Set(
          h.events
            .filter(
              (event) =>
                (event.update as { sessionUpdate?: string }).sessionUpdate === "task_started"
            )
            .map((event) => event.sessionId)
        );
        expect(owners).toEqual(new Set(["ses_root", "ses_other"]));
      });
    });
  });
});
