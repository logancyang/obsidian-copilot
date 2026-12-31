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

const ISSUE_1194 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1194";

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
        "Tools Copilot can use",
        "Premium web search",
        "YouTube",
        "X",
        "OpenArtifacts",
        "Powered by Copilot AI",
        "Flag chats waiting on you",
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

    it.each([
      ["none", "Everything on this tab comes with Copilot Plus."],
      ["inactive", "Renew Copilot Plus to turn these back on. Your choices are kept."],
    ] as const)(
      `lists every feature with its icon and guide but no switch, button or Plus tag when the license is %s, then ends with "%s" and See plans (${ISSUE_1194})`,
      (license, line) => {
        renderFeatures({ license });

        expect(screen.queryAllByRole("switch")).toHaveLength(0);
        expect(screen.queryAllByRole("button")).toHaveLength(0);
        for (const feature of Object.values(PLUS_FEATURES)) {
          expect(within(rowOf(feature.title)).getByTestId("plus-feature-icon")).not.toBeNull();
          expect(guideOf(feature.title)).not.toBeNull();
        }
        expect(screen.getByText("Also in Plus")).not.toBeNull();
        expect(screen.queryByText("Also in your plan")).toBeNull();
        expect(screen.getByText(line)).not.toBeNull();
        const plans = new URL(
          screen.getByRole("link", { name: "See plans" }).getAttribute("href")!
        );
        expect(plans.origin + plans.pathname).toBe("https://www.obsidiancopilot.com/pricing");
        expect(plans.searchParams.get("utm_medium")).toBe("plus_settings");
        expect(plans.searchParams.get("utm_content")).toBe("plus_tab_footer");
      }
    );

    it("shows the desktop-only notice in place of the tools where agents can't run", () => {
      renderFeatures({ toolsOnDesktopOnly: true });

      expect(screen.getByText("Agent tools are available on desktop.")).not.toBeNull();
      expect(screen.queryByText("Premium web search")).toBeNull();
      expect(screen.getByText("Flag chats waiting on you")).not.toBeNull();
    });

    it("tells a licensed user a feature is not in their plan, on that row only", () => {
      renderFeatures({ controls: { ...allControls(ON), connectors: { kind: "notInPlan" } } });

      const row = rowOf("Connectors");
      expect(within(row).getByText("Not in your current plan.")).not.toBeNull();
      expect(within(row).queryByRole("button")).toBeNull();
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
