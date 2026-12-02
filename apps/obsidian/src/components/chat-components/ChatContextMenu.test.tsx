import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { TFile } from "obsidian";

jest.mock("obsidian", () => ({
  TFile: class {},
  TFolder: class {},
  Platform: { isDesktopApp: true },
}));

/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */
jest.mock("@/context", () => ({
  useApp: () => ({}),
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
    it("reports which chat quote badge was clicked, with its element, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1091", () => {
      const onSelectedTextClick = jest.fn();
      render(
        <ChatContextMenu
          {...baseProps}
          selectedTextContexts={[{ id: "quote", sourceType: "chat", content: "Use Postgres" }]}
          onSelectedTextClick={onSelectedTextClick}
          isAgentMode
          hideAddContextButton
        />
      );
      const badge = screen.getByText("Use Postgres").closest<HTMLElement>(".tw-group\\/badge")!;

      fireEvent.click(screen.getByText("Use Postgres"));

      expect(onSelectedTextClick).toHaveBeenCalledWith("quote", badge);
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
  });
});
