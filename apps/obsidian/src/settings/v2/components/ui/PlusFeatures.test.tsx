import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import {
  PLUS_FEATURES,
  PlusFeatures,
  type PlusFeatureControl,
  type PlusFeatureId,
  type PlusFeaturesProps,
} from "./PlusFeatures";

const ON: PlusFeatureControl = {
  kind: "switch",
  checked: true,
  disabled: false,
  onCheckedChange: () => {},
};
const LOCKED: PlusFeatureControl = { kind: "locked" };

const allControls = (control: PlusFeatureControl): Record<PlusFeatureId, PlusFeatureControl> => ({
  premiumWebSearch: control,
  youtubeTranscripts: control,
  xPosts: control,
  openArtifacts: control,
  flagChatsWaitingOnYou: control,
  aiBoostSearch: control,
  premiumModels: control,
  copilotTeammates: control,
  connectors: control,
});

const renderFeatures = (props: Partial<PlusFeaturesProps> = {}) =>
  render(
    <PlusFeatures
      licenseCard={<div>License card</div>}
      licensed
      toolsOnDesktopOnly={false}
      controls={allControls(ON)}
      onUpgrade={() => {}}
      {...props}
    />
  );

const rowOf = (title: string) => screen.getByText(title).closest<HTMLElement>(".tw-py-4")!;

describe("PlusFeatures", () => {
  describe("PlusFeatures()", () => {
    it("shows the license card, then the tools, Copilot Chat and search, and plan sections in that order", () => {
      const { container } = renderFeatures();

      const text = container.textContent ?? "";
      const order = [
        "License card",
        "Tools your agents can use",
        "They run inside Copilot, so they work the same in OpenCode, Claude and Codex chats.",
        "Premium web search",
        "YouTube",
        "X",
        "OpenArtifacts",
        "Copilot Chat and search",
        "Flag chats waiting on you",
        "AI boost search",
        "Also in your plan",
        "Premium models",
        "Copilot Teammates",
        "Connectors",
      ].map((part) => text.indexOf(part));
      expect(order.every((index) => index >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    });

    it("links every row to its guide page", () => {
      renderFeatures();

      for (const feature of Object.values(PLUS_FEATURES)) {
        const guide = within(rowOf(feature.title)).getByRole("link", { name: "Guide ↗" });
        expect(guide.getAttribute("href")).toBe(
          `https://docs.obsidiancopilot.com/${feature.guide}/`
        );
      }
    });

    it("names the last section Also in Plus for a user without a license", () => {
      renderFeatures({ licensed: false, controls: allControls(LOCKED) });

      expect(screen.getByText("Also in Plus")).not.toBeNull();
      expect(screen.queryByText("Also in your plan")).toBeNull();
    });

    it("turns a feature on or off from its switch", () => {
      const onCheckedChange = jest.fn();
      renderFeatures({
        controls: {
          ...allControls(ON),
          youtubeTranscripts: { kind: "switch", checked: false, disabled: false, onCheckedChange },
        },
      });

      const toggle = within(rowOf("YouTube")).getByRole("switch");
      expect(toggle.getAttribute("aria-checked")).toBe("false");
      fireEvent.click(toggle);
      expect(onCheckedChange).toHaveBeenCalledWith(true);
    });

    it("keeps a disabled switch at its saved state when clicked", () => {
      const onCheckedChange = jest.fn();
      renderFeatures({
        controls: {
          ...allControls(ON),
          xPosts: { kind: "switch", checked: true, disabled: true, onCheckedChange },
        },
      });

      const toggle = within(rowOf("X")).getByRole("switch");
      fireEvent.click(toggle);
      expect(toggle.getAttribute("aria-checked")).toBe("true");
      expect(toggle.getAttribute("aria-disabled")).toBe("true");
      expect(onCheckedChange).not.toHaveBeenCalled();
    });

    it("runs a row's button", () => {
      const onClick = jest.fn();
      renderFeatures({
        controls: {
          ...allControls(ON),
          connectors: { kind: "button", label: "Open Connectors", disabled: false, onClick },
        },
      });

      fireEvent.click(within(rowOf("Connectors")).getByRole("button", { name: "Open Connectors" }));
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("shows a Plus tag in place of a locked row's control, which asks to upgrade that feature", () => {
      const onUpgrade = jest.fn();
      renderFeatures({ licensed: false, controls: allControls(LOCKED), onUpgrade });

      const row = rowOf("Copilot Teammates");
      expect(within(row).queryByRole("switch")).toBeNull();
      fireEvent.click(within(row).getByRole("button", { name: "Plus" }));
      expect(onUpgrade).toHaveBeenCalledWith("copilotTeammates");
      expect(screen.getAllByRole("button", { name: "Plus" })).toHaveLength(9);
    });

    it("shows the desktop-only notice in place of the tools where agents can't run", () => {
      renderFeatures({ toolsOnDesktopOnly: true });

      expect(screen.getByText("Agent tools are available on desktop.")).not.toBeNull();
      expect(screen.queryByText("Premium web search")).toBeNull();
      expect(screen.getByText("Flag chats waiting on you")).not.toBeNull();
    });
  });
});
