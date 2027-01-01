import { render, screen } from "@testing-library/react";
import React from "react";
import { SettingPageHeading, SettingSection, SettingSectionHeading } from "./setting-section";

const ISSUE_1200 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1200";

describe("setting-section", () => {
  describe("SettingSectionHeading()", () => {
    it(`is larger than the row titles under it and in the main text color (${ISSUE_1200})`, () => {
      render(<SettingSectionHeading>Agents</SettingSectionHeading>);

      const heading = screen.getByText("Agents");
      expect(heading.className).toContain("tw-text-base");
      expect(heading.className).toContain("tw-text-normal");
    });

    it("carries the heading role a caller gives it", () => {
      render(
        <SettingSectionHeading role="heading" aria-level={3}>
          Connectors
        </SettingSectionHeading>
      );

      expect(screen.getByRole("heading", { level: 3, name: "Connectors" })).toBeTruthy();
    });
  });

  describe("SettingPageHeading()", () => {
    it(`names the tab, says what it is for and offers its main action (${ISSUE_1200})`, () => {
      render(
        <SettingPageHeading
          title="Connectors"
          description="Connect your agents to other apps."
          action={<button type="button">Browse connectors</button>}
        />
      );

      expect(screen.getByRole("heading", { level: 2, name: "Connectors" })).toBeTruthy();
      expect(screen.getByText("Connect your agents to other apps.")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Browse connectors" })).toBeTruthy();
    });
  });

  describe("SettingSection()", () => {
    it("puts its label above its rows", () => {
      const { container } = render(
        <SettingSection label="General">
          <div>Send shortcut</div>
        </SettingSection>
      );

      expect(container.textContent).toBe("GeneralSend shortcut");
    });

    it("shows only its rows when it has no label", () => {
      const { container } = render(
        <SettingSection>
          <div>Send shortcut</div>
        </SettingSection>
      );

      expect(container.textContent).toBe("Send shortcut");
    });
  });
});
