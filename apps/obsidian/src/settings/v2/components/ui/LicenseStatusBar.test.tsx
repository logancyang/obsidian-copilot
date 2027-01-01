import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { LicenseStatusBar } from "./LicenseStatusBar";

const ISSUE_1200 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1200";

describe("LicenseStatusBar", () => {
  describe("LicenseStatusBar()", () => {
    it(`shows the plan and its usage, with Manage plan and Remove as the only actions (${ISSUE_1200})`, () => {
      const onRemove = jest.fn();
      const { container } = render(
        <LicenseStatusBar
          planLabel="plus"
          usage={[
            { id: "five_hour", label: "5h", percent: 12 },
            { id: "weekly", label: "Weekly", percent: 34 },
          ]}
          onRemove={onRemove}
        />
      );

      expect(screen.getByText("plus")).toBeTruthy();
      expect(container.textContent).toContain("5h 12% · Weekly 34% used");
      expect(screen.getByRole("link", { name: "Manage plan" }).getAttribute("href")).toBe(
        "https://www.obsidiancopilot.com/dashboard?utm_source=obsidian_copilot&utm_medium=license_settings"
      );
      expect(screen.getAllByRole("button")).toHaveLength(1);
      fireEvent.click(screen.getByRole("button", { name: "Remove" }));
      expect(onRemove).toHaveBeenCalledTimes(1);
      expect(screen.queryByLabelText("License key")).toBeNull();
    });

    it("turns a used-up limit red", () => {
      render(
        <LicenseStatusBar
          planLabel="plus"
          usage={[
            { id: "five_hour", label: "5h", percent: 100 },
            { id: "weekly", label: "Weekly", percent: 99 },
          ]}
          onRemove={jest.fn()}
        />
      );

      expect(screen.getByText("100%").className).toContain("tw-text-error");
      expect(screen.getByText("99%").className).not.toContain("tw-text-error");
    });

    it(`leaves usage out when it couldn't be read (${ISSUE_1200})`, () => {
      const { container } = render(
        <LicenseStatusBar planLabel="Lifetime" usage={[]} onRemove={jest.fn()} />
      );

      expect(container.textContent).not.toContain("used");
    });
  });
});
