import React from "react";
import { render, screen } from "@testing-library/react";
import { Textarea } from "@/components/ui/textarea";

const TOOLTIP_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/216";

describe("textarea", () => {
  describe("Textarea()", () => {
    it(`names the field from its label prop with no aria-label or title, which Obsidian and the browser would show as a hover tooltip (${TOOLTIP_ISSUE})`, () => {
      render(<Textarea label="Comment" placeholder="Add a comment" />);

      const field = screen.getByRole("textbox", { name: "Comment" });
      expect(field.hasAttribute("aria-label")).toBe(false);
      expect(field.hasAttribute("title")).toBe(false);
    });

    it("renders no hidden label and no aria-labelledby when no label is given", () => {
      const { container } = render(<Textarea placeholder="Add a comment" />);

      expect(screen.getByRole("textbox").hasAttribute("aria-labelledby")).toBe(false);
      expect(container.querySelector("[hidden]")).toBeNull();
    });
  });
});
