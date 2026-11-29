import type { LiveChatTab } from "@/agentMode/session/types";
import type { AgentSessionStatus } from "@copilot/protocol/session";
import { agentTabDot, type TabDot, type TabFace } from "@/agentMode/ui/tabFaces";
import { teammateTabDot, teammateTabFace } from "@/agents/agentMode/ui/teammateTabFace";
import { fakeAgentStore } from "@/agents/ui/testing/fakeAgentStore";
import { COCO, LEO } from "@/agents/ui/testing/rosterFixtures";
import { render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/948";

function tab(fields: Partial<LiveChatTab>): LiveChatTab {
  return {
    liveChatId: "chat",
    backendId: "claude",
    projectId: "__global__",
    status: "idle",
    label: null,
    needsAttention: false,
    agentSlug: null,
    askedAgentWaitsOn: null,
    ...fields,
  };
}

function Faces({ face, tabs }: { face: TabFace; tabs: LiveChatTab[] }) {
  const draw = face.useDrawFace();
  return (
    <>
      {tabs.map((t) => (
        <span key={t.liveChatId} data-testid={t.liveChatId}>
          {draw(t, { size: "xs", running: t.status === "running", className: "hover-hide" })}
        </span>
      ))}
    </>
  );
}

describe("teammateTabFace", () => {
  describe("teammateTabDot()", () => {
    it(`marks a chat that finished while the user was elsewhere green, including after relaying an asked agent's reply (${ISSUE})`, () => {
      expect(teammateTabDot(tab({ needsAttention: true }), false)).toBe("done");
    });

    it.each(["question", "permission"] as const)(
      `marks a chat whose asked agent waits on a %s orange (${ISSUE})`,
      (waitsOn) => {
        expect(
          teammateTabDot(tab({ needsAttention: true, askedAgentWaitsOn: waitsOn }), false)
        ).toBe("waiting");
      }
    );

    it(`marks a background chat orange while an agent it asked waits for the user's OK, though no turn ran in it, and not the chat on screen (${ISSUE})`, () => {
      const waiting = tab({ askedAgentWaitsOn: "permission" });

      expect(teammateTabDot(waiting, false)).toBe("waiting");
      expect(teammateTabDot(waiting, true)).toBeNull();
    });

    it(`marks a chat waiting on the user's permission orange (${ISSUE})`, () => {
      expect(
        teammateTabDot(tab({ status: "awaiting_permission", needsAttention: true }), false)
      ).toBe("waiting");
    });

    it(`dots every combination of status, attention, asked-teammate wait and being on screen by one rule: none while running; orange on a background chat whose asked teammate waits for an OK; otherwise none or red once seen, orange while the chat or an asked teammate waits on the user, else green; and the agent's own dot wherever no teammate waits (${ISSUE})`, () => {
      const statuses: readonly AgentSessionStatus[] = [
        "starting",
        "idle",
        "running",
        "awaiting_permission",
        "error",
        "closed",
      ];
      const rule = (
        { status, needsAttention, askedAgentWaitsOn }: LiveChatTab,
        active: boolean
      ): TabDot | null => {
        if (status === "running") return null;
        if (!active && askedAgentWaitsOn === "permission") return "waiting";
        if (!needsAttention) return status === "error" ? "error" : null;
        return status === "awaiting_permission" || askedAgentWaitsOn !== null ? "waiting" : "done";
      };
      let combinations = 0;
      for (const status of statuses) {
        for (const needsAttention of [false, true]) {
          for (const askedAgentWaitsOn of [null, "question", "permission"] as const) {
            for (const active of [false, true]) {
              const fields = tab({ status, needsAttention, askedAgentWaitsOn });
              const at = `${status}, attention ${needsAttention}, waits ${askedAgentWaitsOn}, active ${active}`;
              expect(`${at}: ${teammateTabDot(fields, active)}`).toBe(
                `${at}: ${rule(fields, active)}`
              );
              if (askedAgentWaitsOn === null) {
                expect(`${at}: ${agentTabDot(fields)}`).toBe(`${at}: ${rule(fields, active)}`);
              }
              combinations += 1;
            }
          }
        }
      }

      expect(combinations).toBe(72);
    });

    it(`shows no dot while the chat responds, or once the user has seen it, apart from an error (${ISSUE})`, () => {
      expect(
        teammateTabDot(tab({ status: "running", askedAgentWaitsOn: "permission" }), false)
      ).toBeNull();
      expect(teammateTabDot(tab({ askedAgentWaitsOn: "question" }), false)).toBeNull();
      expect(teammateTabDot(tab({ status: "error" }), false)).toBe("error");
    });
  });

  describe("teammateTabFace()", () => {
    it("draws the face of the teammate a tab's chat belongs to, ringed while it runs, and nothing for a chat with no teammate or one the roster lacks (https://github.com/Brevilabs/obsidian-copilot-private/issues/938)", () => {
      const { store } = fakeAgentStore([COCO, LEO]);

      render(
        <Faces
          face={teammateTabFace(store)}
          tabs={[
            tab({ liveChatId: "coco", agentSlug: "coco" }),
            tab({ liveChatId: "leo", agentSlug: "leo", status: "running" }),
            tab({ liveChatId: "copilot" }),
            tab({ liveChatId: "gone", agentSlug: "gone" }),
          ]}
        />
      );

      const coco = screen.getByTestId("coco").querySelector("img");
      expect(coco?.getAttribute("src")).toBe(COCO.faceSrc);
      expect(coco?.className).toContain("tw-size-4");
      expect(coco?.className).toContain("hover-hide");
      expect(
        screen.getByTestId("leo").querySelector('[data-agent-face-ring="running"]')
      ).not.toBeNull();
      expect(screen.getByTestId("copilot").childElementCount).toBe(0);
      expect(screen.getByTestId("gone").childElementCount).toBe(0);
    });

    it("follows the roster, so a teammate's new face shows on its tab", () => {
      const { store, publish } = fakeAgentStore([COCO]);
      render(
        <Faces face={teammateTabFace(store)} tabs={[tab({ liveChatId: "c", agentSlug: "coco" })]} />
      );

      publish([{ ...COCO, faceSrc: "face:new" }]);

      expect(screen.getByTestId("c").querySelector("img")?.getAttribute("src")).toBe("face:new");
    });

    it(`dots tabs by the teammate rule (${ISSUE})`, () => {
      expect(teammateTabFace(undefined).dot).toBe(teammateTabDot);
    });
  });
});
