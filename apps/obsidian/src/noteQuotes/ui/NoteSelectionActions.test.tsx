import { NoteSelectionActions } from "@/noteQuotes/ui/NoteSelectionActions";
import { render, screen } from "@testing-library/react";
import React from "react";

describe("NoteSelectionActions", () => {
  describe("NoteSelectionActions()", () => {
    it("leads with the Copilot logo, set apart from the actions, so the toolbar reads as Copilot's among other plugins' popovers", () => {
      const { container } = render(
        <NoteSelectionActions onAdd={jest.fn()} onQuickAsk={jest.fn()} />
      );

      const logo = container.querySelector("svg");
      expect(logo?.closest("button")).toBeNull();
      expect(
        logo!.compareDocumentPosition(screen.getByRole("button", { name: "Add to chat" })) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });
  });
});
