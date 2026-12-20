import { ModelAttributionLabel } from "@/agentMode/ui/ModelAttributionLabel";
import { render, screen } from "@testing-library/react";
import React from "react";

describe("ModelAttributionLabel", () => {
  it("shows the model's display name and effort", () => {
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

  it("shows only the model when its effort is unknown", () => {
    render(
      <ModelAttributionLabel
        attribution={{ baseModelId: "sonnet", displayName: "Sonnet 4.5", effort: null }}
      />
    );

    expect(screen.getByText("Sonnet 4.5")).toBeTruthy();
    expect(screen.getByTitle("Sonnet 4.5")).toBeTruthy();
  });

  it("renders nothing when no model is known", () => {
    const { container } = render(<ModelAttributionLabel attribution={null} />);

    expect(container.innerHTML).toBe("");
  });
});
