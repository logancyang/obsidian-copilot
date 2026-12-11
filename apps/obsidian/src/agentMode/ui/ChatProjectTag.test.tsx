import { ChatProjectTag } from "@/agentMode/ui/ChatProjectTag";
import { render, screen } from "@testing-library/react";
import React from "react";

describe("ChatProjectTag", () => {
  describe("ChatProjectTag()", () => {
    it("shows the project's name in a small tag that names it as the chat's project", () => {
      render(<ChatProjectTag name="Fall launch" />);

      const name = screen.getByLabelText("Project: Fall launch");
      expect(name.textContent).toBe("Fall launch");
      expect(name.className).toContain("tw-truncate");
      expect(name.parentElement?.className).toContain("tw-max-w-24");
    });
  });
});
