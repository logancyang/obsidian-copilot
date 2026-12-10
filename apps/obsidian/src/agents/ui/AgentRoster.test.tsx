import {
  AgentRoster,
  type AgentRosterLayout,
  type LockedRoster,
  NewAgentButton,
  type NewAgentButtonProps,
  type RosterAgent,
} from "@/agents/ui/AgentRoster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React, { useState } from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/588";
const CREATE_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/939";
const LOCKED_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/582";
const LOCKED_AGENTS_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/950";
const SETUP_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/962";
const PIN_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1041";
const COMPACT_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1078";
const HEADING_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/978";
const HOME_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";
const DEFAULT_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1141";
const ARCHIVED_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";

function agent(name: string, title = `${name}'s job`): RosterAgent {
  return {
    slug: name.toLowerCase().replace(/\W+/g, "-"),
    name,
    title,
    instruction: "",
    pinnedAt: null,
    faceSrc: `data:image/svg+xml,${name}`,
  };
}

const COCO = agent("Coco", "Keeps the whole vault in view");
const MAYA = agent("Maya", "Product critic. Pushes back on plans");
const LEO = agent("Leo", "Keeps the company books");
const FIVE = [COCO, MAYA, LEO, agent("Nora"), agent("Kai")];
const SIX = [...FIVE, agent("Ada")];
const TWELVE = [...SIX, ...["Bo", "Cy", "Di", "Ed", "Fay", "Gus"].map((n) => agent(n))];
const NEW_AGENT = { onClick: () => {} };

interface RenderOptions {
  agents?: readonly RosterAgent[];
  selectedSlug?: string | null;
  width?: number;
  newAgent?: NewAgentButtonProps;
  onOpenProfile?: (slug: string) => void;
  locked?: LockedRoster;
  needsSetup?: ReadonlySet<string>;
  emptyHero?: React.ReactNode;
  compact?: boolean;
  layout?: AgentRosterLayout;
  defaultTeammate?: React.ComponentProps<typeof AgentRoster>["defaultTeammate"];
  chatsListed?: boolean;
}

function renderRoster({
  agents = [COCO, MAYA, LEO],
  selectedSlug = null,
  width = 400,
  newAgent,
  onOpenProfile,
  locked,
  needsSetup,
  emptyHero = <h2>What are you working on?</h2>,
  compact,
  layout,
  defaultTeammate,
  chatsListed,
}: RenderOptions = {}) {
  jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  const onSelect = jest.fn();
  const onTogglePin = jest.fn();
  const { unmount } = render(
    <TooltipProvider>
      <AgentRoster
        agents={agents}
        selectedSlug={selectedSlug}
        onSelect={onSelect}
        emptyHero={emptyHero}
        compact={compact}
        newAgent={newAgent}
        onOpenProfile={onOpenProfile}
        onTogglePin={onTogglePin}
        locked={locked}
        needsSetup={needsSetup}
        layout={layout}
        defaultTeammate={defaultTeammate}
        chatsListed={chatsListed}
      />
    </TooltipProvider>
  );
  return { onSelect, onTogglePin, unmount };
}

function StatefulRoster({
  agents,
  layout,
  initialSlug = null,
}: {
  agents: readonly RosterAgent[];
  layout?: AgentRosterLayout;
  initialSlug?: string | null;
}) {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(initialSlug);
  return (
    <TooltipProvider>
      <AgentRoster
        agents={agents}
        selectedSlug={selectedSlug}
        onSelect={setSelectedSlug}
        onTogglePin={() => {}}
        emptyHero={null}
        layout={layout}
      />
    </TooltipProvider>
  );
}

function pickedAgent() {
  const block = screen.getByRole("group").previousElementSibling as HTMLElement;
  const nameElement = block.children[1] as HTMLElement;
  return { name: nameElement.textContent, nameElement, block, text: block.textContent };
}

function nameOf(element: Element): string {
  const labelledBy = element.getAttribute("aria-labelledby");
  return (
    element.getAttribute("aria-label") ??
    (labelledBy ? document.getElementById(labelledBy)?.textContent : null) ??
    element.textContent ??
    ""
  );
}

function rowNames(): string[] {
  return within(screen.getByRole("group", { name: "Who do you want to talk to?" }))
    .getAllByRole("button")
    .map(nameOf);
}

function pinned(agentToPin: RosterAgent, pinnedAt: number): RosterAgent {
  return { ...agentToPin, pinnedAt };
}

function rowLayout(): string[] {
  const row = screen.getByRole("group", { name: "Who do you want to talk to?" });
  return Array.from(row.children).map((cell) =>
    cell.getAttribute("data-orientation") === "vertical" ? "|" : nameOf(cell)
  );
}

function openCompactPicker(name: string) {
  fireEvent.pointerDown(screen.getByRole("button", { name: `Talking to ${name}` }), {
    button: 0,
    ctrlKey: false,
  });
}

function openMoreMenu(count: number) {
  fireEvent.pointerDown(screen.getByRole("button", { name: `Show ${count} more teammates` }), {
    button: 0,
    ctrlKey: false,
  });
}

describe("AgentRoster", () => {
  beforeAll(() => {
    (window as unknown as { activeDocument: Document }).activeDocument = window.document;
    if (!("PointerEvent" in window)) {
      (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = MouseEvent;
    }
  });

  afterEach(() => jest.restoreAllMocks());

  describe("AgentRoster()", () => {
    it(`shows Copilot's face and then each agent's face, each with its name under it, under no heading; screen readers hear the row as "Who do you want to talk to?" from a hidden label, with no aria-label that Obsidian would show as the whole row's tooltip (${HEADING_ISSUE})`, () => {
      renderRoster({ newAgent: { onClick: jest.fn() } });

      const row = screen.getByRole("group", { name: "Who do you want to talk to?" });
      expect(screen.queryByRole("heading")).toBeNull();
      expect(screen.getByText("Who do you want to talk to?").closest("[hidden]")).not.toBeNull();
      expect(row.closest("[aria-label]")).toBeNull();
      expect(rowNames()).toEqual(["Copilot", "Coco", "Maya", "Leo", "New teammate"]);
    });

    it(`marks the selected agent in the row with a 2px accent ring on its 42px face (${ISSUE})`, () => {
      renderRoster({ selectedSlug: "maya" });

      const maya = screen.getByRole("button", { name: "Maya", pressed: true });
      expect(maya.querySelector("img")?.className).toContain("tw-size-[42px]");
      expect(maya.querySelector("img")?.className).toContain("tw-outline-2");
      expect(maya.querySelector("img")?.className).toContain(
        "tw-outline-[color:var(--interactive-accent)]"
      );
      expect(
        screen.getByRole("button", { name: "Coco", pressed: false }).querySelector("img")?.className
      ).not.toContain("tw-outline");
      expect(screen.getByRole("button", { name: "Copilot", pressed: false })).not.toBeNull();
    });

    it(`shows the selected agent above the row with its 88px face, its name and its title (${ISSUE})`, () => {
      renderRoster({ selectedSlug: "maya" });

      const picked = pickedAgent();
      expect(picked.name).toBe("Maya");
      const face = picked.block.querySelector("img");
      expect(face?.getAttribute("src")).toBe(MAYA.faceSrc);
      expect(face?.className).toContain("tw-size-[88px]");
      expect(face?.className).not.toContain("tw-outline");
      expect(picked.text).toContain("Product critic. Pushes back on plans");
      expect(
        picked.block.compareDocumentPosition(screen.getByRole("group")) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it(`names the picked agent to a screen reader once, as the pressed face in the row, while the name above the row stays visual (${ISSUE})`, () => {
      renderRoster({ selectedSlug: "maya", onOpenProfile: jest.fn() });

      expect(screen.queryByRole("heading", { name: "Maya" })).toBeNull();
      expect(pickedAgent().nameElement.getAttribute("aria-hidden")).toBe("true");
      expect(screen.getByText("Product critic. Pushes back on plans")).not.toBeNull();
      expect(
        screen
          .getAllByRole("button", { name: /Maya/ })
          .map((button) => button.getAttribute("aria-label") ?? button.textContent)
      ).toEqual(["Open Maya's profile", "Maya"]);
      expect(screen.getByRole("button", { name: "Maya", pressed: true })).not.toBeNull();
    });

    it(`rings Copilot's face in the row and shows Copilot above it, named Copilot and titled as starting fresh every chat (${ISSUE})`, () => {
      renderRoster({ selectedSlug: null, onOpenProfile: jest.fn() });

      const copilot = screen.getByRole("button", { name: "Copilot", pressed: true });
      expect(copilot.firstElementChild?.className).toContain(
        "tw-outline-[color:var(--interactive-accent)]"
      );
      const picked = pickedAgent();
      expect(picked.name).toBe("Copilot");
      expect(picked.block.querySelector("img")).toBeNull();
      expect(picked.block.querySelector("svg")).not.toBeNull();
      expect(picked.text).toContain("Starts fresh every chat.");
    });

    it(`shrinks the picked agent's face, and Copilot's, to 64px in a window up to 640px tall so the row and chat input stay in view (${ISSUE})`, () => {
      const { unmount } = renderRoster({ selectedSlug: "maya" });
      expect(pickedAgent().block.querySelector("img")?.className).toContain(
        "[@media(max-height:640px)]:tw-size-16"
      );
      unmount();

      renderRoster({ selectedSlug: null });
      expect(pickedAgent().block.firstElementChild?.className).toContain(
        "[@media(max-height:640px)]:tw-size-16"
      );
    });

    it(`shows each newly picked agent above the row, whether picked in the row or from the More menu (${ISSUE})`, () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
      render(<StatefulRoster agents={FIVE} />);
      expect(pickedAgent().name).toBe("Copilot");

      fireEvent.click(screen.getByRole("button", { name: "Coco" }));
      expect(pickedAgent().name).toBe("Coco");
      expect(pickedAgent().text).toContain("Keeps the whole vault in view");

      openMoreMenu(2);
      fireEvent.click(screen.getByRole("menuitem", { name: /Kai/ }));
      expect(pickedAgent().name).toBe("Kai");
      expect(pickedAgent().text).toContain("Kai's job");

      fireEvent.click(screen.getByRole("button", { name: "Copilot" }));
      expect(pickedAgent().name).toBe("Copilot");
    });

    it(`cuts a long name above the row to one line and its long title to two lines (${ISSUE})`, () => {
      const long = agent(
        "Nora · Family & School and everything after school",
        "Family calendar and school logistics, from pickups to permission slips and the winter break rota"
      );
      renderRoster({ agents: [long], selectedSlug: long.slug });

      const { name, nameElement } = pickedAgent();
      expect(name).toBe(long.name);
      expect(nameElement.className).toContain("tw-truncate");
      expect(screen.getByText(long.title).className).toContain("tw-line-clamp-2");
    });

    it("selects an agent or Copilot when its face is clicked", () => {
      const { onSelect } = renderRoster({ selectedSlug: "coco" });

      fireEvent.click(screen.getByRole("button", { name: "Leo" }));
      fireEvent.click(screen.getByRole("button", { name: "Copilot" }));

      expect(onSelect.mock.calls).toEqual([["leo"], [null]]);
    });

    it(`does nothing when the selected face is clicked again (${ISSUE})`, () => {
      const { onSelect } = renderRoster({ selectedSlug: "coco" });

      fireEvent.click(screen.getByRole("button", { name: "Coco" }));

      expect(onSelect).not.toHaveBeenCalled();
    });

    it("shows an agent's full name and title when its face is hovered or focused", async () => {
      const longName = agent("Nora · Family & School", "Family calendar and school logistics");
      renderRoster({ agents: [longName] });

      fireEvent.focus(screen.getByRole("button", { name: "Nora · Family & School" }));

      const tooltip = await screen.findByRole("tooltip");
      expect(tooltip.textContent).toContain("Nora · Family & School");
      expect(tooltip.textContent).toContain("Family calendar and school logistics");
    });

    it(`shows the hero it is given, and no row, while there is no agent to pick (${ISSUE})`, () => {
      renderRoster({ agents: [] });

      expect(screen.getByRole("heading", { name: "What are you working on?" })).not.toBeNull();
      expect(screen.queryByRole("group")).toBeNull();
      expect(screen.queryByText("Starts fresh every chat.")).toBeNull();
    });

    it(`keeps the hero it is given above a row of Copilot and the new-agent button, named Who do you want to talk to?, while there are no agents yet (${CREATE_ISSUE})`, () => {
      renderRoster({ agents: [], newAgent: NEW_AGENT });

      expect(screen.getByRole("heading", { name: "What are you working on?" })).not.toBeNull();
      expect(
        within(screen.getByRole("group", { name: "Who do you want to talk to?" }))
          .getAllByRole("button")
          .map((button) => button.textContent)
      ).toEqual(["Copilot", "New"]);
      expect(screen.getByRole("button", { name: "Copilot", pressed: true })).not.toBeNull();
      expect(screen.queryByText("Starts fresh every chat.")).toBeNull();
    });

    it("shows only the named row of Copilot and the new-agent button when the home gives no hero, so a short pane keeps its room for https://github.com/Brevilabs/obsidian-copilot-private/issues/1072", () => {
      renderRoster({
        agents: [],
        emptyHero: null,
        newAgent: NEW_AGENT,
      });

      expect(screen.queryByRole("heading")).toBeNull();
      expect(
        within(screen.getByRole("group", { name: "Who do you want to talk to?" }))
          .getAllByRole("button")
          .map((button) => button.textContent)
      ).toEqual(["Copilot", "New"]);
    });

    it(`opens the selected agent's profile from its big face above the row, named Open <name>'s profile and placed before the row in the tab order (${ISSUE})`, () => {
      const onOpenProfile = jest.fn();
      renderRoster({ selectedSlug: "coco", onOpenProfile });

      const face = screen.getByRole("button", { name: "Open Coco's profile" });
      expect(face.querySelector("img")?.getAttribute("src")).toBe(COCO.faceSrc);
      expect(pickedAgent().block.firstElementChild).toBe(face);
      fireEvent.click(face);

      expect(onOpenProfile).toHaveBeenCalledWith("coco");
    });

    it(`shows the selected agent's title alone under its name, with no Profile link (${ISSUE})`, () => {
      renderRoster({ selectedSlug: "coco", onOpenProfile: jest.fn() });

      expect(pickedAgent().text).toBe("CocoKeeps the whole vault in view");
      expect(screen.queryByRole("button", { name: /^Profile/ })).toBeNull();
    });

    it(`shows a muted gear on the big face at rest that brightens while the face is hovered or keyboard-focused, and grows the face slightly on hover, inside a round focus ring (${ISSUE})`, () => {
      renderRoster({ selectedSlug: "coco", onOpenProfile: jest.fn() });

      const face = screen.getByRole("button", { name: "Open Coco's profile" });
      const gear = face.querySelector(".lucide-settings")?.parentElement;
      expect(gear?.className).toContain("tw-text-muted");
      expect(gear?.className).not.toContain("tw-opacity-0");
      expect(gear?.className).toContain("[:hover>&]:tw-text-normal");
      expect(gear?.className).toContain("[:focus-visible>&]:tw-text-normal");
      expect(face.className).toContain("motion-safe:hover:tw-scale-105");
      expect(face.className).toContain("tw-cursor-pointer");
      expect(face.className).toContain("[corner-shape:round]");
    });

    it(`shows Open profile as the big face's tooltip when it is focused (${ISSUE})`, async () => {
      renderRoster({ selectedSlug: "coco", onOpenProfile: jest.fn() });

      fireEvent.focus(screen.getByRole("button", { name: "Open Coco's profile" }));

      expect((await screen.findByRole("tooltip")).textContent).toBe("Open profile");
    });

    it(`keeps the big face a plain image while the home cannot open a profile, and Copilot's mark, which has no profile, never a button (${ISSUE})`, () => {
      const { unmount } = renderRoster({ selectedSlug: "coco" });
      expect(within(pickedAgent().block).queryByRole("button")).toBeNull();
      expect(pickedAgent().block.querySelector("img")).not.toBeNull();
      unmount();

      renderRoster({ selectedSlug: null, onOpenProfile: jest.fn() });
      expect(within(pickedAgent().block).queryByRole("button")).toBeNull();
      expect(pickedAgent().block.querySelector(".lucide-settings")).toBeNull();
    });

    it(`fits Copilot, five agents and the new-agent button in one row of a 440px sidebar (${ISSUE})`, () => {
      renderRoster({ agents: FIVE, newAgent: NEW_AGENT });

      expect(rowNames()).toEqual(["Copilot", "Coco", "Maya", "Leo", "Nora", "Kai", "New teammate"]);
    });

    it(`fits Copilot, three agents and the new-agent button in one row of a 340px sidebar (${ISSUE})`, () => {
      renderRoster({ width: 300, newAgent: NEW_AGENT });

      expect(rowNames()).toEqual(["Copilot", "Coco", "Maya", "Leo", "New teammate"]);
    });

    it(`fits Copilot, two agents and the new-agent button in one row of a 300px sidebar (${ISSUE})`, () => {
      renderRoster({ agents: [COCO, MAYA], width: 260, newAgent: NEW_AGENT });

      expect(rowNames()).toEqual(["Copilot", "Coco", "Maya", "New teammate"]);
    });

    it(`moves the agents that do not fit a 440px sidebar into a +N More menu, keeping Copilot and the new-agent button in the row (${ISSUE})`, () => {
      renderRoster({ agents: TWELVE, newAgent: NEW_AGENT });

      expect(rowNames()).toEqual([
        "Copilot",
        "Coco",
        "Maya",
        "Leo",
        "Nora",
        "Show 8 more teammates",
        "New teammate",
      ]);
    });

    it(`moves the agents that do not fit a 340px sidebar into a +N More menu (${ISSUE})`, () => {
      renderRoster({ agents: SIX, width: 300, newAgent: NEW_AGENT });

      expect(rowNames()).toEqual([
        "Copilot",
        "Coco",
        "Maya",
        "Show 4 more teammates",
        "New teammate",
      ]);
    });

    it(`keeps the selected agent in the row when it would otherwise be in the menu (${ISSUE})`, () => {
      renderRoster({ agents: TWELVE, selectedSlug: "gus" });

      expect(rowNames()).toEqual([
        "Copilot",
        "Coco",
        "Maya",
        "Leo",
        "Nora",
        "Gus",
        "Show 7 more teammates",
      ]);
      expect(screen.getByRole("button", { name: "Gus", pressed: true })).not.toBeNull();
    });

    it(`keeps Copilot, the selected agent, the More menu and the new-agent button in the row of a 300px sidebar (${ISSUE})`, () => {
      renderRoster({ agents: TWELVE, selectedSlug: "gus", width: 260, newAgent: NEW_AGENT });

      expect(rowNames()).toEqual(["Copilot", "Gus", "Show 11 more teammates", "New teammate"]);
    });

    it(`opens a menu to pin an agent or edit its profile when its face in the row is right-clicked, hiding the face's tooltip while it is open (${PIN_ISSUE})`, () => {
      const onOpenProfile = jest.fn();
      const { onSelect, onTogglePin } = renderRoster({ onOpenProfile });
      const maya = screen.getByRole("button", { name: "Maya" });

      fireEvent.focus(maya);
      fireEvent.contextMenu(maya);
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
        "Pin",
        "Edit profile",
      ]);
      expect(screen.queryByRole("tooltip")).toBeNull();
      fireEvent.click(screen.getByRole("menuitem", { name: "Pin" }));
      fireEvent.contextMenu(maya);
      fireEvent.click(screen.getByRole("menuitem", { name: "Edit profile" }));

      expect(onTogglePin).toHaveBeenCalledWith(MAYA);
      expect(onOpenProfile).toHaveBeenCalledWith("maya");
      expect(onSelect).not.toHaveBeenCalled();
    });

    it(`offers Unpin in the menu of a pinned agent's face (${PIN_ISSUE})`, () => {
      const { onTogglePin } = renderRoster({ agents: [pinned(COCO, 1), MAYA] });

      fireEvent.contextMenu(screen.getByRole("button", { name: "Coco" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Unpin" }));

      expect(onTogglePin).toHaveBeenCalledWith(pinned(COCO, 1));
    });

    it(`picks an agent, with no menu, when its face is clicked or chosen with Enter or Space (${PIN_ISSUE})`, () => {
      const { onSelect } = renderRoster();
      const maya = screen.getByRole("button", { name: "Maya" });

      fireEvent.pointerDown(maya, { button: 0, ctrlKey: false });
      fireEvent.click(maya);
      fireEvent.keyDown(maya, { key: "Enter" });
      fireEvent.keyDown(maya, { key: " " });

      expect(screen.queryByRole("menu")).toBeNull();
      expect(onSelect.mock.calls).toEqual([["maya"], ["maya"], ["maya"]]);
    });

    it(`opens no menu on a right-click while teammates are locked, since a locked teammate can't be pinned (${LOCKED_AGENTS_ISSUE})`, () => {
      renderRoster({ locked: { onOpen: jest.fn(), note: "Locked" } });

      fireEvent.contextMenu(screen.getByRole("button", { name: "Maya · Supporter preview" }));

      expect(screen.queryByRole("menu")).toBeNull();
    });

    it(`puts pinned agents right after Copilot and a divider between them and the other agents (${PIN_ISSUE})`, () => {
      renderRoster({ agents: [pinned(LEO, 1), pinned(COCO, 2), MAYA], newAgent: NEW_AGENT });

      expect(rowLayout()).toEqual(["Copilot", "Leo", "Coco", "|", "Maya", "New teammate"]);
    });

    it(`draws the divider right after Copilot, which always counts as pinned, while no agent is pinned (${PIN_ISSUE})`, () => {
      renderRoster();

      expect(rowLayout()).toEqual(["Copilot", "|", "Coco", "Maya", "Leo"]);
    });

    it(`draws no divider while every agent is pinned (${PIN_ISSUE})`, () => {
      renderRoster({ agents: [pinned(COCO, 1), pinned(MAYA, 2)] });

      expect(rowLayout()).toEqual(["Copilot", "Coco", "Maya"]);
    });

    it(`draws the divider before the More menu when only pinned agents fit in the row (${PIN_ISSUE})`, () => {
      renderRoster({
        agents: [pinned(COCO, 1), pinned(MAYA, 2), pinned(LEO, 3), ...TWELVE.slice(3)],
        width: 300,
      });

      expect(rowLayout()).toEqual(["Copilot", "Coco", "Maya", "Leo", "|", "Show 9 more teammates"]);
    });

    it(`shows only a "Talking to" dropdown in a short pane, with no large face and no row (${COMPACT_ISSUE})`, () => {
      renderRoster({ selectedSlug: "maya", compact: true, newAgent: NEW_AGENT });

      expect(screen.getByRole("button", { name: "Talking to Maya" })).not.toBeNull();
      expect(screen.queryByRole("group")).toBeNull();
      expect(screen.queryByRole("button", { name: "Open Maya's profile" })).toBeNull();
      expect(screen.queryByRole("button", { name: "New teammate" })).toBeNull();
    });

    it(`lists Copilot and every agent with its title in the short-pane dropdown, marks only the current one as current, and picks the chosen one (${COMPACT_ISSUE})`, () => {
      const { onSelect } = renderRoster({ agents: SIX, compact: true });

      openCompactPicker("Copilot");
      const items = screen.getAllByRole("menuitem");
      expect(items.map((item) => item.textContent)).toEqual([
        "CopilotStarts fresh every chat.",
        "CocoKeeps the whole vault in view",
        "MayaProduct critic. Pushes back on plans",
        "LeoKeeps the company books",
        "NoraNora's job",
        "KaiKai's job",
        "AdaAda's job",
      ]);
      expect(items.map((item) => item.getAttribute("aria-current"))).toEqual([
        "true",
        null,
        null,
        null,
        null,
        null,
        null,
      ]);
      fireEvent.click(items[5]);

      expect(onSelect).toHaveBeenCalledWith("kai");
    });

    it(`picks Copilot from the short-pane dropdown while an agent is picked (${COMPACT_ISSUE})`, () => {
      const { onSelect } = renderRoster({ selectedSlug: "leo", compact: true });

      openCompactPicker("Leo");
      expect(screen.getByRole("menuitem", { name: /Leo/ }).getAttribute("aria-current")).toBe(
        "true"
      );
      fireEvent.click(screen.getByRole("menuitem", { name: /Copilot/ }));

      expect(onSelect).toHaveBeenCalledWith(null);
    });

    it(`opens a locked agent's profile from the short-pane dropdown instead of picking it (${COMPACT_ISSUE})`, () => {
      const onOpenLocked = jest.fn();
      const { onSelect } = renderRoster({
        compact: true,
        locked: {
          onOpen: onOpenLocked,
          note: "Your teammates need a valid Supporter license to chat.",
        },
      });

      openCompactPicker("Copilot");
      const maya = screen.getByRole("menuitem", { name: /Maya/ });
      expect(within(maya).queryByText("Locked")).not.toBeNull();
      fireEvent.click(maya);

      expect(onOpenLocked).toHaveBeenCalledWith("maya");
      expect(onSelect).not.toHaveBeenCalled();
    });

    it(`offers Copilot and New teammate in the short-pane dropdown while there are no agents yet, and New teammate runs its action (${COMPACT_ISSUE})`, () => {
      const onNew = jest.fn();
      renderRoster({ agents: [], compact: true, emptyHero: null, newAgent: { onClick: onNew } });

      expect(screen.queryByRole("group")).toBeNull();
      openCompactPicker("Copilot");
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
        "CopilotStarts fresh every chat.",
        "New teammate",
      ]);
      fireEvent.click(screen.getByRole("menuitem", { name: "New teammate" }));

      expect(onNew).toHaveBeenCalledTimes(1);
    });

    it(`marks pinned agents with a pin and a locked New teammate with a lock in the short-pane dropdown (${COMPACT_ISSUE})`, () => {
      renderRoster({
        agents: [pinned(LEO, 1), COCO],
        compact: true,
        newAgent: { onClick: jest.fn(), locked: true },
      });

      openCompactPicker("Copilot");

      expect(
        within(screen.getByRole("menuitem", { name: /Leo/ })).queryByText("Pinned")
      ).not.toBeNull();
      expect(
        within(screen.getByRole("menuitem", { name: /Coco/ })).queryByText("Pinned")
      ).toBeNull();
      expect(
        within(screen.getByRole("menuitem", { name: /New teammate/ })).queryByText("Locked")
      ).not.toBeNull();
    });

    it("selects an agent picked from the More menu, which lists each agent's name and title", () => {
      const { onSelect } = renderRoster({ agents: SIX, width: 300 });

      openMoreMenu(3);
      const items = screen.getAllByRole("menuitem");
      expect(items.map((item) => item.textContent)).toEqual([
        "NoraNora's job",
        "KaiKai's job",
        "AdaAda's job",
      ]);
      fireEvent.click(items[1]);

      expect(onSelect).toHaveBeenCalledWith("kai");
    });

    it(`shows every agent greyed with a lock while locked, keeps Copilot selected and shown above the row, says why under the row, and opens a clicked agent's locked profile instead of picking it (${LOCKED_AGENTS_ISSUE})`, () => {
      const onOpenLocked = jest.fn();
      const { onSelect } = renderRoster({
        selectedSlug: "maya",
        locked: {
          onOpen: onOpenLocked,
          note: "Your teammates need a valid Supporter license to chat.",
        },
      });

      expect(rowNames()).toEqual([
        "Copilot",
        "Coco · Supporter preview",
        "Maya · Supporter preview",
        "Leo · Supporter preview",
      ]);
      const maya = screen.getByRole("button", { name: "Maya · Supporter preview" });
      expect(maya.querySelector("img")?.className).toContain("tw-grayscale");
      expect(maya.querySelector(".lucide-lock")).not.toBeNull();
      expect(screen.getByRole("button", { name: "Copilot", pressed: true })).not.toBeNull();
      expect(
        screen.getByText("Your teammates need a valid Supporter license to chat.")
      ).not.toBeNull();
      expect(pickedAgent().name).toBe("Copilot");

      fireEvent.click(maya);

      expect(onOpenLocked).toHaveBeenCalledWith("maya");
      expect(onSelect).not.toHaveBeenCalled();
    });

    it(`opens the locked profile of an agent picked from the More menu, which marks each agent locked (${LOCKED_AGENTS_ISSUE})`, () => {
      const onOpenLocked = jest.fn();
      const { onSelect } = renderRoster({
        agents: SIX,
        width: 300,
        locked: { onOpen: onOpenLocked, note: null },
      });

      openMoreMenu(3);
      const items = screen.getAllByRole("menuitem");
      expect(items.map((item) => within(item).queryByText("Locked"))).not.toContain(null);
      fireEvent.click(items[1]);

      expect(onOpenLocked).toHaveBeenCalledWith("kai");
      expect(onSelect).not.toHaveBeenCalled();
    });

    it(`greys only the agents whose model can't run on this device, with the lock, and opens such an agent's profile instead of picking it (${SETUP_ISSUE})`, () => {
      const onOpenProfile = jest.fn();
      const { onSelect } = renderRoster({ onOpenProfile, needsSetup: new Set(["leo"]) });

      expect(rowNames()).toEqual(["Copilot", "Coco", "Maya", "Leo · Needs setup"]);
      const leo = screen.getByRole("button", { name: "Leo · Needs setup" });
      expect(leo.querySelector("img")?.className).toContain("tw-grayscale");
      expect(leo.querySelector(".lucide-lock")).not.toBeNull();

      fireEvent.click(leo);
      fireEvent.click(screen.getByRole("button", { name: "Maya" }));

      expect(onOpenProfile).toHaveBeenCalledWith("leo");
      expect(onSelect.mock.calls).toEqual([["maya"]]);
    });

    it(`marks and opens the profile of a setup-locked agent from the More menu (${SETUP_ISSUE})`, () => {
      const onOpenProfile = jest.fn();
      const { onSelect } = renderRoster({
        agents: SIX,
        width: 300,
        onOpenProfile,
        needsSetup: new Set(["kai"]),
      });

      openMoreMenu(3);
      const items = screen.getAllByRole("menuitem");
      expect(items.map((item) => !!within(item).queryByText("Locked"))).toEqual([
        false,
        true,
        false,
      ]);
      fireEvent.click(items[1]);

      expect(onOpenProfile).toHaveBeenCalledWith("kai");
      expect(onSelect).not.toHaveBeenCalled();
    });
    it(`on the row layout shows only the teammates' faces and New, with no Copilot and no large face, and the picked teammate's title under the row (${HOME_ISSUE})`, () => {
      renderRoster({
        layout: "row",
        selectedSlug: "maya",
        newAgent: NEW_AGENT,
        onOpenProfile: jest.fn(),
      });

      expect(rowNames()).toEqual(["Coco", "Maya", "Leo", "New teammate"]);
      expect(screen.queryByRole("button", { name: "Copilot" })).toBeNull();
      expect(document.querySelector("img.tw-size-\\[88px\\]")).toBeNull();
      const row = screen.getByRole("group", { name: "Who do you want to talk to?" });
      expect(row.nextElementSibling?.nextElementSibling?.textContent).toBe(
        "Product critic. Pushes back on plans"
      );
    });

    it(`on the row layout marks the picked teammate with the hover fill behind its cell and no accent ring (${HOME_ISSUE})`, () => {
      renderRoster({ layout: "row", selectedSlug: "maya" });

      const maya = screen.getByRole("button", { name: "Maya", pressed: true });
      expect(maya.className).toContain("tw-bg-modifier-hover");
      expect(maya.querySelector("img")?.className).not.toContain("tw-outline");
      expect(
        screen
          .getByRole("button", { name: "Coco", pressed: false })
          .classList.contains("tw-bg-modifier-hover")
      ).toBe(false);
    });

    it(`on the row layout draws the design board's tiles: 58px cells 2px apart with 10px corners, 36px faces, names in regular 12px type even when picked, and the hover fill on hover (${HOME_ISSUE})`, () => {
      renderRoster({ layout: "row", selectedSlug: "maya", newAgent: NEW_AGENT });

      const row = screen.getByRole("group", { name: "Who do you want to talk to?" });
      expect(row.classList.contains("tw-gap-0.5")).toBe(true);
      const maya = screen.getByRole("button", { name: "Maya", pressed: true });
      const coco = screen.getByRole("button", { name: "Coco", pressed: false });
      for (const cell of [maya, coco]) {
        expect(cell.classList.contains("tw-w-[58px]")).toBe(true);
        expect(cell.classList.contains("tw-rounded-[10px]")).toBe(true);
        expect(cell.classList.contains("tw-pt-1.5")).toBe(true);
        expect(cell.classList.contains("tw-pb-[5px]")).toBe(true);
        expect(cell.classList.contains("tw-gap-[5px]")).toBe(true);
        expect(cell.classList.contains("tw-text-ui-smaller")).toBe(true);
        expect(cell.classList.contains("tw-font-normal")).toBe(true);
        expect(cell.classList.contains("hover:tw-bg-modifier-hover")).toBe(true);
        expect(cell.querySelector("img")?.classList.contains("tw-size-9")).toBe(true);
        expect(cell.lastElementChild?.className).not.toContain("tw-font-semibold");
      }
      const seat = screen.getByRole("button", { name: "New teammate" }).firstElementChild;
      expect(seat?.classList.contains("tw-size-9")).toBe(true);
      expect(seat?.classList.contains("tw-border-dashed")).toBe(true);
      expect(seat?.classList.contains("tw-border-[color:var(--text-faint)]")).toBe(true);
    });

    it(`on the row layout keeps 6px clear at each side and below the row, inside which the 363px row of a 375px pane fits four teammates, +N More and New, and the 288px row of a 300px pane fits two, as 58px cells 2px apart allow (${HOME_ISSUE})`, () => {
      const { unmount } = renderRoster({
        layout: "row",
        agents: TWELVE,
        selectedSlug: "coco",
        width: 363,
        newAgent: NEW_AGENT,
      });
      const area = screen.getByRole("group").parentElement;
      expect(area?.classList.contains("tw-px-1.5")).toBe(true);
      expect(area?.classList.contains("tw-pb-1.5")).toBe(true);
      expect(rowNames()).toEqual([
        "Coco",
        "Maya",
        "Leo",
        "Nora",
        "Show 8 more teammates",
        "New teammate",
      ]);
      unmount();

      renderRoster({
        layout: "row",
        agents: TWELVE,
        selectedSlug: "coco",
        width: 288,
        newAgent: NEW_AGENT,
      });
      expect(rowNames()).toEqual(["Coco", "Maya", "Show 10 more teammates", "New teammate"]);
    });

    it(`on the row layout sits the picked teammate's title right under the row as a 24px button with 6px corners in muted 13px type that fills on hover (${HOME_ISSUE})`, () => {
      renderRoster({ layout: "row", selectedSlug: "maya", onOpenProfile: jest.fn() });

      const title = screen.getByRole("button", { name: "Product critic. Pushes back on plans" });
      for (const name of [
        "tw-h-6",
        "tw-rounded-[6px]",
        "tw-px-1.5",
        "tw-gap-1",
        "tw-text-ui-small",
        "tw-text-muted",
        "hover:tw-bg-modifier-hover",
      ]) {
        expect(title.classList.contains(name)).toBe(true);
      }
      expect(title.classList.contains("tw-mt-1")).toBe(false);
    });

    it(`on the row layout names New, +N More and a locked face to screen readers through a hidden label, with no aria-label or title that Obsidian would show as a tooltip (${HOME_ISSUE})`, () => {
      renderRoster({
        layout: "row",
        agents: FIVE,
        selectedSlug: "coco",
        width: 300,
        newAgent: NEW_AGENT,
        needsSetup: new Set(["leo"]),
      });

      expect(rowNames()).toEqual([
        "Coco",
        "Maya",
        "Leo · Needs setup",
        "Show 2 more teammates",
        "New teammate",
      ]);
      for (const name of ["Leo · Needs setup", "Show 2 more teammates", "New teammate"]) {
        expect(screen.getByRole("button", { name })).not.toBeNull();
      }
      const row = screen.getByRole("group", { name: "Who do you want to talk to?" });
      for (const button of within(row).getAllByRole("button")) {
        expect(button.hasAttribute("aria-label")).toBe(false);
        expect(button.querySelector("[title]")).toBeNull();
      }
    });

    it(`on the row layout shows no tooltip when a face is focused, hovered or locked, since each face shows its name and the picked one's title sits under the row (${HOME_ISSUE})`, () => {
      renderRoster({ layout: "row", selectedSlug: "coco", needsSetup: new Set(["leo"]) });

      for (const name of ["Maya", "Leo · Needs setup"]) {
        const face = screen.getByRole("button", { name });
        fireEvent.focus(face);
        fireEvent.pointerMove(face, { pointerType: "mouse" });
      }

      expect(screen.queryByRole("tooltip")).toBeNull();
    });

    it(`on the row layout rings a keyboard-focused face, New, +N More and the title under the row in the accent color inside its edge, with no fill of its own, so focus never looks picked (${HOME_ISSUE})`, () => {
      renderRoster({
        layout: "row",
        agents: TWELVE,
        selectedSlug: "coco",
        width: 300,
        newAgent: NEW_AGENT,
        onOpenProfile: jest.fn(),
      });

      for (const name of [
        "Coco",
        "Maya",
        "Show 9 more teammates",
        "New teammate",
        "Keeps the whole vault in view",
      ]) {
        const button = screen.getByRole("button", { name });
        for (const focusClass of [
          "focus-visible:tw-outline-none",
          "focus-visible:tw-ring-2",
          "focus-visible:tw-ring-inset",
          "focus-visible:tw-ring-ring",
        ]) {
          expect(button.classList.contains(focusClass)).toBe(true);
        }
        expect(button.className).not.toMatch(/focus(-visible)?:tw-bg-/);
      }
    });

    it(`on the row layout picks a face chosen with Enter or Space and keeps focus on it (${HOME_ISSUE})`, () => {
      const { onSelect } = renderRoster({ layout: "row", selectedSlug: "coco" });
      const maya = screen.getByRole("button", { name: "Maya" });
      maya.focus();

      fireEvent.keyDown(maya, { key: "Enter" });
      fireEvent.keyDown(maya, { key: " " });

      expect(onSelect.mock.calls).toEqual([["maya"], ["maya"]]);
      expect(document.activeElement).toBe(maya);
      expect(screen.queryByRole("menu")).toBeNull();
    });

    it(`on the row layout returns focus to +N More once a teammate picked from it with the keyboard has moved into the row (${HOME_ISSUE})`, async () => {
      jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
      render(<StatefulRoster agents={TWELVE} layout="row" initialSlug="coco" />);
      const more = screen.getByRole("button", { name: "Show 8 more teammates" });
      more.focus();

      fireEvent.keyDown(more, { key: "Enter" });
      const ada = screen.getByRole("menuitem", { name: /Ada/ });
      ada.focus();
      fireEvent.keyDown(ada, { key: "Enter" });

      expect(screen.getByRole("button", { name: "Ada", pressed: true })).not.toBeNull();
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      expect(document.activeElement).toBe(more);
    });

    it(`on the row layout opens a face's Pin and Edit profile menu from the keyboard with the context-menu key, Shift+F10 or the down arrow, since macOS sends no context-menu event for a key (${HOME_ISSUE})`, () => {
      const { unmount } = renderRoster({
        layout: "row",
        selectedSlug: "coco",
        onOpenProfile: jest.fn(),
      });
      for (const key of [
        { key: "ContextMenu" },
        { key: "F10", shiftKey: true },
        { key: "ArrowDown" },
      ]) {
        const maya = screen.getByRole("button", { name: "Maya" });
        fireEvent.keyDown(maya, key);
        expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
          "Pin",
          "Edit profile",
        ]);
        fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
        expect(screen.queryByRole("menu")).toBeNull();
      }
      unmount();

      renderRoster({ layout: "row", locked: { onOpen: jest.fn(), note: null } });
      fireEvent.keyDown(screen.getByRole("button", { name: "Maya · Supporter preview" }), {
        key: "ContextMenu",
      });
      expect(screen.queryByRole("menu")).toBeNull();
    });

    it(`on the row layout opens the picked teammate's profile from its title under the row (${HOME_ISSUE})`, () => {
      const onOpenProfile = jest.fn();
      const { onSelect } = renderRoster({ layout: "row", selectedSlug: "maya", onOpenProfile });

      fireEvent.click(screen.getByRole("button", { name: "Product critic. Pushes back on plans" }));

      expect(onOpenProfile).toHaveBeenCalledWith("maya");
      expect(onSelect).not.toHaveBeenCalled();
    });

    it(`on the row layout shows the greeting it is given above Copilot, picked with the hover fill, and New while there are no teammates (${HOME_ISSUE})`, () => {
      renderRoster({
        layout: "row",
        agents: [],
        newAgent: NEW_AGENT,
        emptyHero: <h2>What can I do for you?</h2>,
      });

      expect(screen.getByRole("heading", { name: "What can I do for you?" })).not.toBeNull();
      expect(rowNames()).toEqual(["Copilot", "New teammate"]);
      const copilot = screen.getByRole("button", { name: "Copilot", pressed: true });
      expect(copilot.className).toContain("tw-bg-modifier-hover");
      expect(copilot.firstElementChild?.className).not.toContain("tw-outline");
    });

    it(`on the row layout draws the design board's larger tiles while there are no teammates: 68px cells and Copilot as a 40px rounded square tinted with the text color, with 8px under the row (${HOME_ISSUE})`, () => {
      renderRoster({ layout: "row", agents: [], newAgent: NEW_AGENT, emptyHero: null });

      expect(screen.getByRole("group").parentElement?.classList.contains("tw-pb-2")).toBe(true);

      const copilot = screen.getByRole("button", { name: "Copilot", pressed: true });
      expect(copilot.classList.contains("tw-w-[68px]")).toBe(true);
      expect(copilot.classList.contains("tw-pt-2")).toBe(true);
      expect(copilot.classList.contains("tw-gap-[7px]")).toBe(true);
      const tileFace = copilot.firstElementChild;
      expect(tileFace?.classList.contains("tw-size-10")).toBe(true);
      expect(tileFace?.classList.contains("tw-rounded-[10px]")).toBe(true);
      expect(
        tileFace?.classList.contains("tw-bg-[color-mix(in_srgb,var(--text-normal)_7%,transparent)]")
      ).toBe(true);
      expect(
        screen
          .getByRole("button", { name: "New teammate" })
          .firstElementChild?.classList.contains("tw-size-10")
      ).toBe(true);
    });

    it(`on the large row layout draws the 68px tiles with 40px faces for teammates too, with 6px above the row and 16px down to the picked teammate's title, as the home does once every chat is archived (${ARCHIVED_ISSUE})`, () => {
      renderRoster({
        layout: "large-row",
        selectedSlug: "maya",
        newAgent: NEW_AGENT,
        onOpenProfile: jest.fn(),
      });

      const maya = screen.getByRole("button", { name: "Maya", pressed: true });
      expect(maya.classList.contains("tw-w-[68px]")).toBe(true);
      expect(maya.querySelector("img")?.classList.contains("tw-size-10")).toBe(true);
      expect(
        screen
          .getByRole("button", { name: "New teammate" })
          .firstElementChild?.classList.contains("tw-size-10")
      ).toBe(true);
      const area = screen.getByRole("group").parentElement;
      expect(area?.classList.contains("tw-pt-1.5")).toBe(true);
      expect(area?.classList.contains("tw-gap-4")).toBe(true);
      expect(area?.classList.contains("tw-pb-1.5")).toBe(false);
      expect(
        screen.getByRole("button", { name: "Product critic. Pushes back on plans" })
      ).toBeTruthy();
    });

    it(`on the row layout draws the regular 58px tiles, with 6px clear at each side and below the row, once chats are listed under it, even with no teammates (https://github.com/Brevilabs/obsidian-copilot-private/issues/1134)`, () => {
      renderRoster({
        layout: "row",
        agents: [],
        newAgent: NEW_AGENT,
        emptyHero: null,
        chatsListed: true,
      });

      const area = screen.getByRole("group").parentElement;
      expect(area?.classList.contains("tw-px-1.5")).toBe(true);
      expect(area?.classList.contains("tw-pb-1.5")).toBe(true);
      const copilot = screen.getByRole("button", { name: "Copilot", pressed: true });
      expect(copilot.classList.contains("tw-w-[58px]")).toBe(true);
      expect(copilot.firstElementChild?.classList.contains("tw-size-9")).toBe(true);
    });

    it(`on the row layout fits one more teammate in place of Copilot before moving the rest into +N More (${HOME_ISSUE})`, () => {
      renderRoster({
        layout: "row",
        agents: TWELVE,
        selectedSlug: "coco",
        width: 300,
        newAgent: NEW_AGENT,
      });

      expect(rowNames()).toEqual(["Coco", "Maya", "Leo", "Show 9 more teammates", "New teammate"]);
      openMoreMenu(9);
      expect(screen.getAllByRole("menuitem")).toHaveLength(9);
    });

    it(`on the row layout draws a divider only between pinned and other teammates (${HOME_ISSUE})`, () => {
      const { unmount } = renderRoster({ layout: "row", selectedSlug: "coco" });
      expect(rowLayout()).toEqual(["Coco", "Maya", "Leo"]);
      unmount();

      renderRoster({ layout: "row", selectedSlug: "coco", agents: [pinned(LEO, 1), COCO, MAYA] });
      expect(rowLayout()).toEqual(["Leo", "|", "Coco", "Maya"]);
    });

    it(`on the row layout brings Copilot back to the row, picked, when no teammate can be picked because every teammate needs setup (${HOME_ISSUE})`, () => {
      renderRoster({ layout: "row", needsSetup: new Set(["coco", "maya", "leo"]) });

      expect(rowLayout()).toEqual([
        "Copilot",
        "|",
        "Coco · Needs setup",
        "Maya · Needs setup",
        "Leo · Needs setup",
      ]);
      expect(screen.getByRole("button", { name: "Copilot", pressed: true }).className).toContain(
        "tw-bg-modifier-hover"
      );
    });

    it(`on the row layout opens Pin and Edit profile when a face is right-clicked (${HOME_ISSUE})`, () => {
      const onOpenProfile = jest.fn();
      const { onTogglePin } = renderRoster({ layout: "row", selectedSlug: "coco", onOpenProfile });
      const maya = screen.getByRole("button", { name: "Maya" });

      fireEvent.contextMenu(maya);
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
        "Pin",
        "Edit profile",
      ]);
      fireEvent.click(screen.getByRole("menuitem", { name: "Pin" }));

      expect(onTogglePin).toHaveBeenCalledWith(MAYA);
    });

    it(`on the row layout opens a face's menu at the pointer on a right-click, and under the face from the keyboard (${DEFAULT_ISSUE})`, () => {
      renderRoster({ layout: "row", selectedSlug: "coco", onOpenProfile: jest.fn() });
      const maya = screen.getByRole("button", { name: "Maya" });

      fireEvent.contextMenu(maya, { clientX: 30, clientY: 20 });
      expect(screen.getByRole("menu").getAttribute("data-align")).toBe("start");
      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
      maya.focus();
      fireEvent.keyDown(maya, { key: "F10", shiftKey: true });

      expect(screen.getByRole("menu").getAttribute("data-align")).toBe("center");
    });

    it(`on the row layout keeps a face's menu and the More menu open when the chat input takes the focus as Copilot Chat becomes the active pane (${DEFAULT_ISSUE})`, () => {
      renderRoster({
        agents: TWELVE,
        layout: "row",
        selectedSlug: "coco",
        onOpenProfile: jest.fn(),
      });
      const input = document.body.appendChild(document.createElement("input"));

      fireEvent.contextMenu(screen.getByRole("button", { name: "Coco" }));
      act(() => input.focus());
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
        "Pin",
        "Edit profile",
      ]);
      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
      fireEvent.pointerDown(screen.getByRole("button", { name: /^Show \d+ more teammates$/ }), {
        button: 0,
        ctrlKey: false,
      });
      act(() => input.focus());

      expect(screen.getByRole("menu")).toBeTruthy();
      input.remove();
    });

    it(`offers Set as default between Pin and Edit profile on every face but the default teammate's, in a menu with Obsidian's menu shadow, and sets the chosen teammate as the default (${DEFAULT_ISSUE})`, () => {
      const onSet = jest.fn();
      renderRoster({
        layout: "row",
        selectedSlug: "coco",
        onOpenProfile: jest.fn(),
        defaultTeammate: { slug: "coco", onSet },
      });

      fireEvent.contextMenu(screen.getByRole("button", { name: "Coco" }));
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
        "Pin",
        "Edit profile",
      ]);
      expect(screen.getByRole("menu").className).toContain("tw-shadow-[shadow:var(--menu-shadow)]");
      expect(screen.getByRole("menu").className).not.toContain("tw-shadow-md");
      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
      fireEvent.contextMenu(screen.getByRole("button", { name: "Maya" }));
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
        "Pin",
        "Set as default",
        "Edit profile",
      ]);
      expect(
        screen.getByRole("menuitem", { name: "Edit profile" }).querySelector("svg")?.classList
      ).toContain("lucide-square-pen");
      fireEvent.click(screen.getByRole("menuitem", { name: "Set as default" }));

      expect(onSet).toHaveBeenCalledWith("maya");
    });

    it(`opens a face's menu from the keyboard, where Enter on Set as default sets the teammate as the default and closes the menu (${DEFAULT_ISSUE})`, () => {
      const onSet = jest.fn();
      renderRoster({
        layout: "row",
        selectedSlug: "coco",
        onOpenProfile: jest.fn(),
        defaultTeammate: { slug: "coco", onSet },
      });
      const maya = screen.getByRole("button", { name: "Maya" });

      maya.focus();
      fireEvent.keyDown(maya, { key: "ArrowDown" });
      expect(document.activeElement?.textContent).toBe("Pin");
      const setAsDefault = screen.getByRole("menuitem", { name: "Set as default" });
      setAsDefault.focus();
      fireEvent.keyDown(setAsDefault, { key: "Enter" });

      expect(onSet).toHaveBeenCalledWith("maya");
      expect(screen.queryByRole("menu")).toBeNull();
    });

    it(`on the row layout greys a teammate that cannot chat, with its lock, opens its profile when clicked, and adds no line under the row (${HOME_ISSUE})`, () => {
      const onOpenProfile = jest.fn();
      const { onSelect } = renderRoster({
        layout: "row",
        selectedSlug: "coco",
        onOpenProfile,
        needsSetup: new Set(["leo"]),
      });
      const leo = screen.getByRole("button", { name: "Leo · Needs setup" });
      expect(leo.querySelector("img")?.className).toContain("tw-grayscale");

      fireEvent.click(leo);

      expect(onOpenProfile).toHaveBeenCalledWith("leo");
      expect(onSelect).not.toHaveBeenCalled();
      const row = screen.getByRole("group", { name: "Who do you want to talk to?" });
      const underRow = Array.from(row.parentElement?.children ?? []).filter((el) => el !== row);
      expect(underRow.map((el) => el.textContent).join("")).not.toContain("Needs setup");
    });

    it(`on the row layout says nothing under the row while teammates are locked by the license, keeps Copilot picked in the row, and opens a face's locked profile (${HOME_ISSUE})`, () => {
      const onOpenLocked = jest.fn();
      renderRoster({
        layout: "row",
        selectedSlug: "maya",
        locked: { onOpen: onOpenLocked, note: "Your teammates need a valid Supporter license." },
      });

      expect(screen.queryByText("Your teammates need a valid Supporter license.")).toBeNull();
      expect(screen.getByRole("button", { pressed: true }).textContent).toBe("Copilot");
      fireEvent.click(screen.getByRole("button", { name: "Maya · Supporter preview" }));
      expect(onOpenLocked).toHaveBeenCalledWith("maya");
    });
  });

  describe("NewAgentButton()", () => {
    it("shows a New cell named New teammate that opens the create dialog when clicked", () => {
      const onClick = jest.fn();
      render(<NewAgentButton onClick={onClick} />);

      const button = screen.getByRole("button", { name: "New teammate" });
      expect(button.textContent).toBe("New");
      fireEvent.click(button);

      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it(`shows a lock on + and names it, for its hover, as a Supporter preview when locked (${LOCKED_ISSUE})`, () => {
      const onClick = jest.fn();
      render(<NewAgentButton locked onClick={onClick} />);

      const button = screen.getByRole("button", { name: "New teammate · Supporter preview" });
      expect(button.textContent).toBe("New");
      expect(button.querySelector(".lucide-lock")).not.toBeNull();
      fireEvent.click(button);
      expect(onClick).toHaveBeenCalledTimes(1);
    });
  });
});
