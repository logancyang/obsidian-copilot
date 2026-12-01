import { AgentLandingStack } from "@/agentMode/ui/AgentLandingStack";
import { render, screen } from "@testing-library/react";
import React from "react";

describe("AgentLandingStack", () => {
  describe("AgentLandingStack()", () => {
    it("renders supplied regions in reading order without reserving space for absent regions", () => {
      const { container } = render(
        <AgentLandingStack
          hero={<div>Hero</div>}
          composer={<div>Composer</div>}
          shelf={<div>Shelf</div>}
        />
      );

      expect(screen.getAllByText(/Hero|Composer|Shelf/).map((node) => node.textContent)).toEqual([
        "Hero",
        "Composer",
        "Shelf",
      ]);
      expect(Array.from(container.children).map((node) => node.textContent)).toEqual([
        "",
        "Hero",
        "Composer",
        "Shelf",
      ]);
    });

    it("keeps the full gap under the hero by default and a small one under the short-pane picker for https://github.com/Brevilabs/obsidian-copilot-private/issues/1078", () => {
      const { rerender } = render(
        <AgentLandingStack hero={<div>Hero</div>} composer={<div>Composer</div>} />
      );
      expect(screen.getByText("Hero").parentElement?.classList.contains("tw-pb-7")).toBe(true);

      rerender(
        <AgentLandingStack hero={<div>Hero</div>} composer={<div>Composer</div>} compactHero />
      );

      const heroRegion = screen.getByText("Hero").parentElement;
      expect(heroRegion?.classList.contains("tw-pb-2")).toBe(true);
      expect(heroRegion?.classList.contains("tw-pb-7")).toBe(false);
    });

    it("centers the greeting and message box vertically when there is no shelf below them for https://github.com/Brevilabs/obsidian-copilot-private/issues/804", () => {
      const { container } = render(
        <AgentLandingStack hero={<div>Hero</div>} composer={<div>Composer</div>} />
      );

      const children = Array.from(container.children);
      expect(children.map((node) => node.textContent)).toEqual(["", "Hero", "Composer", ""]);
      expect(children[0].classList.contains("tw-flex-1")).toBe(true);
      expect(children[children.length - 1].classList.contains("tw-flex-1")).toBe(true);
    });
  });
});
