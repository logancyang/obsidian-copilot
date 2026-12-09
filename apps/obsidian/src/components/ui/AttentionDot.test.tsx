import { AttentionDot } from "@/components/ui/AttentionDot";
import { render } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1122";

describe("AttentionDot", () => {
  describe("AttentionDot()", () => {
    it(`draws one green dot hidden from screen readers, placed by the caller's classes (${ISSUE})`, () => {
      const { container } = render(<AttentionDot className="tw-absolute tw-right-1" />);
      const dot = container.querySelector("[data-attention-dot]");

      expect(dot?.getAttribute("aria-hidden")).toBe("true");
      expect(dot?.classList.contains("tw-bg-[var(--color-green)]")).toBe(true);
      expect(dot?.classList.contains("tw-absolute")).toBe(true);
    });
  });
});
