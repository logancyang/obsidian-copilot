import { confirmRemoveLicense } from "@/settings/v2/components/confirmRemoveLicense";
import type { App } from "obsidian";

const mockRemoveLicense = jest.fn<void, []>();
jest.mock("@/plusUtils", () => ({ removeLicense: () => mockRemoveLicense() }));

const mockOpened = jest.fn<void, unknown[]>();
jest.mock("@/components/modals/ConfirmModal", () => ({
  ConfirmModal: class {
    private readonly args: unknown[];
    constructor(...args: unknown[]) {
      this.args = args;
    }
    open() {
      mockOpened(...this.args);
    }
  },
}));

describe("confirmRemoveLicense", () => {
  describe("confirmRemoveLicense()", () => {
    it("asks first, and removes the license only on Confirm https://github.com/Brevilabs/obsidian-copilot-private/issues/1200", () => {
      const app = {} as App;
      confirmRemoveLicense(app);

      const [openedIn, onConfirm, body, title, confirm, cancel] = mockOpened.mock.calls[0];
      expect([openedIn, title, body, confirm, cancel]).toEqual([
        app,
        "Remove license?",
        "Plus features turn off until you apply a license key again. Your plan itself is not affected.",
        "Confirm",
        "Cancel",
      ]);
      expect(mockRemoveLicense).not.toHaveBeenCalled();
      (onConfirm as () => void)();
      expect(mockRemoveLicense).toHaveBeenCalledTimes(1);
    });
  });
});
