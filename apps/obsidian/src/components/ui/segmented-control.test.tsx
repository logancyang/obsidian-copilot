import React from "react";
import { render, screen } from "@testing-library/react";
import { SegmentedControl } from "@/components/ui/segmented-control";

describe("segmented-control", () => {
  describe("SegmentedControl()", () => {
    it("names its radio group from a hidden label and sets no aria-label, which Obsidian would show as a hover tooltip over the content below (https://github.com/Brevilabs/obsidian-copilot-private/issues/1061)", () => {
      render(
        <SegmentedControl
          aria-label="Filter chats"
          value="all"
          onChange={() => {}}
          options={[
            { value: "all", label: "All" },
            { value: "unread", label: "Unread" },
          ]}
        />
      );

      const group = screen.getByRole("radiogroup", { name: "Filter chats" });
      expect(group.hasAttribute("aria-label")).toBe(false);
      expect(screen.getByRole("radio", { name: "All" }).getAttribute("aria-checked")).toBe("true");
    });
  });
});
