import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { PlusUpsell, type PlusUpsellProps } from "./PlusUpsell";

const ISSUE_1200 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1200";

const renderUpsell = (props: Partial<PlusUpsellProps> = {}) =>
  render(<PlusUpsell onSeePlans={jest.fn()} onEnterKey={jest.fn()} {...props} />);

describe("PlusUpsell", () => {
  describe("PlusUpsell()", () => {
    it("pitches Plus and opens the plans from its button", () => {
      const onSeePlans = jest.fn();
      renderUpsell({ onSeePlans });

      expect(screen.getByText("Current plan: Free")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Upgrade to Plus" }));
      expect(onSeePlans).toHaveBeenCalledTimes(1);
    });

    it("links OpenArtifacts and Miyo to their sites", () => {
      renderUpsell();

      expect(screen.getByRole("link", { name: "OpenArtifacts" }).getAttribute("href")).toBe(
        "https://openartifacts.ai/?utm_source=obsidian_copilot&utm_medium=license_settings"
      );
      expect(screen.getByRole("link", { name: "Miyo" }).getAttribute("href")).toBe(
        "https://www.miyo.md/?utm_source=obsidian_copilot&utm_medium=license_settings"
      );
    });

    it(`asks for the key field from Enter license key, and shows it in place of the other actions (${ISSUE_1200})`, () => {
      const onEnterKey = jest.fn();
      const { unmount } = renderUpsell({ onEnterKey });
      fireEvent.click(screen.getByRole("button", { name: "Enter license key" }));
      expect(onEnterKey).toHaveBeenCalledTimes(1);
      unmount();

      renderUpsell({ keyField: "key field" });
      expect(screen.getByText("key field")).toBeTruthy();
      expect(screen.queryAllByRole("button")).toHaveLength(0);
    });

    it("leads to the Plus tab only where it can open it — https://github.com/Brevilabs/obsidian-copilot-private/issues/1194", () => {
      const onSeeFeatures = jest.fn();
      const { container, unmount } = renderUpsell({ onSeeFeatures });
      expect(container.textContent).toContain("Explore how it empowers you on the Plus tab.");
      fireEvent.click(screen.getByRole("button", { name: "on the Plus tab" }));
      expect(onSeeFeatures).toHaveBeenCalledTimes(1);
      unmount();

      expect(renderUpsell().container.textContent).not.toContain("Explore how it empowers you");
    });
  });
});
