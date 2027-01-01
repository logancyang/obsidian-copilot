import { render, screen } from "@testing-library/react";
import React from "react";
import { StatusPill } from "./status-pill";

describe("status-pill", () => {
  describe("StatusPill()", () => {
    it.each([
      ["success", "tw-text-success"],
      ["error", "tw-text-error"],
      ["neutral", "tw-text-muted"],
    ] as const)("colors its text for a %s status", (tone, color) => {
      render(<StatusPill tone={tone}>Ready</StatusPill>);

      expect(screen.getByText("Ready").className).toContain(color);
    });
  });
});
