import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { TFile } from "obsidian";

jest.mock("obsidian", () => ({
  TFile: class {},
  TFolder: class {},
  Platform: { isDesktopApp: true },
}));

/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
const mockVault = new Map<string, unknown>();
jest.mock("@/context", () => ({
  useApp: () => ({
    vault: { getAbstractFileByPath: (path: string) => mockVault.get(path) ?? null },
  }),
}));
const mockOpenFileInTab = jest.fn((_app: unknown, _file: unknown) => Promise.resolve());
jest.mock("@/utils/openVaultPath", () => ({
  openFileInTab: (app: unknown, file: unknown) => mockOpenFileInTab(app, file),
}));

/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix */

jest.mock("@/utils/desktopRuntime", () => ({
  isDesktopRuntime: () => true,
}));

jest.mock("@/utils", () => ({
  getDomainFromUrl: (url: string) => new URL(url).hostname,
}));

jest.mock("./AtMentionTypeahead", () => ({
  AtMentionTypeahead: () => null,
}));

import { ChatContextMenu } from "./ChatContextMenu";

const baseProps = {
  includeActiveNote: false,
  currentActiveFile: null,
  includeActiveWebTab: false,
  activeWebTab: null,
  contextNotes: [] as TFile[],
  contextUrls: [] as string[],
  contextFolders: [] as string[],
  contextWebTabs: [],
  onRemoveContext: jest.fn(),
  showProgressCard: jest.fn(),
  onTypeaheadSelect: jest.fn(),
};

describe("ChatContextMenu", () => {
  describe("ChatContextMenu()", () => {
    it("renders nothing in Agent Mode when there are no context badges", () => {
      const { container } = render(
        <ChatContextMenu {...baseProps} isAgentMode hideAddContextButton />
      );
      expect(container.childElementCount).toBe(0);
    });

    it("keeps the row with its badges in Agent Mode once context exists", () => {
      const note = Object.assign(new TFile(), {
        path: "Note.md",
        basename: "Note",
        extension: "md",
      });
      const { container } = render(
        <ChatContextMenu {...baseProps} contextNotes={[note]} isAgentMode hideAddContextButton />
      );
      expect(container.childElementCount).toBeGreaterThan(0);
      expect(screen.getByText("Note")).toBeTruthy();
    });

    it("keeps the empty row in legacy Chat — the '@ Add context' entry lives here", () => {
      render(<ChatContextMenu {...baseProps} />);
      expect(screen.getByText("Add context")).toBeTruthy();
    });
    it.each([
      { label: "only the active note", includeActiveNote: true, includeSelection: false },
      { label: "only the selection", includeActiveNote: false, includeSelection: true },
    ])(
      "renders $label independently - https://github.com/Brevilabs/obsidian-copilot-private/issues/465",
      ({ includeActiveNote, includeSelection }) => {
        const note = Object.assign(new TFile(), {
          path: "Note.md",
          basename: "Note",
          extension: "md",
        });
        render(
          <ChatContextMenu
            {...baseProps}
            currentActiveFile={note}
            includeActiveNote={includeActiveNote}
            selectedTextContexts={
              includeSelection
                ? [
                    {
                      id: "excerpt",
                      sourceType: "note",
                      content: "Selected passage",
                      notePath: note.path,
                      noteTitle: note.basename,
                      startLine: 2,
                      endLine: 3,
                    },
                  ]
                : []
            }
          />
        );
        expect(Boolean(screen.queryByText("Current"))).toBe(includeActiveNote);
        expect(Boolean(screen.queryByText("L2-3"))).toBe(includeSelection);
      }
    );
    it("shows the active web tab beside a web selection - https://github.com/Brevilabs/obsidian-copilot-private/issues/667", () => {
      render(
        <ChatContextMenu
          {...baseProps}
          includeActiveWebTab
          activeWebTab={{
            url: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
            title: "Me at the zoo",
          }}
          selectedTextContexts={[
            {
              id: "video-excerpt",
              sourceType: "web",
              title: "Video description",
              url: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
              content: "really really long trunks",
            },
          ]}
          isAgentMode
          hideAddContextButton
        />
      );
      expect(screen.getByText("Me at the zoo")).toBeTruthy();
      expect(screen.getByText("really really long trunks")).toBeTruthy();
    });
    it.each(["Note.md", "Other note.md"])(
      "keeps the active note beside a selection from %s - https://github.com/Brevilabs/obsidian-copilot-private/issues/465",
      (notePath) => {
        const note = Object.assign(new TFile(), {
          path: "Note.md",
          basename: "Note",
          extension: "md",
        });
        const selection = {
          id: "excerpt",
          sourceType: "note" as const,
          content: "Selected passage",
          notePath,
          noteTitle: "Selected note",
          startLine: 2,
          endLine: 3,
        };
        const onRemoveContext = jest.fn();
        const props = {
          ...baseProps,
          currentActiveFile: note,
          includeActiveNote: true,
          selectedTextContexts: [selection],
          onRemoveContext,
        };
        const { rerender } = render(
          <ChatContextMenu {...props} isAgentMode hideAddContextButton />
        );
        expect(screen.getByText("Current")).toBeTruthy();
        expect(screen.getByText("L2-3")).toBeTruthy();

        fireEvent.keyDown(screen.getByText("Current").parentElement!, { key: "Enter" });
        expect(onRemoveContext).toHaveBeenLastCalledWith("activeNote", "");
        rerender(
          <ChatContextMenu {...props} includeActiveNote={false} isAgentMode hideAddContextButton />
        );
        expect(screen.queryByText("Current")).toBeNull();
        expect(screen.getByText("L2-3")).toBeTruthy();

        rerender(<ChatContextMenu {...props} isAgentMode hideAddContextButton />);
        fireEvent.keyDown(screen.getByText("L2-3").parentElement!, { key: "Enter" });
        expect(onRemoveContext).toHaveBeenLastCalledWith("selectedText", "excerpt");
        rerender(
          <ChatContextMenu {...props} selectedTextContexts={[]} isAgentMode hideAddContextButton />
        );
        expect(screen.getByText("Current")).toBeTruthy();
        expect(screen.queryByText("L2-3")).toBeNull();
      }
    );

    it("opens the vault file at a note badge's path when the badge is clicked, and nothing for a path the vault no longer holds (https://github.com/Brevilabs/obsidian-copilot-private/issues/1008)", () => {
      const plan = Object.assign(new TFile(), { path: "Notes/Plan.md", basename: "Plan" });
      mockVault.set(plan.path, plan);
      render(
        <ChatContextMenu
          {...baseProps}
          contextNotes={[
            { path: "Notes/Plan.md", basename: "Plan" },
            { path: "Notes/Gone.md", basename: "Gone" },
          ]}
        />
      );

      fireEvent.click(screen.getByText("Gone"));
      fireEvent.click(screen.getByText("Plan"));

      expect(mockOpenFileInTab).toHaveBeenCalledTimes(1);
      expect(mockOpenFileInTab.mock.calls[0][1]).toBe(plan);
    });
  });
});
