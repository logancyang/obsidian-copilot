import { QuietButton, TextButton } from "@/components/ui/button";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

describe("button", () => {
  describe("TextButton()", () => {
    it("is a button that runs its click handler", () => {
      const onClick = jest.fn();
      render(<TextButton onClick={onClick}>open it again</TextButton>);

      fireEvent.click(screen.getByRole("button", { name: "open it again" }));
      expect(onClick).toHaveBeenCalledTimes(1);
    });
  });

  describe("QuietButton()", () => {
    it("runs its click handler, or renders the link it wraps", () => {
      const onClick = jest.fn();
      render(
        <>
          <QuietButton onClick={onClick}>Remove</QuietButton>
          <QuietButton asChild>
            <a href="https://example.com/">Manage plan</a>
          </QuietButton>
        </>
      );

      fireEvent.click(screen.getByRole("button", { name: "Remove" }));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("link", { name: "Manage plan" }).getAttribute("href")).toBe(
        "https://example.com/"
      );
    });
  });
});
