import { NoteSelectionActions } from "@/noteQuotes/ui/NoteSelectionActions";
import { fireEvent, render, screen } from "@testing-library/react";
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

    it("offers Add to chat and Quick Ask, each running its own action", () => {
      const onAdd = jest.fn();
      const onQuickAsk = jest.fn();
      render(<NoteSelectionActions onAdd={onAdd} onQuickAsk={onQuickAsk} />);

      expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
        "Add to chat",
        "Quick Ask",
      ]);
      fireEvent.click(screen.getByRole("button", { name: "Add to chat" }));
      expect(onAdd).toHaveBeenCalledTimes(1);
      expect(onQuickAsk).not.toHaveBeenCalled();
    });
  });
});
