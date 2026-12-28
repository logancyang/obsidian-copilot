import React from "react";
import { render, screen } from "@testing-library/react";
import { Input } from "@/components/ui/input";

const TOOLTIP_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/216";

describe("input", () => {
  describe("Input()", () => {
    it(`names the field from its label prop with no aria-label or title, which Obsidian and the browser would show as a hover tooltip (${TOOLTIP_ISSUE})`, () => {
      render(<Input label="Chat title" defaultValue="Draft" />);

      const field = screen.getByRole("textbox", { name: "Chat title" });
      expect(field.hasAttribute("aria-label")).toBe(false);
      expect(field.hasAttribute("title")).toBe(false);
    });

    it("renders no hidden label and no aria-labelledby when no label is given", () => {
      const { container } = render(<Input placeholder="copilot" />);

      expect(screen.getByRole("textbox").hasAttribute("aria-labelledby")).toBe(false);
      expect(container.querySelector("[hidden]")).toBeNull();
    });
  });
});
