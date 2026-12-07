import {
  NAVIGATOR_HIGHLIGHT_URL,
  NavigatorUpsellContent,
} from "@/agentMode/navigator/ui/NavigatorUpsell";
import { AppContext } from "@/context";
import { openCopilotSettings } from "@/settings/openSettings";
import { fireEvent, render, screen } from "@testing-library/react";
import { App } from "obsidian";
import React from "react";

jest.mock("@/settings/openSettings", () => ({ openCopilotSettings: jest.fn() }));

function openedUtmMedium(open: jest.SpyInstance): string | null {
  const [url] = open.mock.calls[0] as [string];
  return new URL(url).searchParams.get("utm_medium");
}

function renderWithApp(app: App, element: React.ReactElement) {
  return render(<AppContext.Provider value={app}>{element}</AppContext.Provider>);
}

describe("NavigatorUpsell", () => {
  let open: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    open = jest.spyOn(window, "open").mockReturnValue(null);
  });

  afterEach(() => {
    open.mockRestore();
  });

  describe("NavigatorUpsellContent()", () => {
    it("explains what the Navigator does above its highlight animation for https://github.com/Brevilabs/obsidian-copilot-private/issues/813", () => {
      const { container } = renderWithApp(
        new App(),
        <NavigatorUpsellContent onClose={jest.fn()} />
      );

      const intro = screen.getByText(/keeps all your chats in one sidebar/);
      const animation = screen.getByRole("img");
      expect(animation.getAttribute("src")).toBe(NAVIGATOR_HIGHLIGHT_URL);
      expect(
        intro.compareDocumentPosition(animation) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(Array.from(container.querySelectorAll("li"), (li) => li.textContent)).toEqual([
        "See every chat at a glance, grouped into Pinned, Projects and Recents",
        "Keep each Project's chats together in its own folder",
        "Spot which chats are running, waiting for you, or have a new result",
        "Pin, archive, search and reorder chats without leaving your conversation",
      ]);
    });

    it("opens the pricing page tagged with the navigator_dialog medium and asks to close for https://github.com/Brevilabs/obsidian-copilot-private/issues/813", () => {
      const onClose = jest.fn();
      renderWithApp(new App(), <NavigatorUpsellContent onClose={onClose} />);

      fireEvent.click(screen.getByRole("button", { name: /See plans/ }));

      expect(open).toHaveBeenCalledWith(
        expect.stringContaining("https://www.obsidiancopilot.com/pricing"),
        "_blank"
      );
      expect(openedUtmMedium(open)).toBe("navigator_dialog");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("opens the Copilot settings tab holding the license key field and asks to close for https://github.com/Brevilabs/obsidian-copilot-private/issues/819", () => {
      const app = new App();
      const onClose = jest.fn();
      renderWithApp(app, <NavigatorUpsellContent onClose={onClose} />);

      fireEvent.click(
        screen.getByRole("button", {
          name: "Already a Supporter? Enter your license key",
        })
      );

      expect(openCopilotSettings).toHaveBeenCalledWith(app, window, "basic");
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(open).not.toHaveBeenCalled();
    });
  });
});
