import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { InactiveLicenseCard } from "./InactiveLicenseCard";

const ISSUE_1200 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1200";

describe("InactiveLicenseCard", () => {
  describe("InactiveLicenseCard()", () => {
    it(`says the key is inactive and offers another key, renewing and removing (${ISSUE_1200})`, () => {
      const actions = { onEnterKey: jest.fn(), onRenew: jest.fn(), onRemove: jest.fn() };
      render(<InactiveLicenseCard {...actions} />);

      expect(screen.getByText("Inactive")).toBeTruthy();
      expect(
        screen.getByText(
          "Your Copilot Plus key isn't active, so paid features are off. Your free capabilities will continue to work."
        )
      ).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Enter another key" }));
      expect(actions.onEnterKey).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole("button", { name: "Renew plan" }));
      expect(actions.onRenew).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole("button", { name: "Remove" }));
      expect(actions.onRemove).toHaveBeenCalledTimes(1);
    });

    it(`shows the key field in place of the three actions (${ISSUE_1200})`, () => {
      render(
        <InactiveLicenseCard
          onEnterKey={jest.fn()}
          onRenew={jest.fn()}
          onRemove={jest.fn()}
          keyField="key field"
        />
      );

      expect(screen.getByText("key field")).toBeTruthy();
      expect(screen.queryAllByRole("button")).toHaveLength(0);
    });
  });
});
