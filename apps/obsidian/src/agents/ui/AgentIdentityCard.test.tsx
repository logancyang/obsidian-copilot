import type { CustomAgent } from "@/agents/CustomAgentStore";
import { AgentIdentityCard } from "@/agents/ui/AgentIdentityCard";
import { render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/938";

function agent(overrides: Partial<CustomAgent> = {}): CustomAgent {
  return {
    slug: "coco",
    name: "Coco",
    title: "Keeps the whole vault in view",
    instruction: "You keep the whole vault in view. Answer briefly.",
    faceSrc: "face:coco",
    ...overrides,
  } as CustomAgent;
}

describe("AgentIdentityCard", () => {
  describe("AgentIdentityCard()", () => {
    it("shows the agent's face, its name, its title and the chat it works in, with no model", () => {
      const { container } = render(<AgentIdentityCard agent={agent()} chatLabel="Launch post" />);

      expect(container.querySelector("img")?.getAttribute("src")).toBe("face:coco");
      expect(container.textContent).toBe(
        "CocoKeeps the whole vault in viewWorking with you in Launch post"
      );
    });

    it(`cuts a long name and a long title to one line each (${ISSUE})`, () => {
      render(
        <AgentIdentityCard
          agent={agent({
            name: "Nora · Family & School Logistics Coordinator",
            title: "Family calendar and school logistics, from pickups to permission slips",
          })}
          chatLabel="Pickups"
        />
      );

      expect(screen.getByText("Nora · Family & School Logistics Coordinator").className).toContain(
        "tw-truncate"
      );
      expect(
        screen.getByText("Family calendar and school logistics, from pickups to permission slips")
          .className
      ).toContain("tw-truncate");
    });

    it(`shows the instruction's first sentence when the agent has no title (${ISSUE})`, () => {
      render(<AgentIdentityCard agent={agent({ title: "" })} chatLabel="Launch post" />);

      expect(screen.getByText("You keep the whole vault in view.")).not.toBeNull();
    });

    it("offers no button, since the card only says who is working with you — https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      render(<AgentIdentityCard agent={agent()} chatLabel="Launch post" />);

      expect(screen.queryByRole("button")).toBeNull();
    });
  });
});
