import {
  CopilotHomeRelevantNotes,
  RelevantNotesListButton,
} from "@/agentMode/ui/home/CopilotHomeRelevantNotes";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import { RELEVANT_NOTES_VIEWTYPE } from "@/constants";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { type App, TFile } from "obsidian";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1139";
const PRICING_PAGE = Object.assign(new TFile(), {
  path: "Launch/Pricing page.md",
  basename: "Pricing page",
});

jest.mock("@/components/chat-components/RelevantNotes", () => ({
  RelevantNotes: ({ onAddToChat }: { onAddToChat: (note: TFile) => void }) => (
    <div>
      <span>Relevant to Launch plan</span>
      <span>Pricing page</span>
      <button type="button" onClick={() => onAddToChat(PRICING_PAGE)}>
        Add to chat
      </button>
    </div>
  ),
}));

function workspaceWithPane(shown: boolean) {
  const listeners = new Map<string, () => void>();
  const leaf = { view: { containerEl: { isShown: () => shown } } };
  const app = {
    workspace: {
      getLeavesOfType: (viewType: string) => (viewType === RELEVANT_NOTES_VIEWTYPE ? [leaf] : []),
      on: (name: string, callback: () => void) => {
        listeners.set(name, callback);
        return { name };
      },
      offref: () => {},
    },
  } as unknown as App;
  return {
    app,
    setPaneShown: (next: boolean) => {
      shown = next;
      act(() => listeners.get("layout-change")?.());
    },
  };
}

function renderListButton() {
  const onOpenPane = jest.fn();
  render(
    <div>
      <RelevantNotesListButton onOpenPane={onOpenPane} container={null}>
        <span>Pricing page</span>
      </RelevantNotesListButton>
      <button type="button">Copilot settings</button>
      <div data-testid="home" />
    </div>
  );
  return { onOpenPane, button: screen.getByRole("button", { name: "Relevant notes" }) };
}

describe("CopilotHomeRelevantNotes", () => {
  beforeAll(installRadixMenuPolyfills);
  afterEach(() => jest.useRealTimers());

  describe("RelevantNotesListButton()", () => {
    it(`shows an icon-only Relevant notes button that opens the list over the home with Open in separate pane at its end (${ISSUE})`, async () => {
      const { button } = renderListButton();

      expect(button.textContent).toBe("");
      expect(button.querySelector("svg.lucide-waypoints")).not.toBeNull();
      expect(screen.queryByText("Pricing page")).toBeNull();

      await act(async () => fireEvent.click(button));

      const list = screen.getByRole("dialog");
      expect(list.textContent).toBe("Pricing pageOpen in separate pane");
      expect(button.getAttribute("aria-expanded")).toBe("true");
    });

    it(`opens the list from the bottom of the header it sits in, 9px under its button, and draws it in the home's root rather than in the header, whose container query would shift it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1146)`, async () => {
      const home = document.createElement("div");
      document.body.append(home);
      render(
        <div data-testid="header">
          <RelevantNotesListButton onOpenPane={jest.fn()} container={home}>
            <span>Pricing page</span>
          </RelevantNotesListButton>
        </div>
      );

      await act(async () =>
        fireEvent.click(screen.getByRole("button", { name: "Relevant notes" }))
      );

      const list = screen.getByRole("dialog");
      expect(home.contains(list)).toBe(true);
      const anchor = screen.getByTestId("header").querySelector(".tw-absolute")!;
      expect(anchor.className).toContain("tw-top-full");
      home.remove();
    });

    it(`puts focus on the opened list itself, so no control in it shows a focus ring until the user moves to it (${ISSUE})`, async () => {
      const { button } = renderListButton();

      await act(async () => fireEvent.click(button));

      expect(document.activeElement).toBe(screen.getByRole("dialog"));
    });

    it(`marks the button and the whole list as Relevant Notes controls, so pressing them keeps the list on the active note instead of switching it to the chat's context (${ISSUE})`, async () => {
      const { button } = renderListButton();

      await act(async () => fireEvent.click(button));

      expect(button.closest("[data-relevant-notes]")).not.toBeNull();
      expect(
        screen
          .getByRole("button", { name: "Open in separate pane" })
          .closest("[data-relevant-notes]")
      ).not.toBeNull();
    });

    it("opens the Relevant Notes pane and closes the list from Open in separate pane", () => {
      const { button, onOpenPane } = renderListButton();
      fireEvent.click(button);

      fireEvent.click(screen.getByRole("button", { name: "Open in separate pane" }));

      expect(onOpenPane).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it(`leaves focus where Open in separate pane's caller puts it, not on the button the pane is about to hide (${ISSUE})`, () => {
      jest.useFakeTimers();
      const { button, onOpenPane } = renderListButton();
      const settings = screen.getByRole("button", { name: "Copilot settings" });
      onOpenPane.mockImplementation(() => settings.focus());
      fireEvent.click(button);

      fireEvent.click(screen.getByRole("button", { name: "Open in separate pane" }));
      act(() => jest.runOnlyPendingTimers());

      expect(document.activeElement).toBe(settings);
    });

    it("closes the list on Escape and puts focus back on the button", () => {
      jest.useFakeTimers();
      const { button } = renderListButton();
      fireEvent.click(button);

      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
      act(() => jest.runOnlyPendingTimers());

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(button);
    });

    it(`closes the list on Escape without the key reaching the chat input that a click left the cursor in (${ISSUE})`, () => {
      jest.useFakeTimers();
      const onInputKeyDown = jest.fn();
      render(<input aria-label="Chat input" onKeyDown={onInputKeyDown} />);
      const { button } = renderListButton();
      fireEvent.click(button);
      const input = screen.getByRole("textbox", { name: "Chat input" });
      act(() => input.focus());

      fireEvent.keyDown(input, { key: "Escape" });
      act(() => jest.runOnlyPendingTimers());

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(onInputKeyDown).not.toHaveBeenCalled();
    });

    it("closes the list on a click outside it", () => {
      jest.useFakeTimers();
      const { button } = renderListButton();
      fireEvent.click(button);
      act(() => jest.runOnlyPendingTimers());

      fireEvent.pointerDown(screen.getByTestId("home"));

      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it(`keeps the list open when focus moves outside it without a click, as when a click makes Copilot Chat the active pane (${ISSUE})`, async () => {
      const { button } = renderListButton();
      await act(async () => fireEvent.click(button));

      act(() => screen.getByRole("button", { name: "Copilot settings" }).focus());

      expect(screen.getByRole("dialog")).toBeTruthy();
    });
  });

  describe("CopilotHomeRelevantNotes()", () => {
    it("lists the notes related to the active note and adds a note to the chat from the list", async () => {
      const onAddToChat = jest.fn();
      render(
        <CopilotHomeRelevantNotes
          app={workspaceWithPane(false).app}
          onOpenPane={() => {}}
          container={null}
          onAddToChat={onAddToChat}
        />
      );

      await act(async () =>
        fireEvent.click(screen.getByRole("button", { name: "Relevant notes" }))
      );
      expect(screen.getByText("Relevant to Launch plan")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Add to chat" }));

      expect(onAddToChat).toHaveBeenCalledWith(PRICING_PAGE);
    });

    it(`hides the button while the Relevant Notes pane is open and shows it again once the pane closes (${ISSUE})`, () => {
      const workspace = workspaceWithPane(true);
      render(
        <CopilotHomeRelevantNotes
          app={workspace.app}
          onOpenPane={() => {}}
          container={null}
          onAddToChat={() => {}}
        />
      );

      expect(screen.queryByRole("button", { name: "Relevant notes" })).toBeNull();

      workspace.setPaneShown(false);

      expect(screen.getByRole("button", { name: "Relevant notes" })).toBeTruthy();
    });
  });
});
