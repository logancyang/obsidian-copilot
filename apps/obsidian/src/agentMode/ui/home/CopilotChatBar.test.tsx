import { CopilotChatBar, type CopilotChatBarProps } from "@/agentMode/ui/home/CopilotChatBar";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1136";
const MAYA = { name: "Maya", faceSrc: "app://faces/maya", title: "Research partner" };

function renderBar(props: Partial<CopilotChatBarProps> = {}) {
  const onBack = jest.fn();
  const onOpenProfile = jest.fn();
  const view = render(
    <CopilotChatBar
      title="Pricing page copy"
      backendId="claude"
      teammate={MAYA}
      onBack={onBack}
      onOpenProfile={onOpenProfile}
      {...props}
    />
  );
  return { ...view, onBack, onOpenProfile };
}

function bar(): HTMLElement {
  return screen.getByRole("button", { name: "Back" }).parentElement!;
}

describe("CopilotChatBar", () => {
  describe("CopilotChatBar()", () => {
    it(`starts with Back, then the teammate's face without the name, then the chat's title (${ISSUE})`, () => {
      renderBar();

      const [back, face, title] = Array.from(bar().children);
      expect(back.getAttribute("aria-label")).toBe("Back");
      expect(face.querySelector("img[src='app://faces/maya']")).not.toBeNull();
      expect(face.textContent).not.toContain("Maya Research partner");
      expect(title.textContent).toBe("Pricing page copy");
    });

    it(`goes back to the home from Back (${ISSUE})`, () => {
      const { onBack } = renderBar();

      fireEvent.click(screen.getByRole("button", { name: "Back" }));

      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it(`shows the teammate's name and title when pointing at the face, and opens the teammate's profile from it (${ISSUE})`, async () => {
      const { onOpenProfile } = renderBar();
      const face = screen.getByRole("button", { name: "Maya" });

      fireEvent.focus(face);
      expect((await screen.findByRole("tooltip")).textContent).toBe("MayaResearch partner");
      fireEvent.click(face);

      expect(onOpenProfile).toHaveBeenCalledTimes(1);
    });

    it(`shows a Copilot chat's agent icon in place of a face, which opens nothing (${ISSUE})`, () => {
      const { onOpenProfile } = renderBar({ teammate: undefined });

      expect(
        screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))
      ).toEqual(["Back"]);
      fireEvent.click(bar().children[1]);
      expect(bar().children[1].tagName.toLowerCase()).toBe("svg");
      expect(onOpenProfile).not.toHaveBeenCalled();
    });

    it(`lets only the title give way in a narrow bar, so a long title ends in an ellipsis and nothing after it is pushed out (${ISSUE})`, () => {
      renderBar({ title: "A title long enough to run past the end of a 360 pixel wide sidebar" });

      const children = Array.from(bar().children);
      const title = screen.getByText(/A title long enough/);
      expect(title.className).toMatch(/tw-truncate/);
      expect(title.className).toMatch(/tw-min-w-0/);
      for (const child of children.filter((child) => child !== title)) {
        expect(child.className).toMatch(/tw-shrink-0/);
      }
    });
  });
});
