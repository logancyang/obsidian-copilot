import { AgentHomeHeading } from "@/agentMode/ui/AgentHomeHeading";
import { render, screen } from "@testing-library/react";
import React from "react";

describe("AgentHomeHeading", () => {
  describe("AgentHomeHeading()", () => {
    it("greets with one fixed line outside a project", () => {
      render(<AgentHomeHeading projectName={null} shortPane={false} showBrandIcon={false} />);

      expect(screen.getByText("What can I do for you?")).toBeTruthy();
    });

    it("names the project inside a project", () => {
      render(<AgentHomeHeading projectName="Research" shortPane={false} showBrandIcon={false} />);

      expect(screen.getByText("Chat in Research")).toBeTruthy();
      expect(screen.queryByText("What can I do for you?")).toBeNull();
    });

    it("shows the Copilot icon beside the line only when asked", () => {
      const { container, rerender } = render(
        <AgentHomeHeading projectName={null} shortPane={false} showBrandIcon={false} />
      );
      expect(container.querySelector("svg")).toBeNull();

      rerender(<AgentHomeHeading projectName={null} shortPane={false} showBrandIcon />);

      expect(container.querySelector("svg")).not.toBeNull();
    });

    it("leaves the greeting out of a short pane so the chat input keeps its room for https://github.com/Brevilabs/obsidian-copilot-private/issues/1078", () => {
      const { container } = render(
        <AgentHomeHeading projectName={null} shortPane showBrandIcon={false} />
      );

      expect(container.textContent).toBe("");
    });

    it("keeps the project name in a short pane", () => {
      render(<AgentHomeHeading projectName="Research" shortPane showBrandIcon={false} />);

      expect(screen.getByText("Chat in Research")).toBeTruthy();
    });
  });
});
