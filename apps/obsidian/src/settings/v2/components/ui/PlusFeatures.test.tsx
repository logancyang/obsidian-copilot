import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import {
  PLUS_FEATURES,
  PlusFeatures,
  type PlusFeatureControl,
  type PlusFeatureId,
  type PlusFeaturesProps,
} from "./PlusFeatures";

const ISSUE_1194 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1194";
const ISSUE_1200 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1200";

const ON: PlusFeatureControl = {
  kind: "switch",
  checked: true,
  disabled: false,
  onCheckedChange: () => {},
};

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
      license="active"
      toolsOnDesktopOnly={false}
      controls={allControls(ON)}
      {...props}
    />
  );

const rowOf = (title: string) => screen.getByText(title).closest<HTMLElement>(".tw-py-4")!;
const guideOf = (title: string) => screen.getByRole("link", { name: `${title} Guide ↗` });

describe("PlusFeatures", () => {
  describe("PlusFeatures()", () => {
    it(`shows the license card, then the tools, Powered by Copilot AI and plan sections in that order (${ISSUE_1194})`, () => {
      const { container } = renderFeatures();

      const text = container.textContent ?? "";
      const order = [
        "License card",
        "Extra tools for Copilot Chat",
        "Premium web search",
        "YouTube",
        "X",
        "OpenArtifacts",
        "Powered by Copilot AI",
        "AI chat status",
        "AI boost search",
        "Also in your plan",
        "Premium models",
        "Copilot Teammates",
        "Connectors",
      ].map((part) => text.indexOf(part));
      expect(order.every((index) => index >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      expect(text).not.toContain("They run inside Copilot");
    });

    it(`links every row's title and description to its guide page through a faint Guide ↗ that turns accent on hover (${ISSUE_1194})`, () => {
      renderFeatures();

      for (const feature of Object.values(PLUS_FEATURES)) {
        const guide = guideOf(feature.title);
        expect(guide.getAttribute("href")).toBe(
          `https://docs.obsidiancopilot.com/${feature.guide}/`
        );
        expect(guide.textContent).toBe("Guide ↗");
        expect(guide.className).toContain("tw-text-faint");
        expect(guide.className).toContain("group-hover:tw-text-accent");
        expect(guide.className).toContain("hover:tw-no-underline");
        expect(guide.className).toContain("after:tw-inset-0");
        const textBlock = guide.closest<HTMLElement>(".tw-group")!;
        expect(within(textBlock).getByText(feature.title)).not.toBeNull();
        expect(within(textBlock).getByText(feature.description, { exact: false })).not.toBeNull();
      }
    });

    it(`keeps a row's switch and button outside its guide link's hover area (${ISSUE_1194})`, () => {
      renderFeatures({
        controls: {
          ...allControls(ON),
          connectors: {
            kind: "button",
            label: "Open Connectors",
            disabled: false,
            onClick: () => {},
          },
        },
      });

      const youtubeText = guideOf("YouTube").closest(".tw-group")!;
      expect(youtubeText.contains(within(rowOf("YouTube")).getByRole("switch"))).toBe(false);
      const connectorsText = guideOf("Connectors").closest(".tw-group")!;
      expect(connectorsText.contains(screen.getByRole("button", { name: "Open Connectors" }))).toBe(
        false
      );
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

    it(`names each switch by its row's title, so a screen reader says which feature it turns on (${ISSUE_1194})`, () => {
      renderFeatures();

      for (const id of [
        "premiumWebSearch",
        "youtubeTranscripts",
        "xPosts",
        "openArtifacts",
        "flagChatsWaitingOnYou",
        "aiBoostSearch",
      ] as const) {
        const toggle = screen.getByRole("switch", { name: PLUS_FEATURES[id].title });
        expect(toggle.hasAttribute("aria-label")).toBe(false);
      }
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

    it(`shows no feature icons and no plans line to a user with an active license (${ISSUE_1194})`, () => {
      const { container } = renderFeatures();

      expect(within(rowOf("YouTube")).queryByTestId("plus-feature-icon")).toBeNull();
      expect(screen.queryByRole("link", { name: "See plans" })).toBeNull();
      expect(container.textContent).not.toContain("comes with Copilot Plus");
    });

    it(`lists every feature with its icon and guide but no switch, button or Plus tag to a user with no license, then says it all comes with Plus, with See plans (${ISSUE_1194})`, () => {
      renderFeatures({ license: "none" });

      expect(screen.queryAllByRole("switch")).toHaveLength(0);
      expect(screen.queryAllByRole("button")).toHaveLength(0);
      for (const feature of Object.values(PLUS_FEATURES)) {
        expect(within(rowOf(feature.title)).getByTestId("plus-feature-icon")).not.toBeNull();
        expect(guideOf(feature.title)).not.toBeNull();
      }
      expect(screen.getByText("Also in Plus")).not.toBeNull();
      expect(screen.queryByText("Also in your plan")).toBeNull();
      expect(screen.getByText("Everything on this tab comes with Copilot Plus.")).not.toBeNull();
      const plans = new URL(screen.getByRole("link", { name: "See plans" }).getAttribute("href")!);
      expect(plans.origin + plans.pathname).toBe("https://www.obsidiancopilot.com/pricing");
      expect(plans.searchParams.get("utm_medium")).toBe("plus_settings");
    });

    it(`keeps the rows, their switches and buttons of an inactive license in place, with no plans line, since the license card offers the way back (${ISSUE_1200})`, () => {
      renderFeatures({ license: "inactive" });

      expect(screen.getAllByRole("switch")).toHaveLength(9);
      expect(screen.queryByTestId("plus-feature-icon")).toBeNull();
      expect(screen.getByText("Also in your plan")).not.toBeNull();
      expect(screen.queryByRole("link", { name: "See plans" })).toBeNull();
    });

    it.each(["active", "inactive", "none"] as const)(
      `ends with one privacy line for every feature, linked to what each one shares, when the license is %s (${ISSUE_1200})`,
      (license) => {
        const { container } = renderFeatures({ license });

        const disclaimer =
          "Copilot Plus features need to send some of your data to Copilot servers. We don't train on it, and we don't keep it, except for pages you publish. See what each feature shares";
        expect(container.textContent?.endsWith(disclaimer)).toBe(true);
        expect(
          screen.getByRole("link", { name: "See what each feature shares" }).getAttribute("href")
        ).toBe(
          "https://docs.obsidiancopilot.com/copilot-plus-and-self-host/#what-each-plus-feature-shares"
        );
        for (const { description } of Object.values(PLUS_FEATURES)) {
          expect(description).not.toMatch(/\bsent\b|Brevilabs/);
        }
      }
    );

    it("shows the desktop-only notice in place of the tools where agents can't run", () => {
      renderFeatures({ toolsOnDesktopOnly: true });

      expect(screen.getByText("Agent tools are available on desktop.")).not.toBeNull();
      expect(screen.queryByText("Premium web search")).toBeNull();
      expect(screen.getByText("AI chat status")).not.toBeNull();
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
  });
});
