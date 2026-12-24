import type { AnyMessage, SessionNotification, Stream } from "@agentclientprotocol/sdk";
import { logWarn } from "@/logger";
import {
  isOpencodeChildUpdateNotification,
  OPENCODE_CHILD_UPDATE_METHOD,
  type OpencodeChildUpdateNotification,
} from "./wireTranslate";

const SESSION_UPDATE_METHOD = "session/update";

// opencode delivers a child session's events on this extension notification when the client
// declares the opencode/child-session-updates capability at initialize. The opencode/ prefix keeps
// other backends byte-identical: the method can only arrive on an opencode stream, and a frame
// without the child-session shape is dropped, never passed to the SDK.
// https://github.com/logancyang/obsidian-copilot/issues/5035
export type ChildUpdateDeliver = (params: OpencodeChildUpdateNotification) => void;

export function deliverSessionUpdatesInWireOrder(
  stream: Stream,
  deliver: (notification: SessionNotification) => void,
  deliverChild?: ChildUpdateDeliver
): Stream {
  // The SDK settles a response before dispatching notifications read ahead of it, so session/load
  // resolved before its replay landed; route updates here, where wire order still holds.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/602
  const readable = stream.readable.pipeThrough(
    new TransformStream<AnyMessage, AnyMessage>({
      transform(message, controller) {
        if (!("method" in message) || message.method !== SESSION_UPDATE_METHOD) {
          if (
            deliverChild &&
            "method" in message &&
            message.method === OPENCODE_CHILD_UPDATE_METHOD
          ) {
            // Child-session frames are consumed here and delivered synchronously, in the same wire
            // order as the parent's own session/updates, so a child's activity never jumps ahead of
            // a frame that preceded it on the wire. https://github.com/logancyang/obsidian-copilot/issues/5035
            if (isOpencodeChildUpdateNotification(message.params)) {
              try {
                deliverChild(message.params);
              } catch (e) {
                logWarn(
                  `[AgentMode] child session update handler threw for ${message.params.childSessionId}`,
                  e
                );
              }
            } else {
              logWarn(
                `[AgentMode] dropping malformed ${OPENCODE_CHILD_UPDATE_METHOD}`,
                message.params
              );
            }
            return;
          }
          controller.enqueue(message);
        } else if (isRoutableSessionUpdate(message.params)) {
          deliver(message.params);
        } else {
          logWarn(`[AgentMode] dropping malformed ${SESSION_UPDATE_METHOD}`, message.params);
        }
      },
    })
  );
  return { readable, writable: stream.writable };
}

// These updates bypass the SDK's schema parse; routing reads only these fields, and the translator tolerates the rest.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/602
function isRoutableSessionUpdate(params: unknown): params is SessionNotification {
  if (!isObject(params) || typeof params.sessionId !== "string") return false;
  return isObject(params.update) && typeof params.update.sessionUpdate === "string";
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
