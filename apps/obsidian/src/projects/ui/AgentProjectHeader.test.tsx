import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AgentProjectHeader } from "@/projects/ui/AgentProjectHeader";
import type { ProjectInfoPopoverProps } from "@/projects/ui/ProjectInfoPopover";
import type { App } from "obsidian";

function projectMenu(name: string): ProjectInfoPopoverProps {
  return {
    app: {} as App,
    project: {
      id: "demo",
      name,
      systemPrompt: "",
      contextSource: {},
      created: 0,
      UsageTimestamps: 0,
    },
    messages: [],
    showInfo: true,
  };
}

beforeAll(() => {
  (window as unknown as { activeDocument: Document }).activeDocument = window.document;
});

function renderHeader(props: Partial<React.ComponentProps<typeof AgentProjectHeader>> = {}) {
  const onOpenHome = jest.fn();
  render(
    <TooltipProvider>
      <AgentProjectHeader
        projectName={props.projectName ?? "Demo"}
        onOpenHome={onOpenHome}
        menu={props.menu}
        isProjectHome={props.isProjectHome}
        orphaned={props.orphaned}
      />
    </TooltipProvider>
  );
  return { onOpenHome };
}

describe("AgentProjectHeader", () => {
  describe("AgentProjectHeader()", () => {
    it("shows the live project name", () => {
      renderHeader({ projectName: "My Research" });
      expect(screen.getByText("My Research")).toBeTruthy();
    });

    it("goes to the project home when the project name is clicked in a project chat — https://github.com/Brevilabs/obsidian-copilot-private/issues/1087 — and names it by its text with no hover tooltip — https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const { onOpenHome } = renderHeader({ projectName: "My Research" });
      const name = screen.getByRole("button", { name: "My Research" });

      expect(name.hasAttribute("aria-label") || name.hasAttribute("title")).toBe(false);
      fireEvent.click(name);

      expect(onOpenHome).toHaveBeenCalledTimes(1);
    });

    it("shows the project name as the current page, not a button, on the project home — https://github.com/Brevilabs/obsidian-copilot-private/issues/1087", () => {
      const { onOpenHome } = renderHeader({ projectName: "My Research", isProjectHome: true });

      fireEvent.click(screen.getByText("My Research"));

      expect(screen.queryByRole("button", { name: "My Research" })).toBeNull();
      expect(screen.getByText("My Research").closest("[aria-current='page']")).toBeTruthy();
      expect(onOpenHome).not.toHaveBeenCalled();
    });

    it("puts the given project menu right after the project name — https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      renderHeader({ menu: projectMenu("Demo") });

      expect(
        screen.getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent)
      ).toEqual(["Demo", "Demo options"]);
    });

    it("says the project no longer exists, with no name or menu, when the project is orphaned", () => {
      renderHeader({
        projectName: "Gone",
        orphaned: true,
        menu: projectMenu("Gone"),
      });

      expect(screen.getByText("This project no longer exists")).toBeTruthy();
      expect(screen.queryByText("Gone")).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
    });
  });
});
