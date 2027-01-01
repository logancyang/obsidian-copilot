import { render, screen } from "@testing-library/react";
import React from "react";
import { LicenseCardSurface } from "./LicenseCardSurface";

describe("LicenseCardSurface", () => {
  describe("LicenseCardSurface()", () => {
    it("puts its content over a decorative Copilot logo that screen readers skip", () => {
      const { container } = render(<LicenseCardSurface>Copilot license</LicenseCardSurface>);

      expect(screen.getByText("Copilot license")).toBeTruthy();
      expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    });
  });
});
