import { FlagChatsWaitingOnYouSetting } from "@/settings/v2/components/FlagChatsWaitingOnYouSetting";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

describe("FlagChatsWaitingOnYouSetting", () => {
  describe("FlagChatsWaitingOnYouSetting()", () => {
    it("shows the AI chat status switch tagged Plus required in its saved state, and reports the flipped value when clicked", () => {
      const onCheckedChange = jest.fn();
      render(
        <FlagChatsWaitingOnYouSetting checked disabled={false} onCheckedChange={onCheckedChange} />
      );

      expect(screen.getByText("AI chat status")).toBeTruthy();
      expect(screen.getByText("Plus required")).toBeTruthy();
      expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
      fireEvent.click(screen.getByRole("switch"));

      expect(onCheckedChange).toHaveBeenCalledWith(false);
    });

    it("ignores clicks while unavailable", () => {
      const onCheckedChange = jest.fn();
      render(
        <FlagChatsWaitingOnYouSetting checked={false} disabled onCheckedChange={onCheckedChange} />
      );

      fireEvent.click(screen.getByRole("switch"));

      expect(screen.getByRole("switch").getAttribute("aria-disabled")).toBe("true");
      expect(onCheckedChange).not.toHaveBeenCalled();
    });
  });
});
