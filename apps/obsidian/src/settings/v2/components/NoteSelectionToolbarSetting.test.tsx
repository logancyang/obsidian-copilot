import { NoteSelectionToolbarSetting } from "@/settings/v2/components/NoteSelectionToolbarSetting";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

describe("NoteSelectionToolbarSetting", () => {
  describe("NoteSelectionToolbarSetting()", () => {
    it("shows the switch in its saved state and says where Add to chat appears", () => {
      render(<NoteSelectionToolbarSetting checked={false} onCheckedChange={jest.fn()} />);

      expect(screen.getByText("Note selection toolbar")).toBeTruthy();
      expect(screen.getByText(/when you select text in a note/)).toBeTruthy();
      expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
    });

    it("reports the flipped value when the switch is clicked", () => {
      const onCheckedChange = jest.fn();
      render(<NoteSelectionToolbarSetting checked onCheckedChange={onCheckedChange} />);

      fireEvent.click(screen.getByRole("switch"));

      expect(onCheckedChange).toHaveBeenCalledWith(false);
    });
  });
});
