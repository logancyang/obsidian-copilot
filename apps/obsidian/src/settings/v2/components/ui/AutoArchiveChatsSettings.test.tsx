import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { AutoArchiveChatsSettings } from "./AutoArchiveChatsSettings";

const ISSUE_1135 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";

describe("AutoArchiveChatsSettings", () => {
  describe("AutoArchiveChatsSettings()", () => {
    it(`shows Auto-archive chats with what it does and, while on, the duration from 24 hours to 7 days (${ISSUE_1135})`, () => {
      render(
        <AutoArchiveChatsSettings
          enabled
          onEnabledChange={() => undefined}
          hours={48}
          onHoursChange={() => undefined}
        />
      );

      expect(screen.getByText("Auto-archive chats")).toBeTruthy();
      expect(
        screen.getByText(
          "Chats with no reply for a while move out of the list on the Copilot home. Pin or bookmark a chat to keep it."
        )
      ).toBeTruthy();
      expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
      expect(screen.getByText("Archive after")).toBeTruthy();
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
        "24 hours",
        "48 hours",
        "3 days",
        "5 days",
        "7 days",
      ]);
      expect(screen.getByDisplayValue("48 hours")).toBeTruthy();
    });

    it(`hides the duration while Auto-archive chats is off (${ISSUE_1135})`, () => {
      render(
        <AutoArchiveChatsSettings
          enabled={false}
          onEnabledChange={() => undefined}
          hours={48}
          onHoursChange={() => undefined}
        />
      );

      expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
      expect(screen.queryByText("Archive after")).toBeNull();
    });

    it(`reports the switch and a picked duration, in hours, to its host (${ISSUE_1135})`, () => {
      const onEnabledChange = jest.fn();
      const onHoursChange = jest.fn();
      render(
        <AutoArchiveChatsSettings
          enabled
          onEnabledChange={onEnabledChange}
          hours={48}
          onHoursChange={onHoursChange}
        />
      );

      fireEvent.click(screen.getByRole("switch"));
      fireEvent.change(screen.getByDisplayValue("48 hours"), { target: { value: "168" } });

      expect(onEnabledChange).toHaveBeenCalledWith(false);
      expect(onHoursChange).toHaveBeenCalledWith(168);
    });
  });
});
