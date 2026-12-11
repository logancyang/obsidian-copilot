import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { renderWhileAnotherWindowIsActive } from "@/components/ui/testing/renderWhileAnotherWindowIsActive";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1144";

function OpenMenu({ container }: { container?: HTMLElement }) {
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger>Chat actions</DropdownMenuTrigger>
      <DropdownMenuContent container={container}>
        <DropdownMenuItem>Rename</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

describe("dropdown-menu", () => {
  describe("DropdownMenuContent", () => {
    it(`opens in the window that holds its trigger while another window is active (${ISSUE})`, async () => {
      const rendered = await renderWhileAnotherWindowIsActive(<OpenMenu />);

      expect(document.body.querySelector("[role=menu]")?.textContent).toBe("Rename");
      expect(rendered.activeWindowDocument.querySelector("[role=menu]")).toBeNull();
      rendered.unmount();
    });

    it("opens inside the container its caller passes", async () => {
      const panel = document.createElement("section");
      document.body.appendChild(panel);
      const rendered = await renderWhileAnotherWindowIsActive(<OpenMenu container={panel} />);

      expect(panel.querySelector("[role=menu]")?.textContent).toBe("Rename");
      rendered.unmount();
      panel.remove();
    });
  });
});
