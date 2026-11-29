import type { AgentChatMessage } from "@/agentMode/session/types";
import type { AgentMention } from "@/agents/agentMentions";
import {
  AgentReplyMessage,
  askedTeammateRowKind,
  relayRuns,
} from "@/agents/agentMode/ui/AgentReplyMessage";
import { formatAgentReply } from "@/agents/agentReply";
import { ChatAgentsContext, ChatRunsContext } from "@/agents/ui/chatAgents";
import { LEO, MAYA, THREE_AGENTS } from "@/agents/ui/testing/rosterFixtures";
import { AI_SENDER, USER_SENDER } from "@/constants";
import { AppContext } from "@/context";
import { fireEvent, render, screen } from "@testing-library/react";
import type { App } from "obsidian";
import React from "react";

const CARDS = "https://github.com/Brevilabs/obsidian-copilot-private/issues/967";
const RELAYS = "https://github.com/Brevilabs/obsidian-copilot-private/issues/947";
const SEVERAL = "https://github.com/Brevilabs/obsidian-copilot-private/issues/949";
const MAYA_MARKER = { agent: "maya", name: "Maya", mention: "m1" };
const LEO_MARKER = { agent: "leo", name: "Leo", mention: "m2" };
const REPLY = "**Six features** in 90 seconds is too many.";

const CHANGE = {
  path: "Plans/Launch plan.md",
  status: "modified" as const,
  before: "a\n",
  after: "a\nb\n",
  additions: 1,
  deletions: 0,
};

function leoRun(change: Partial<AgentMention>): AgentMention {
  return { id: "m2", agent: "leo", name: "Leo", status: "working", startedAt: 0, ...change };
}

const RUN_1: AgentMention = {
  id: "run-1",
  agent: "leo",
  name: "Leo",
  status: "finished",
  startedAt: 1,
};
const RUN_1_MARKER = { agent: "leo", name: "Leo", mention: "run-1" };

function message(
  id: string,
  text: string,
  change: Partial<AgentChatMessage> = {}
): AgentChatMessage {
  return { id, sender: USER_SENDER, message: text, timestamp: null, isVisible: true, ...change };
}

function relay(
  id: string,
  reply: string,
  change: Partial<AgentChatMessage> = {}
): AgentChatMessage {
  return message(id, formatAgentReply({ ...RUN_1_MARKER, reply, changed: [] }), change);
}

const CHAT = [
  message("ask", "@Leo reconcile October", { agentMentions: [RUN_1] }),
  message("answer", "Leo has it.", { sender: AI_SENDER }),
  relay("question", "October or November?"),
  message("reply-1", "Leo needs one call from you.", { sender: AI_SENDER }),
  relay("report", "October reconciles."),
];

function renderInChat(element: React.ReactElement, openRun = jest.fn()) {
  return render(
    <AppContext.Provider value={{} as App}>
      <ChatAgentsContext.Provider value={{ agents: THREE_AGENTS, self: "coco", openRun }}>
        <ChatRunsContext.Provider value={() => true}>{element}</ChatRunsContext.Provider>
      </ChatAgentsContext.Provider>
    </AppContext.Provider>
  );
}

describe("AgentReplyMessage", () => {
  describe("AgentReplyMessage()", () => {
    it(`reads "Message from (face) Maya" with none of her words in the chat (${CARDS})`, () => {
      const { container } = renderInChat(
        <AgentReplyMessage marker={MAYA_MARKER} reply={REPLY} onOpenFileChange={jest.fn()} />
      );

      expect(screen.getByRole("button").textContent).toBe("Message fromMaya");
      expect(screen.getByRole("button").getAttribute("aria-expanded")).toBeNull();
      expect(container.querySelector("img")?.getAttribute("src")).toBe(MAYA.faceSrc);
      expect(container.textContent).not.toContain("Six features");
    });

    it(`opens the conversation of the run the reply came from (${CARDS})`, () => {
      const openRun = jest.fn();
      renderInChat(
        <AgentReplyMessage marker={LEO_MARKER} reply={REPLY} onOpenFileChange={jest.fn()} />,
        openRun
      );

      fireEvent.click(screen.getByRole("button", { name: "Open Coco's conversation with Leo" }));

      expect(openRun).toHaveBeenCalledWith({ runId: "m2" });
    });

    it(`reads the agent's question as a message from it too (${CARDS})`, () => {
      const { container } = renderInChat(
        <AgentReplyMessage
          marker={LEO_MARKER}
          reply="Should the three Stripe payouts count in October or November?"
          run={leoRun({ status: "question" })}
          onOpenFileChange={jest.fn()}
        />
      );

      expect(screen.getByRole("button").textContent).toBe("Message fromLeo");
      expect(container.querySelector("img")?.getAttribute("src")).toBe(LEO.faceSrc);
    });

    it.each([
      [{ status: "stopped" }, "Leostopped"],
      [{ status: "didnt_finish" }, "Leodidn't finish"],
    ] as const)(
      `says how a run that relayed no words ended, on the same card (${CARDS})`,
      (change, label) => {
        renderInChat(
          <AgentReplyMessage
            marker={LEO_MARKER}
            reply=""
            run={leoRun(change)}
            onOpenFileChange={jest.fn()}
          />
        );

        expect(screen.getByRole("button").textContent).toBe(label);
      }
    );

    it(`reads a stopped run's last words as a message from it (${CARDS})`, () => {
      renderInChat(
        <AgentReplyMessage
          marker={LEO_MARKER}
          reply="Matched 182 of 214 before you stopped me."
          run={leoRun({ status: "stopped" })}
          onOpenFileChange={jest.fn()}
        />
      );

      expect(screen.getByRole("button").textContent).toBe("Message fromLeo");
    });

    it(`shows the files the agent changed under the card, each opening its diff (${CARDS})`, () => {
      const onOpenFileChange = jest.fn();
      renderInChat(
        <AgentReplyMessage
          marker={MAYA_MARKER}
          reply="Added the line."
          fileChanges={[CHANGE]}
          onOpenFileChange={onOpenFileChange}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: "Plans/Launch plan.md" }));

      expect(onOpenFileChange).toHaveBeenCalledWith(CHANGE);
    });

    it("names an agent the chat no longer lists from the reply itself", () => {
      const { container } = render(
        <AgentReplyMessage marker={MAYA_MARKER} reply={REPLY} onOpenFileChange={jest.fn()} />
      );

      expect(container.textContent).toBe("Message fromMaya");
      expect(container.querySelector("img")).toBeNull();
    });
  });

  describe("relayRuns()", () => {
    it(`reads each relay's words and finds its run on the message that asked (${RELAYS})`, () => {
      expect(relayRuns(CHAT).get("report")).toEqual({
        relay: { marker: RUN_1_MARKER, reply: "October reconciles." },
        run: RUN_1,
      });
      expect(relayRuns(CHAT).get("question")).toEqual({
        relay: { marker: RUN_1_MARKER, reply: "October or November?" },
        run: RUN_1,
      });
    });

    it(`finds each agent's run when two agents asked in one message relay in turn (${SEVERAL})`, () => {
      const mayaRun: AgentMention = { ...RUN_1, id: "run-2", agent: "maya", name: "Maya" };
      const maya = (id: string, reply: string) =>
        message(
          id,
          formatAgentReply({
            agent: "maya",
            name: "Maya",
            mention: "run-2",
            reply,
            changed: [],
          })
        );
      const runs = relayRuns([
        message("ask", "@Leo @Maya does the budget hold?", { agentMentions: [RUN_1, mayaRun] }),
        maya("maya-question", "Count the shoot?"),
        relay("leo-report", "The line has $6,200 left."),
        maya("maya-report", "Drop the paid ads."),
      ]);

      expect([...runs].map(([id, { run }]) => [id, run?.agent])).toEqual([
        ["maya-question", "maya"],
        ["leo-report", "leo"],
        ["maya-report", "maya"],
      ]);
    });

    it("reads nothing from an agent's own reply that quotes the marker", () => {
      const quoted = { ...relay("quoted", "October reconciles."), sender: AI_SENDER };

      expect(relayRuns([quoted]).size).toBe(0);
    });

    it("lists only relays, and a relay whose asking message is gone without a run", () => {
      const runs = relayRuns(CHAT.slice(2));

      expect([...runs.keys()]).toEqual(["question", "report"]);
      expect(runs.get("report")?.run).toBeUndefined();
    });

    it("returns the same entry for a relay while its run is unchanged, and a new one once its run changes, so the pane's row for it renders only when it changed (https://github.com/logancyang/obsidian-copilot/issues/3343)", () => {
      const first = relayRuns(CHAT).get("report");
      const live = message("live", "Streaming…", { sender: AI_SENDER });

      expect(relayRuns([...CHAT, live]).get("report")).toBe(first);
      const rerun = { ...RUN_1, status: "stopped" as const };
      const changed = relayRuns([{ ...CHAT[0], agentMentions: [rerun] }, ...CHAT.slice(1)]);
      expect(changed.get("report")).not.toBe(first);
      expect(changed.get("report")?.run).toBe(rerun);
    });
  });

  describe("askedTeammateRowKind()", () => {
    const savedRules = (m: AgentChatMessage) =>
      m.memorySaves?.length ? <span>rules of {m.id}</span> : null;
    const kind = askedTeammateRowKind(savedRules);

    it(`claims each relayed reply with its run and leaves the messages around it to core chat (${RELAYS})`, () => {
      const claimed = kind.claim(CHAT);

      expect([...claimed.keys()]).toEqual(["question", "report"]);
      expect(claimed.get("report")).toEqual({
        relay: { marker: RUN_1_MARKER, reply: "October reconciles." },
        run: RUN_1,
      });
    });

    it(`draws a relay as the asked agent's card with the rules it saved and the files it changed, each opening through the row (${CARDS})`, () => {
      const saved = relay("report", "October reconciles.", {
        fileChanges: [CHANGE],
        memorySaves: [{ agentName: "Leo", memoryPath: "m.md", rule: "Round to cents." }],
      });
      const onOpen = jest.fn();
      const draw = kind.render(saved, kind.claim([saved]).get("report"), {
        openFileChange: onOpen,
      });

      const { container } = renderInChat(<>{draw.body}</>);

      expect(draw.above).toBeUndefined();
      expect(container.textContent).toContain("Message fromLeo");
      expect(container.textContent).toContain("rules of report");
      expect(container.textContent).not.toContain("October reconciles.");
      fireEvent.click(screen.getByRole("button", { name: CHANGE.path }));
      expect(onOpen).toHaveBeenCalledWith(CHANGE);
    });

    it("says a relay was not typed by the user, so it joins the response the asking reply started (https://github.com/Brevilabs/obsidian-copilot-private/issues/971)", () => {
      expect(kind.typedByUser).toBe(false);
    });

    it("draws an @-mentioned agent's face and name as the requester of its permission request, and leaves a subagent's or the chat's own request to core chat (https://github.com/Brevilabs/obsidian-copilot-private/issues/946)", () => {
      const { container } = render(
        <>{kind.requester?.({ agent: { slug: "leo", name: "Leo", faceSrc: "face:leo" } })}</>
      );

      expect(container.textContent).toBe("Leo");
      expect(container.querySelector("img")?.getAttribute("src")).toBe("face:leo");
      expect(kind.requester?.({ taskId: "task-1" })).toBeUndefined();
      expect(kind.requester?.("main")).toBeUndefined();
    });
  });
});
