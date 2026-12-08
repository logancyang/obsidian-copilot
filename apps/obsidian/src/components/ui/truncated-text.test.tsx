import { TruncatedText } from "@/components/ui/truncated-text";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

function setTextWidths(label: HTMLElement, { visible, full }: { visible: number; full: number }) {
  Object.defineProperty(label, "offsetWidth", { configurable: true, value: visible });
  Object.defineProperty(label, "scrollWidth", { configurable: true, value: full });
}

describe("truncated-text", () => {
  describe("TruncatedText()", () => {
    it("renders its content", () => {
      render(<TruncatedText>Long label</TruncatedText>);

      expect(screen.getByTestId("truncatedText").textContent).toBe("Long label");
    });

    it("shows the tooltip on focus by default when the text is cut off with an ellipsis", async () => {
      render(<TruncatedText tooltipContent="Full label">Long label</TruncatedText>);
      const label = screen.getByTestId("truncatedText");
      setTextWidths(label, { visible: 40, full: 120 });

      fireEvent.focus(label);

      expect(await screen.findByRole("tooltip")).toBeTruthy();
    });

    it("keeps the tooltip closed on focus by default when the text fits", () => {
      render(<TruncatedText tooltipContent="Full label">Long label</TruncatedText>);
      const label = screen.getByTestId("truncatedText");
      setTextWidths(label, { visible: 120, full: 120 });

      fireEvent.focus(label);

      expect(screen.queryByRole("tooltip")).toBeNull();
    });

    it('shows the tooltip on focus when tooltip is "always", even though the text fits', async () => {
      render(
        <TruncatedText tooltip="always" tooltipContent="Full label">
          Long label
        </TruncatedText>
      );

      fireEvent.focus(screen.getByTestId("truncatedText"));

      expect(await screen.findByRole("tooltip")).toBeTruthy();
    });

    it('keeps the tooltip closed on focus when tooltip is "never", even though the text is cut off', () => {
      render(
        <TruncatedText tooltip="never" tooltipContent="Full label">
          Long label
        </TruncatedText>
      );
      const label = screen.getByTestId("truncatedText");
      setTextWidths(label, { visible: 40, full: 120 });

      fireEvent.focus(label);

      expect(screen.queryByRole("tooltip")).toBeNull();
    });

    it('does not open the tooltip late when tooltip changes from "never" to "always" while focused', () => {
      const label = (tooltip: "never" | "always") => (
        <TruncatedText tooltip={tooltip} tooltipContent="Full label">
          Long label
        </TruncatedText>
      );
      const { rerender } = render(label("never"));

      fireEvent.focus(screen.getByTestId("truncatedText"));
      rerender(label("always"));

      expect(screen.queryByRole("tooltip")).toBeNull();
    });
  });
});
