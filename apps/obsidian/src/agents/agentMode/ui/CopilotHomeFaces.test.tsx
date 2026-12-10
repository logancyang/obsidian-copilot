import { CopilotHomeFaces } from "@/agents/agentMode/ui/CopilotHomeFaces";
import type { CustomAgentStore } from "@/agents/CustomAgentStore";
import { COCO, MAYA } from "@/agents/ui/testing/rosterFixtures";
import type { AgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getSettings, resetSettings } from "@/settings/model";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";
const DEFAULT_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1141";
const ARCHIVED_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";

function teammates(overrides: Partial<AgentHomeTeammates> = {}): AgentHomeTeammates {
  return {
    agents: [COCO, MAYA],
    selected: MAYA,
    select: jest.fn(() => Promise.resolve()),
    switching: false,
    defaultSlug: COCO.slug,
    needsSetup: new Map(),
    gate: "full",
    newAgent: { onClick: jest.fn() },
    openCreateDialog: jest.fn(),
    getModels: jest.fn(),
    ...overrides,
  };
}

function renderFaces(
  props: Partial<React.ComponentProps<typeof CopilotHomeFaces>> = {}
): React.ComponentProps<typeof CopilotHomeFaces> {
  jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(375);
  const all = {
    teammates: teammates(),
    store: { updateAgent: jest.fn(() => Promise.resolve()) } as unknown as CustomAgentStore,
    openProfile: jest.fn(),
    locked: undefined,
    chatsListed: false,
    ...props,
  };
  render(
    <TooltipProvider>
      <CopilotHomeFaces {...all} />
    </TooltipProvider>
  );
  return all;
}

describe("CopilotHomeFaces", () => {
  beforeAll(() => {
    (window as unknown as { activeDocument: Document }).activeDocument = window.document;
  });

  afterEach(() => jest.restoreAllMocks());

  describe("CopilotHomeFaces()", () => {
    it(`draws Copilot and New as the regular 58px tiles with no teammates once chats are listed, and as the larger 68px tiles on an empty home (https://github.com/Brevilabs/obsidian-copilot-private/issues/1134)`, () => {
      const solo = teammates({ agents: [], selected: null });
      renderFaces({ teammates: solo, chatsListed: true });
      expect(screen.getByRole("button", { name: "Copilot" }).className).toContain("tw-w-[58px]");
      cleanup();

      renderFaces({ teammates: solo, chatsListed: false });
      expect(screen.getByRole("button", { name: "Copilot" }).className).toContain("tw-w-[68px]");
    });

    it(`shows the teammates' faces and New with no Copilot, the picked one pressed, and its title under the row opening its profile (${ISSUE})`, () => {
      const { openProfile } = renderFaces();

      expect(screen.queryByRole("button", { name: "Copilot" })).toBeNull();
      expect(screen.getByRole("button", { name: "Maya", pressed: true })).not.toBeNull();
      expect(screen.getByRole("button", { name: "New teammate" })).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Product critic. Pushes back on plans" }));

      expect(openProfile).toHaveBeenCalledWith(MAYA.slug);
    });

    it(`draws the 58px tiles, and the 68px tiles when the home asks for the large row as it does once every chat is archived (${ARCHIVED_ISSUE})`, () => {
      const tileOf = () => screen.getByRole("button", { name: "Maya", pressed: true });
      renderFaces();
      expect(tileOf().classList.contains("tw-w-[58px]")).toBe(true);
      cleanup();

      renderFaces({ large: true });
      expect(tileOf().classList.contains("tw-w-[68px]")).toBe(true);
    });

    it(`picks a clicked teammate for the next chat (${ISSUE})`, () => {
      const { teammates: picked } = renderFaces();

      const coco = screen.getByRole("button", { name: "Coco" });
      fireEvent.click(coco);

      expect(picked.select).toHaveBeenCalledWith(COCO.slug);
    });

    it(`pins a teammate from its right-click menu through the teammate store (${ISSUE})`, () => {
      const { store } = renderFaces();

      fireEvent.contextMenu(screen.getByRole("button", { name: "Coco" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Pin" }));

      const [slug, change] = jest.mocked(store!.updateAgent).mock.calls[0];
      expect(slug).toBe(COCO.slug);
      expect(change.pinnedAt).toBeGreaterThan(0);
    });

    it(`sets another teammate as the default from its right-click menu, saved in Copilot's settings, and offers no Set as default on the default's own face (${DEFAULT_ISSUE})`, () => {
      resetSettings();
      renderFaces();

      fireEvent.contextMenu(screen.getByRole("button", { name: "Maya" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Set as default" }));

      expect(getSettings().agentMode.defaultTeammate).toBe(MAYA.slug);
      fireEvent.contextMenu(screen.getByRole("button", { name: "Coco" }));
      expect(screen.queryByRole("menuitem", { name: "Set as default" })).toBeNull();
    });

    it(`shows Copilot picked beside New while there are no teammates (${ISSUE})`, () => {
      renderFaces({ teammates: teammates({ agents: [], selected: null }) });

      expect(screen.getByRole("button", { name: "Copilot", pressed: true })).not.toBeNull();
      expect(screen.getByRole("button", { name: "New teammate" })).not.toBeNull();
    });

    it(`opens a teammate's locked profile, and picks nothing, while the license locks teammates (${ISSUE})`, () => {
      const onOpen = jest.fn();
      const { teammates: picked } = renderFaces({
        teammates: teammates({ gate: "locked", selected: null }),
        locked: { onOpen },
      });

      fireEvent.click(screen.getByRole("button", { name: "Coco · Supporter preview" }));

      expect(onOpen).toHaveBeenCalledWith(COCO.slug);
      expect(picked.select).not.toHaveBeenCalled();
    });

    it(`opens the profile of a teammate that can't chat on this device instead of picking it (${ISSUE})`, () => {
      const needsSetup = new Map([
        [COCO.slug, { kind: "coding_agent" as const, backendId: "claude" as const }],
      ]);
      const { teammates: picked, openProfile } = renderFaces({
        teammates: teammates({ needsSetup }),
      });

      fireEvent.click(screen.getByRole("button", { name: "Coco · Needs setup" }));

      expect(openProfile).toHaveBeenCalledWith(COCO.slug);
      expect(picked.select).not.toHaveBeenCalled();
    });
  });
});
