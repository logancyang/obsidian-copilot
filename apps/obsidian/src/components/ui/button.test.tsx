import { TextButton } from "@/components/ui/button";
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
});
