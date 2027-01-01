import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { DebuggingSupportSection } from "./DebuggingSupportSection";

function renderSection() {
  const props = {
    debug: false,
    onDebugChange: jest.fn(),
    frameLogEnabled: true,
    onFrameLogChange: jest.fn(),
    onReportIssue: jest.fn(),
    offerFeedbackCards: true,
    onOfferFeedbackCardsChange: jest.fn(),
    onOpenFrameLog: jest.fn(),
    onClearFrameLog: jest.fn(),
  };
  render(<DebuggingSupportSection {...props} />);
  return props;
}

describe("DebuggingSupportSection", () => {
  describe("DebuggingSupportSection()", () => {
    const BUTTON_CALLBACKS = ["onReportIssue", "onOpenFrameLog", "onClearFrameLog"] as const;

    it.each([
      ["Report an issue", "onReportIssue"],
      ["Open", "onOpenFrameLog"],
      ["Clear", "onClearFrameLog"],
    ] as const)("hands the %s button's click to %s and to no other callback", (name, own) => {
      const props = renderSection();

      fireEvent.click(screen.getByRole("button", { name }));

      for (const callback of BUTTON_CALLBACKS) {
        expect(props[callback]).toHaveBeenCalledTimes(callback === own ? 1 : 0);
      }
    });

    it("keeps the three switches on separate callbacks", () => {
      const props = renderSection();
      const [feedbackSwitch, debugSwitch, frameLogSwitch] = screen.getAllByRole("switch");

      fireEvent.click(feedbackSwitch);

      expect(props.onOfferFeedbackCardsChange).toHaveBeenCalledWith(false);
      expect(props.onDebugChange).not.toHaveBeenCalled();
      expect(props.onFrameLogChange).not.toHaveBeenCalled();

      fireEvent.click(debugSwitch);

      expect(props.onDebugChange).toHaveBeenCalledWith(true);
      expect(props.onFrameLogChange).not.toHaveBeenCalled();

      fireEvent.click(frameLogSwitch);

      expect(props.onFrameLogChange).toHaveBeenCalledWith(false);
      expect(props.onDebugChange).toHaveBeenCalledTimes(1);
      expect(props.onOfferFeedbackCardsChange).toHaveBeenCalledTimes(1);
    });

    it("warns that the activity log can hold prompts and notes in plain text", () => {
      renderSection();

      expect(screen.getByText(/can include your prompts and notes in plain text/)).toBeTruthy();
    });
  });
});
