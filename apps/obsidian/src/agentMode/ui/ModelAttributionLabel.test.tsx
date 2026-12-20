import { ModelAttributionLabel } from "@/agentMode/ui/ModelAttributionLabel";
import { render, screen } from "@testing-library/react";
import React from "react";

describe("ModelAttributionLabel", () => {
  it("https://github.com/logancyang/obsidian-copilot/issues/5049 shows the model's display name and effort", () => {
    render(
      <ModelAttributionLabel
        attribution={{
          baseModelId: "sonnet",
          displayName: "Sonnet 4.5",
          effort: "high",
        }}
      />
    );

    expect(screen.getByText("Sonnet 4.5 · high")).toBeTruthy();
    expect(screen.getByTitle("Sonnet 4.5 · high")).toBeTruthy();
  });

  it("https://github.com/logancyang/obsidian-copilot/issues/5049 shows only the model when its effort is unknown", () => {
    render(
      <ModelAttributionLabel
        attribution={{ baseModelId: "sonnet", displayName: "Sonnet 4.5", effort: null }}
      />
    );

    expect(screen.getByText("Sonnet 4.5")).toBeTruthy();
    expect(screen.getByTitle("Sonnet 4.5")).toBeTruthy();
  });

  it("https://github.com/logancyang/obsidian-copilot/issues/5049 renders nothing when no model is known", () => {
    const { container } = render(<ModelAttributionLabel attribution={null} />);

    expect(container.innerHTML).toBe("");
  });
});
