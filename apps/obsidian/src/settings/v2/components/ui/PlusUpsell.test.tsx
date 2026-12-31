import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { PlusUpsell } from "./PlusUpsell";

describe("PlusUpsell", () => {
  describe("PlusUpsell()", () => {
    it("pitches Plus and opens the plans from its button", () => {
      const onSeePlans = jest.fn();
      render(
        <PlusUpsell
          hasInactiveKey={false}
          isCheckingKey={false}
          onSeePlans={onSeePlans}
          keyField="key field"
        />
      );

      expect(screen.getByText("Current plan: Free")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Upgrade to Plus" }));
      expect(onSeePlans).toHaveBeenCalledTimes(1);
    });

    it("links OpenArtifacts and Miyo to their sites", () => {
      render(
        <PlusUpsell
          hasInactiveKey={false}
          isCheckingKey={false}
          onSeePlans={jest.fn()}
          keyField="key field"
        />
      );

      expect(screen.getByRole("link", { name: "OpenArtifacts" }).getAttribute("href")).toBe(
        "https://openartifacts.ai/?utm_source=obsidian_copilot&utm_medium=license_settings"
      );
      expect(screen.getByRole("link", { name: "Miyo" }).getAttribute("href")).toBe(
        "https://www.miyo.md/?utm_source=obsidian_copilot&utm_medium=license_settings"
      );
    });

    it("keeps the key field out of a free user's way until they ask for it", () => {
      render(
        <PlusUpsell
          hasInactiveKey={false}
          isCheckingKey={false}
          onSeePlans={jest.fn()}
          keyField="key field"
        />
      );

      expect(screen.queryByText("key field")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Enter a key" }));
      expect(screen.getByText("key field")).toBeTruthy();
    });

    it("shows the key field right away when the stored key grants nothing", () => {
      render(
        <PlusUpsell
          hasInactiveKey
          isCheckingKey={false}
          onSeePlans={jest.fn()}
          keyField="key field"
        />
      );

      expect(screen.getByText("Inactive")).toBeTruthy();
      expect(screen.getByText("key field")).toBeTruthy();
    });
    it("links to everything Plus adds beside the upgrade button when it can open the Plus tab — https://github.com/Brevilabs/obsidian-copilot-private/issues/1194", () => {
      const onSeeFeatures = jest.fn();
      render(
        <PlusUpsell
          hasInactiveKey={false}
          isCheckingKey={false}
          onSeePlans={jest.fn()}
          onSeeFeatures={onSeeFeatures}
          keyField="key field"
        />
      );

      fireEvent.click(screen.getByRole("button", { name: "See everything Plus adds" }));
      expect(onSeeFeatures).toHaveBeenCalledTimes(1);
    });

    it("offers no Plus tab link where it has nowhere to go", () => {
      render(
        <PlusUpsell
          hasInactiveKey={false}
          isCheckingKey={false}
          onSeePlans={jest.fn()}
          keyField="key field"
        />
      );

      expect(screen.queryByRole("button", { name: "See everything Plus adds" })).toBeNull();
    });
  });
});
