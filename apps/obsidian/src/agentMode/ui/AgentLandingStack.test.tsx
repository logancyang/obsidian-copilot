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
        "",
      ]);
    });

    it("keeps the full gap above and under the hero by default so the picked face clears the chat tabs, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1107, and a small gap under the short-pane picker with room above it, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1078", () => {
      const { rerender } = render(
        <AgentLandingStack hero={<div>Hero</div>} composer={<div>Composer</div>} />
      );
      const fullHeroRegion = screen.getByText("Hero").parentElement;
      expect(fullHeroRegion?.classList.contains("tw-pb-7")).toBe(true);
      expect(fullHeroRegion?.classList.contains("tw-pt-6")).toBe(true);

      rerender(
        <AgentLandingStack hero={<div>Hero</div>} composer={<div>Composer</div>} compactHero />
      );

      const heroRegion = screen.getByText("Hero").parentElement;
      expect(heroRegion?.classList.contains("tw-pb-2")).toBe(true);
      expect(heroRegion?.classList.contains("tw-pt-5")).toBe(true);
      expect(heroRegion?.classList.contains("tw-pb-7")).toBe(false);
    });

    it("centers the picker, message box and shelf as one block, giving up the space around them before the shelf shrinks, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1078", () => {
      const { container } = render(
        <AgentLandingStack
          hero={<div>Hero</div>}
          composer={<div>Composer</div>}
          shelf={<div>Shelf</div>}
        />
      );

      const [above, heroRegion, composerRegion, shelfRegion, below] = Array.from(
        container.children
      );
      expect(above.classList.contains("tw-flex-1")).toBe(true);
      expect(below.classList.contains("tw-flex-1")).toBe(true);
      expect(heroRegion.classList.contains("tw-shrink-0")).toBe(true);
      expect(composerRegion.classList.contains("tw-shrink-0")).toBe(true);
      expect(shelfRegion.classList.contains("tw-shrink-0")).toBe(false);
      expect(shelfRegion.classList.contains("tw-min-h-0")).toBe(true);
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
