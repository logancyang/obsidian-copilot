// Routes OpenCode child-session (subagent) activity onto the Task cards of the chat that
// dispatched it. The design rule is deliberately small: bind a child at most once, and only from
// a claim this chat's own stream produced - result metadata naming the child (authoritative), or
// the child's first frame matching the unique live dispatch of the chat it declares as its
// root (a one-shot convenience, never a re-bind). After a bind, the bound owner decides delivery
// exclusively; the frame's declared identities are never consulted again, so a mislabelled root
// or parent cannot move a card, steal a child, or delete another chat's records. A child nothing
// ever claims renders nothing: its frames buffer briefly and are dropped. Sub-subagents (depth >
// 1) are not rendered.
// https://github.com/logancyang/obsidian-copilot/issues/5035

import { logWarn } from "@/logger";
import type { SessionEvent, SessionId, CompactionTrigger } from "@/agentMode/session/types";
import type { SessionNotification } from "@agentclientprotocol/sdk";
import {
  acpUpdateToSessionUpdate,
  isFailedToolUpdate,
  opencodeChildEndStatus,
  opencodeChildStatus,
  type OpencodeChildUpdateNotification,
} from "./wireTranslate";

interface ChildDispatchMeta {
  description?: string;
  prompt?: string;
  subagentType?: string;
}

interface ChildDispatch extends ChildDispatchMeta {
  toolCallId: string;
}

interface ChildRoute {
  ownerSessionId: SessionId;
  toolCallId: string;
  meta?: ChildDispatchMeta;
}

interface ChildTaskRouterHost {
  emit(event: SessionEvent): void;
  isChatSession(sessionId: string): boolean;
  compactionTriggerFor(sessionId: SessionId): CompactionTrigger;
  enrich(event: SessionEvent): SessionEvent;
}

export class OpencodeChildTaskRouter {
  // Buffered child frames wait for that child's bind; the caps bound the memory a stream of
  // never-claimed child ids can hold. Terminal frames buffer too, so a child claimed only after
  // its end still renders its full record: the card starts and settles in the same drain rather
  // than running forever on a dropped final frame.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private static readonly MAX_BUFFERED_PER_CHILD = 64;
  private static readonly MAX_BUFFERED_CHILDREN = 128;
  // Live dispatches feed only the one-shot first-frame title bind; oldest-first eviction under
  // pathological streaming turns keeps the door's memory bounded.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private static readonly MAX_LIVE_DISPATCHES_PER_CHAT = 64;
  // Absolute routing-table cap: new binds beyond it are refused (existing routes are never
  // evicted, so a live card can never be orphaned by the cap itself).
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private static readonly MAX_ROUTED_CHILDREN = 256;

  private readonly routes = new Map<string, ChildRoute>();
  // The call whose delivery most recently owned each child's card lifecycle (started it, ended
  // it, or both): a newer call on the route is a resume and re-starts the card, while further
  // frames of the call that already owns it never do - not even after the card ended.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private readonly cardCall = new Map<string, string>();
  // The live-card record: present exactly while a card runs. It gates the single task_ended a
  // card gets (the settle removes it, so a second end of the same card finds nothing to settle)
  // and gates settles for children that were claimed but never started.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private readonly startedByChild = new Map<string, string>();
  // Per chat: in-flight subagent dispatches (metadata + description for the title door), keyed
  // by tool call id, retired at the call's terminal status.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private readonly liveDispatches = new Map<SessionId, Map<string, ChildDispatch>>();
  // `${sessionId}|${toolCallId}` of calls whose failure this process observed: a card their
  // child starts later is settled at start, because no future frame of a dead call will end it.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private readonly failedCalls = new Set<string>();
  private readonly buffered = new Map<string, OpencodeChildUpdateNotification[]>();

  constructor(private readonly host: ChildTaskRouterHost) {}

  // Observe the chat's own wire updates: record dispatches (for card metadata and the title
  // door), bind or resume children named by result metadata, retire dispatches at terminal
  // status, and settle a started card when its owning dispatch fails.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  onParentUpdate(sessionId: SessionId, update: SessionNotification["update"]): void {
    const kind = (update as { sessionUpdate?: string }).sessionUpdate;
    if (kind !== "tool_call" && kind !== "tool_call_update") return;
    const toolCallId = (update as { toolCallId?: unknown }).toolCallId;
    if (typeof toolCallId !== "string" || toolCallId.length === 0) return;
    // Only a chat's own stream is routing evidence: a session the UI holds no handler for can
    // never own a card, and recording its frames would only spend the routing table on routes
    // no one can see.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    if (!this.host.isChatSession(sessionId)) return;
    const rawInput = (update as { rawInput?: unknown }).rawInput as
      | {
          sessionID?: unknown;
          description?: unknown;
          prompt?: unknown;
          subagent_type?: unknown;
          agent?: unknown;
        }
      | undefined;

    if (kind === "tool_call") {
      // Dispatch bookkeeping (retirement, failure) rides tool_call_update frames. A hypothetical
      // single-frame terminal tool_call would only skip that bookkeeping, and its child's own
      // terminal frames still end its card - so this branch does not duplicate it.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      const meta = dispatchMeta(rawInput);
      const dispatches = this.dispatchesFor(sessionId);
      dispatches.set(toolCallId, { toolCallId, ...meta });
      if (dispatches.size > OpencodeChildTaskRouter.MAX_LIVE_DISPATCHES_PER_CHAT) {
        // One insert can only be one over: evict exactly the oldest.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const oldest: string | undefined = dispatches.keys().next().value;
        if (oldest !== undefined) dispatches.delete(oldest);
      }
      // A resume dispatch names its child outright: the same authoritative door as result
      // metadata.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      const addressed = typeof rawInput?.sessionID === "string" ? rawInput.sessionID : undefined;
      if (addressed) this.claimChild(sessionId, toolCallId, addressed, meta);
      return;
    }

    const failed = isFailedToolUpdate(update as { status?: unknown; rawOutput?: unknown });
    // A frame reporting failure is a dead dispatch: it acquires no child even when its metadata
    // names one, because no future frame of it will ever end the card such a bind would start.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    const named = failed ? undefined : namedChild(update);
    if (named !== undefined) {
      const dispatch = this.liveDispatches.get(sessionId)?.get(toolCallId);
      this.claimChild(
        sessionId,
        toolCallId,
        named,
        dispatch
          ? {
              description: dispatch.description,
              prompt: dispatch.prompt,
              subagentType: dispatch.subagentType,
            }
          : undefined
      );
    }
    if (failed) {
      this.failedCalls.add(`${sessionId}|${toolCallId}`);
      // A failed dispatch settles the card its own call started; a card still running under a
      // live call must be left alone.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      for (const [child, route] of this.routes) {
        if (route.ownerSessionId === sessionId && this.startedByChild.get(child) === toolCallId) {
          this.settleCard(child, "failed");
        }
      }
    }
    const status = (update as { status?: unknown }).status;
    const terminal = status === "completed" || status === "failed";
    if (terminal) this.liveDispatches.get(sessionId)?.delete(toolCallId);
  }

  // Route one child-session frame. After a bind the bound owner decides delivery exclusively:
  // the frame's declared root/parent is never consulted, so a contradicting claim on the wire
  // can neither reroute nor drop a routed child's frames.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  onChildFrame(frame: OpencodeChildUpdateNotification): void {
    // Sub-subagents are a documented non-goal: nothing binds them, nothing renders them.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    if (frame.depth !== 1) return;
    const child = frame.childSessionId;
    let route = this.routes.get(child);
    if (!route) {
      route = this.bindByFirstClaim(frame);
      if (!route) {
        this.bufferFrame(frame);
        return;
      }
      for (const earlier of this.takeBuffered(child)) this.deliver(route, earlier);
    }
    this.deliver(route, frame);
  }

  // Chat teardown: retire everything this chat owns - its children's cards (settled as stopped;
  // the settle itself retires the live-card record) and card-call records, its dispatches and
  // failed-call marks. The table is flat and owner-keyed, so no cleanup here can touch another
  // chat's children.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  onChatClosed(sessionId: SessionId): void {
    for (const [child, route] of [...this.routes]) {
      if (route.ownerSessionId !== sessionId) continue;
      // Settle while the route still exists: settleCard delivers through it.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      this.settleCard(child, "stopped");
      this.routes.delete(child);
      this.cardCall.delete(child);
    }
    this.liveDispatches.delete(sessionId);
    for (const key of [...this.failedCalls]) {
      if (key.startsWith(`${sessionId}|`)) this.failedCalls.delete(key);
    }
  }

  // Process exit/shutdown: forget everything without emitting (the cards die with the process).
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  reset(): void {
    this.routes.clear();
    this.cardCall.clear();
    this.startedByChild.clear();
    this.liveDispatches.clear();
    this.failedCalls.clear();
    this.buffered.clear();
  }

  // The authoritative door: result metadata (or a resume dispatch) on this chat's own call binds
  // the child to this chat - first claim wins; a different chat's later claim is refused; the
  // same chat may re-point the bind (resume) onto a newer call. A chat session id is never a
  // child, whichever frame names it.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private claimChild(
    sessionId: SessionId,
    toolCallId: string,
    childSessionId: string,
    meta?: ChildDispatchMeta
  ): void {
    if (childSessionId.length === 0) return;
    if (this.host.isChatSession(childSessionId)) return;
    const existing = this.routes.get(childSessionId);
    if (existing) {
      if (existing.ownerSessionId !== sessionId) {
        logWarn(
          `[AgentMode] refusing ${sessionId}'s claim on child ${childSessionId}: already routed to another chat`
        );
        return;
      }
      existing.toolCallId = toolCallId;
      // A re-claim whose dispatch carries no metadata (a resume frame naming only the session
      // id) must not erase the card data the original claim stored.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (meta && (meta.description || meta.prompt || meta.subagentType)) existing.meta = meta;
      return;
    }
    if (this.routes.size >= OpencodeChildTaskRouter.MAX_ROUTED_CHILDREN) {
      logWarn(`[AgentMode] child routing table full; refusing ${childSessionId}`);
      return;
    }
    const route: ChildRoute = { ownerSessionId: sessionId, toolCallId, meta };
    this.routes.set(childSessionId, route);
    for (const earlier of this.takeBuffered(childSessionId)) this.deliver(route, earlier);
  }

  // The one-shot convenience door: a never-bound depth-1 child's frames may bind it to the chat
  // it declares as its root, but only when exactly one of that chat's live dispatches carries
  // this exact title in Task-tool shape (description plus prompt) and no other buffered child is
  // waiting under the same title - ambiguous evidence defers to the authoritative door. Binds
  // here are re-claimable by the same chat's
  // later metadata (a resume); never by another chat.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private bindByFirstClaim(frame: OpencodeChildUpdateNotification): ChildRoute | undefined {
    if (isTerminalStatus(frame)) return undefined;
    // A chat session is never another chat's child, whichever door names it.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    if (this.host.isChatSession(frame.childSessionId)) return undefined;
    const title = frame.title;
    if (typeof title !== "string" || title.length === 0) return undefined;
    const dispatches = this.liveDispatches.get(frame.rootSessionId);
    if (!dispatches) return undefined;
    // A dispatch is title evidence only in the shape OpenCode's Task tool produces (a description
    // plus a prompt): a coincidental description on an ordinary tool call cannot claim a child.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    const matches = [...dispatches.values()].filter(
      (entry) => entry.description === title && entry.prompt !== undefined
    );
    if (matches.length !== 1) return undefined;
    const match = matches[0];
    // Two live children cannot share one dispatch's card, and a title two buffered children
    // share cannot identify which one this dispatch belongs to.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    for (const route of this.routes.values()) {
      if (route.ownerSessionId === frame.rootSessionId && route.toolCallId === match.toolCallId) {
        return undefined;
      }
    }
    for (const [otherChild, frames] of this.buffered) {
      if (otherChild === frame.childSessionId) continue;
      if (
        !this.routes.has(otherChild) &&
        frames.some(
          (earlier) => earlier.title === title && earlier.rootSessionId === frame.rootSessionId
        )
      ) {
        return undefined;
      }
    }
    if (this.routes.size >= OpencodeChildTaskRouter.MAX_ROUTED_CHILDREN) return undefined;
    const route: ChildRoute = {
      ownerSessionId: frame.rootSessionId,
      toolCallId: match.toolCallId,
      meta: {
        description: match.description,
        prompt: match.prompt,
        subagentType: match.subagentType,
      },
    };
    this.routes.set(frame.childSessionId, route);
    return route;
  }

  private deliver(route: ChildRoute, frame: OpencodeChildUpdateNotification): void {
    const child = frame.childSessionId;
    const owner = route.ownerSessionId;
    // A resumed run replaces its previous card: the settle rides the next delivered frame, in
    // order with the child's own stream, instead of flashing an early end. Only a newer call on
    // the route re-starts a card; further frames of the call that already owns it never do.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    const previous = this.cardCall.get(child);
    if (previous !== route.toolCallId) {
      if (previous !== undefined) this.settleCard(child, "stopped");
      this.cardCall.set(child, route.toolCallId);
      this.startedByChild.set(child, route.toolCallId);
      const description = frame.title?.trim() ? frame.title : (route.meta?.description ?? "");
      this.host.emit({
        sessionId: owner,
        update: {
          sessionUpdate: "task_started",
          toolCallId: route.toolCallId,
          taskId: child,
          kind: "subagent",
          description,
          ...(route.meta?.prompt ? { prompt: route.meta.prompt } : {}),
          ...(route.meta?.subagentType ? { subagentType: route.meta.subagentType } : {}),
        },
      });
      // The owning dispatch had already failed before this child first started: the card is a
      // visible record of the run, settled at start, because no future frame of a dead call
      // will ever end it.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (this.failedCalls.has(`${owner}|${route.toolCallId}`)) this.settleCard(child, "failed");
    }
    if (frame.type === "status") {
      const status = opencodeChildStatus(frame.status ?? "");
      const endStatus = status ? opencodeChildEndStatus(status) : null;
      // created/running keep the card live; only terminal statuses end it.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (endStatus) this.settleCard(child, endStatus);
      return;
    }
    const inner = frame.update;
    if (!inner) return;
    const update = acpUpdateToSessionUpdate(inner, this.host.compactionTriggerFor(owner));
    if (!update) return;
    this.host.emit(
      this.host.enrich({ sessionId: owner, update, taskToolCallId: route.toolCallId })
    );
  }

  private settleCard(child: string, status: "completed" | "failed" | "stopped"): void {
    // settleCard is the settle-once gate: startedByChild is present exactly while a card runs,
    // so a second settle of an ended card and any settle of a never-started child both stop here.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    if (!this.startedByChild.has(child)) return;
    this.startedByChild.delete(child);
    const owner = this.routes.get(child)?.ownerSessionId;
    if (owner === undefined) return;
    this.host.emit({
      sessionId: owner,
      update: { sessionUpdate: "task_ended", taskId: child, status },
    });
  }

  private bufferFrame(frame: OpencodeChildUpdateNotification): void {
    let queue = this.buffered.get(frame.childSessionId);
    if (!queue) {
      if (this.buffered.size >= OpencodeChildTaskRouter.MAX_BUFFERED_CHILDREN) {
        // One new child at a time: evict exactly the oldest buffered child.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const oldest: string | undefined = this.buffered.keys().next().value;
        if (oldest !== undefined) this.buffered.delete(oldest);
      }
      queue = [];
      this.buffered.set(frame.childSessionId, queue);
    }
    queue.push(frame);
    while (queue.length > OpencodeChildTaskRouter.MAX_BUFFERED_PER_CHILD) queue.shift();
  }

  private takeBuffered(child: string): OpencodeChildUpdateNotification[] {
    const queued = this.buffered.get(child);
    if (!queued) return [];
    this.buffered.delete(child);
    return queued;
  }

  private dispatchesFor(sessionId: SessionId): Map<string, ChildDispatch> {
    let dispatches = this.liveDispatches.get(sessionId);
    if (!dispatches) {
      dispatches = new Map();
      this.liveDispatches.set(sessionId, dispatches);
    }
    return dispatches;
  }
}

function dispatchMeta(
  rawInput:
    | { description?: unknown; prompt?: unknown; subagent_type?: unknown; agent?: unknown }
    | undefined
): ChildDispatchMeta {
  const text = (value: unknown): string | undefined =>
    typeof value === "string" && value.trim().length > 0 ? value : undefined;
  const meta: ChildDispatchMeta = {};
  const description = text(rawInput?.description);
  const prompt = text(rawInput?.prompt);
  const subagentType = text(rawInput?.subagent_type ?? rawInput?.agent);
  if (description) meta.description = description;
  if (prompt) meta.prompt = prompt;
  if (subagentType) meta.subagentType = subagentType;
  return meta;
}

function namedChild(update: SessionNotification["update"]): string | undefined {
  const rawOutput = (update as { rawOutput?: unknown }).rawOutput as
    | { metadata?: unknown }
    | undefined;
  const metadata = rawOutput?.metadata as { sessionID?: unknown } | undefined;
  return typeof metadata?.sessionID === "string" && metadata.sessionID.length > 0
    ? metadata.sessionID
    : undefined;
}

function isTerminalStatus(frame: OpencodeChildUpdateNotification): boolean {
  if (frame.type !== "status") return false;
  const status = opencodeChildStatus(frame.status ?? "");
  return status !== null && opencodeChildEndStatus(status) !== null;
}
