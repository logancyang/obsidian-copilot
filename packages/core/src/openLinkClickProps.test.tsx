import { useOpenLinkClickProps } from "@copilot/core/openLinkClickProps";
import { createFakeUiShell } from "@copilot/core/testing/fakeUiShell";
import type { LinkClick, OpenPane, UiShell } from "@copilot/core/uiShell";
import { UiShellContext } from "@copilot/core/uiShellContext";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

interface LinkProps {
  open: (pane: OpenPane) => void;
}

const Link: React.FC<LinkProps> = ({ open }) => {
  const openLinkClickProps = useOpenLinkClickProps();
  return (
    <a href="#" {...openLinkClickProps(open)}>
      Note
    </a>
  );
};

function renderLink(shell: UiShell = createFakeUiShell()) {
  const open = jest.fn();
  const containerClick = jest.fn();
  render(
    <UiShellContext.Provider value={shell}>
      <div onClick={containerClick}>
        <Link open={open} />
      </div>
    </UiShellContext.Provider>
  );
  return { link: screen.getByText("Note"), open, containerClick };
}

describe("openLinkClickProps", () => {
  describe("useOpenLinkClickProps()", () => {
    it("opens in the pane the shell picks for the click's button and modifier keys", () => {
      const paneForClick = jest.fn((_click: LinkClick): OpenPane => "window");
      const { link, open } = renderLink({ ...createFakeUiShell(), paneForClick });

      fireEvent.click(link, { metaKey: true, altKey: true, shiftKey: true });

      expect(paneForClick).toHaveBeenCalledWith({
        button: 0,
        metaKey: true,
        ctrlKey: false,
        altKey: true,
        shiftKey: true,
      });
      expect(open.mock.calls).toEqual([["window"]]);
    });

    it("opens on a plain click and on a middle click, each in the pane the shell picks", () => {
      const { link, open } = renderLink();

      fireEvent.click(link);
      fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 1 }));

      expect(open.mock.calls).toEqual([[false], ["tab"]]);
    });

    it("ignores a right click so the context menu does not open the note", () => {
      const { link, open } = renderLink();

      fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 2 }));

      expect(open).not.toHaveBeenCalled();
    });

    it("keeps the click from navigating the link or reaching the card that contains it", () => {
      const { link, containerClick } = renderLink();

      const notCancelled = fireEvent.click(link);

      expect(notCancelled).toBe(false);
      expect(containerClick).not.toHaveBeenCalled();
    });
  });
});
