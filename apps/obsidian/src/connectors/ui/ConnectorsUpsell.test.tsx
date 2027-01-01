import { CONNECTOR_CATALOG } from "@/connectors/catalog";
import { ConnectorsUpsell } from "@/connectors/ui/ConnectorsUpsell";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { labelledName } from "@/connectors/ui/testing/labelledName";

function renderUpsell() {
  const onEnterLicenseKey = jest.fn();
  const onSeePlans = jest.fn();
  render(<ConnectorsUpsell onEnterLicenseKey={onEnterLicenseKey} onSeePlans={onSeePlans} />);
  return { onEnterLicenseKey, onSeePlans };
}

function serviceNames(): string[] {
  return screen.getAllByRole("listitem", { name: /./ }).map(labelledName);
}

describe("ConnectorsUpsell", () => {
  describe("ConnectorsUpsell()", () => {
    it("explains that connectors are only available for Plus users and what they give every agent", () => {
      renderUpsell();

      expect(
        screen.getByRole("heading", { name: "Connectors is only available for Plus users" })
      ).toBeTruthy();
      expect(screen.getByText("Works with Claude, Codex and OpenCode.")).toBeTruthy();
      expect(
        screen.getByRole("heading", { name: `${CONNECTOR_CATALOG.length} connectors available` })
      ).toBeTruthy();
    });

    it("starts with the Connectors page heading (https://github.com/Brevilabs/obsidian-copilot-private/issues/1200)", () => {
      renderUpsell();

      expect(screen.getByRole("heading", { level: 2, name: "Connectors" })).toBeTruthy();
    });

    it("sends the user to the license key or the plans", () => {
      const { onEnterLicenseKey, onSeePlans } = renderUpsell();

      fireEvent.click(
        screen.getByRole("button", { name: "Already have Plus? Enter your license key" })
      );
      fireEvent.click(screen.getByRole("button", { name: "See plans" }));

      expect(onEnterLicenseKey).toHaveBeenCalledTimes(1);
      expect(onSeePlans).toHaveBeenCalledTimes(1);
    });

    it("previews a few well-known services, then lists the whole catalog on request", () => {
      renderUpsell();

      expect(serviceNames()).toEqual([
        "Notion",
        "Linear",
        "Atlassian",
        "Todoist",
        "Granola",
        "Readwise",
      ]);

      fireEvent.click(
        screen.getByRole("button", { name: `See all ${CONNECTOR_CATALOG.length} connectors` })
      );

      expect(serviceNames()).toHaveLength(CONNECTOR_CATALOG.length);
      expect(screen.queryByRole("button", { name: /See all/ })).toBeNull();
    });
  });
});
