import { confirmStopAndArchive } from "@/agentMode/ui/RecentChatMenu";
import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { App } from "obsidian";

jest.mock("@/components/modals/ConfirmModal", () => ({
  ConfirmModal: jest.fn(() => ({ open: jest.fn() })),
}));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";

describe("RecentChatMenu", () => {
  describe("confirmStopAndArchive()", () => {
    it(`warns about the running task and accepts Stop and archive (${ISSUE})`, async () => {
      const decision = confirmStopAndArchive(new App());
      const dialog = jest.mocked(ConfirmModal).mock.lastCall!;
      expect(dialog[2]).toContain("running task");
      expect(dialog[4]).toBe("Stop and archive");
      await dialog[1]();
      await expect(decision).resolves.toBe(true);
    });

    it(`leaves the task running when the dialog is dismissed (${ISSUE})`, async () => {
      const decision = confirmStopAndArchive(new App());
      await jest.mocked(ConfirmModal).mock.lastCall![6]!();
      await expect(decision).resolves.toBe(false);
    });
  });
});
