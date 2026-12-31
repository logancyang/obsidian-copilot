import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import {
  customServicesLine,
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
    it("tells a licensed user a feature is not in their plan and offers to upgrade it, on that row only", () => {
      const onUpgrade = jest.fn();
      renderFeatures({
        controls: { ...allControls(ON), connectors: { kind: "notInPlan" } },
        onUpgrade,
      });

      const row = rowOf("Connectors");
      expect(within(row).getByText("Not in your current plan.")).not.toBeNull();
      fireEvent.click(within(row).getByRole("button", { name: "Upgrade" }));
      expect(onUpgrade).toHaveBeenCalledWith("connectors");
      expect(screen.getAllByText("Not in your current plan.")).toHaveLength(1);
      expect(screen.getAllByRole("switch")).toHaveLength(8);
    });

    it("shows a row's note with its link under the description", () => {
      const onClick = jest.fn();
      renderFeatures({
        notes: {
          aiBoostSearch: {
            text: "Needs Miyo, which isn't set up.",
            action: { label: "Set up Miyo", onClick },
          },
        },
      });

      const row = rowOf("AI boost search");
      expect(within(row).getByText("Needs Miyo, which isn't set up.")).not.toBeNull();
      fireEvent.click(within(row).getByRole("button", { name: "Set up Miyo" }));
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("says under the tools heading what custom services change, with a link to Self-Host", () => {
      const onOpenSelfHost = jest.fn();
      renderFeatures({
        customServices: { searchProvider: "Firecrawl", supadata: true, onOpenSelfHost },
      });

      expect(
        screen.getByText(
          "Custom services are on: web search uses your Firecrawl key and YouTube your Supadata key. Reading a page isn't available with custom services, and X still goes through Brevilabs."
        )
      ).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Self-Host" }));
      expect(onOpenSelfHost).toHaveBeenCalledTimes(1);
    });
  });

  describe("customServicesLine()", () => {
    it("names the search provider's and Supadata's keys, and says X still goes through Brevilabs", () => {
      expect(customServicesLine("Exa", true)).toBe(
        "Custom services are on: web search uses your Exa key and YouTube your Supadata key. Reading a page isn't available with custom services, and X still goes through Brevilabs."
      );
    });

    it("says web search goes through Brevilabs when no search provider key is set", () => {
      expect(customServicesLine(null, true)).toBe(
        "Custom services are on: YouTube uses your Supadata key. Reading a page isn't available with custom services, and web search and X still go through Brevilabs."
      );
    });

    it("says YouTube goes through Brevilabs when no Supadata key is set", () => {
      expect(customServicesLine("Firecrawl", false)).toBe(
        "Custom services are on: web search uses your Firecrawl key. Reading a page isn't available with custom services, and YouTube and X still go through Brevilabs."
      );
    });

    it("says everything but page reading still goes through Brevilabs when no key is set", () => {
      expect(customServicesLine(null, false)).toBe(
        "Custom services are on. Reading a page isn't available with custom services, and web search, YouTube and X still go through Brevilabs."
      );
    });
  });
});
