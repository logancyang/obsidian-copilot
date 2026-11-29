import type { AgentChatMessage } from "@/agentMode/session/types";
import { render, screen } from "@testing-library/react";
import React, { useContext } from "react";
import {
  claimMessageRows,
  defineMessageRowKind,
  MessageRowKindsContext,
  rowKindRequester,
  type MessageRowKind,
} from "./messageRowKinds";

function message(id: string, text: string): AgentChatMessage {
  return { id, sender: "user", message: text, timestamp: null, isVisible: true };
}

const TRANSCRIPT = [
  message("hello", "hello"),
  message("shout", "HEY"),
  message("both", "SHOUT and hello"),
];

function wordKind(name: string, word: RegExp): MessageRowKind<unknown> {
  return defineMessageRowKind({
    claim: (messages) =>
      new Map(messages.filter((m) => word.test(m.message)).map((m) => [m.id, m.message.length])),
    render: (_message, length) => ({ body: <span>{`${name} ${length}`}</span> }),
  });
}

const SHOUTS = wordKind("shouts", /[A-Z]{3}/);
const GREETINGS = wordKind("greetings", /hello/);

describe("messageRowKinds", () => {
  describe("claimMessageRows()", () => {
    it("maps each claimed message's id to the kind that claimed it and the data that kind read, leaving unclaimed messages out", () => {
      const claimed = claimMessageRows(TRANSCRIPT.slice(0, 2), [SHOUTS]);

      expect([...claimed.keys()]).toEqual(["shout"]);
      expect(claimed.get("shout")).toEqual({ kind: SHOUTS, data: 3 });
    });

    it("gives a message two kinds could claim to the first kind in the list, so the app's order decides which kind draws it (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", () => {
      expect(claimMessageRows(TRANSCRIPT, [SHOUTS, GREETINGS]).get("both")?.kind).toBe(SHOUTS);
      expect(claimMessageRows(TRANSCRIPT, [GREETINGS, SHOUTS]).get("both")?.kind).toBe(GREETINGS);
    });

    it("claims nothing with an empty kind list, so every message keeps core chat's row", () => {
      expect(claimMessageRows(TRANSCRIPT, []).size).toBe(0);
    });
  });

  describe("rowKindRequester()", () => {
    const TASKS = defineMessageRowKind({
      ...SHOUTS,
      requester: (requester) =>
        typeof requester === "object" && "taskId" in requester
          ? `task ${requester.taskId}`
          : undefined,
    });
    const EVERYONE = defineMessageRowKind({ ...GREETINGS, requester: () => "everyone" });

    it("draws a permission request's requester with the first kind that knows it", () => {
      expect(rowKindRequester([TASKS, EVERYONE], { taskId: "t-1" })).toBe("task t-1");
      expect(rowKindRequester([TASKS, EVERYONE], "main")).toBe("everyone");
    });

    it("draws no requester when no kind knows it", () => {
      expect(rowKindRequester([SHOUTS, TASKS], "main")).toBeUndefined();
      expect(rowKindRequester([], { taskId: "t-1" })).toBeUndefined();
    });
  });

  describe("defineMessageRowKind()", () => {
    it("returns the kind unchanged and frozen", () => {
      const kind = { claim: () => new Map(), render: () => ({}) };

      expect(defineMessageRowKind(kind)).toBe(kind);
      expect(Object.isFrozen(kind)).toBe(true);
    });
  });

  describe("MessageRowKindsContext", () => {
    function ClaimedRows() {
      const kinds = useContext(MessageRowKindsContext);
      const claimed = claimMessageRows(TRANSCRIPT, kinds);
      return (
        <>
          {TRANSCRIPT.map((m) => {
            const claim = claimed.get(m.id);
            return (
              <React.Fragment key={m.id}>
                {claim ? claim.kind.render(m, claim.data, {}).body : null}
              </React.Fragment>
            );
          })}
        </>
      );
    }

    it("hands a pane the kinds its provider lists", () => {
      render(
        <MessageRowKindsContext.Provider value={[GREETINGS]}>
          <ClaimedRows />
        </MessageRowKindsContext.Provider>
      );

      expect(screen.getByText("greetings 5")).toBeTruthy();
      expect(screen.getByText("greetings 15")).toBeTruthy();
    });

    it("throws when a pane claims rows with no provider, since a pane without the app's kinds would draw every claimed message as its plain text (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", () => {
      jest.spyOn(console, "error").mockImplementation(() => {});

      expect(() => render(<ClaimedRows />)).toThrow(/MessageRowKindsContext\.Provider/);
    });
  });
});
