import { render, screen } from "@testing-library/react";
import React from "react";
import { PlusLicenseCard } from "./PlusLicenseCard";

describe("PlusLicenseCard", () => {
  describe("PlusLicenseCard()", () => {
    it("names the plan, links the paid plans and Miyo, and shows the key field", () => {
      render(<PlusLicenseCard planLabel="plus" keyField="key field" />);

      expect(screen.getByText("Copilot license")).toBeTruthy();
      expect(screen.getByText("plus")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Copilot paid plans" }).getAttribute("href")).toBe(
        "https://www.obsidiancopilot.com/pricing?utm_source=obsidian_copilot&utm_medium=settings"
      );
      expect(screen.getByRole("link", { name: "Miyo" }).getAttribute("href")).toBe(
        "https://www.miyo.md/?utm_source=obsidian_copilot&utm_medium=license_settings"
      );
      expect(screen.getByText("key field")).toBeTruthy();
    });

    it("shows no plan while the key is being checked", () => {
      render(<PlusLicenseCard keyField="key field" />);

      expect(screen.queryByText("plus")).toBeNull();
      expect(screen.getByText("Copilot license")).toBeTruthy();
    });
  });
});
