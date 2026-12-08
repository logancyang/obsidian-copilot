import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import { ProjectMenu } from "@/projects/ui/ProjectMenu";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1103";

beforeAll(installRadixMenuPolyfills);

function openMenu(props: Partial<React.ComponentProps<typeof ProjectMenu>> = {}) {
  const handlers = {
    onOpenSettings: jest.fn(),
    onRevealFolder: jest.fn(),
    onOpenInfo: jest.fn(),
  };
  render(<ProjectMenu projectName="Research" changedFileCount={0} {...handlers} {...props} />);
  fireEvent.pointerDown(screen.getByRole("button", { name: "Research options" }), {
    button: 0,
    ctrlKey: false,
  });
  return handlers;
}

function itemTexts(): (string | null)[] {
  return screen.getAllByRole("menuitem").map((item) => item.textContent);
}

describe("ProjectMenu", () => {
  describe("ProjectMenu()", () => {
    it(`lists Project info, Project settings and Reveal in vault in a chat (${ISSUE})`, () => {
      openMenu();

      expect(itemTexts()).toEqual(["Project info", "Project settings", "Reveal in vault"]);
    });

    it(`shows how many files the chat changed beside Project info (${ISSUE})`, () => {
      openMenu({ changedFileCount: 3 });

      expect(itemTexts()[0]).toBe("Project info3 changed");
    });

    it(`leaves out Project info when there is no chat to show it for (${ISSUE})`, () => {
      openMenu({ onOpenInfo: undefined });

      expect(itemTexts()).toEqual(["Project settings", "Reveal in vault"]);
    });

    it("opens project settings and reveals the project folder from their items", () => {
      const { onOpenSettings, onRevealFolder } = openMenu();

      fireEvent.click(screen.getByRole("menuitem", { name: "Project settings" }));
      fireEvent.pointerDown(screen.getByRole("button", { name: "Research options" }), {
        button: 0,
        ctrlKey: false,
      });
      fireEvent.click(screen.getByRole("menuitem", { name: "Reveal in vault" }));

      expect(onOpenSettings).toHaveBeenCalledTimes(1);
      expect(onRevealFolder).toHaveBeenCalledTimes(1);
    });

    it(`opens Project info only after the menu has closed, so the returning focus cannot dismiss it (${ISSUE})`, async () => {
      const { onOpenInfo } = openMenu();

      fireEvent.click(screen.getByRole("menuitem", { name: /Project info/ }));

      expect(screen.queryByRole("menu")).toBeNull();
      await waitFor(() => expect(onOpenInfo).toHaveBeenCalledTimes(1));
    });
  });
});
