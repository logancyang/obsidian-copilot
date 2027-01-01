import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE_1200 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1200";

const mockApp = {};
jest.mock("@/context", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useApp: () => mockApp,
}));

let mockLicenseState: { status: string; plan?: string };
jest.mock("@/plusUtils", () => ({
  // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook
  useLicenseState: () => mockLicenseState,
}));

const mockLogError = jest.fn<void, unknown[]>();
jest.mock("@/logger", () => ({ logError: (...args: unknown[]) => mockLogError(...args) }));

const mockConfirmRemoveLicense = jest.fn<void, unknown[]>();
jest.mock("@/settings/v2/components/confirmRemoveLicense", () => ({
  confirmRemoveLicense: (...args: unknown[]) => mockConfirmRemoveLicense(...args),
}));

import { LicenseStatus } from "./LicenseStatus";
import type { LicenseUsage } from "./ui/LicenseStatusBar";

const readUsage = jest.fn<Promise<readonly LicenseUsage[]>, []>();

const renderStatus = async (props = { readUsage }) => {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<LicenseStatus {...props} />);
  });
  return view;
};

describe("LicenseStatus", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLicenseState = { status: "active", plan: "plus" };
    readUsage.mockResolvedValue([
      { id: "five_hour", label: "5h", percent: 12 },
      { id: "weekly", label: "Weekly", percent: 34 },
    ]);
  });

  describe("LicenseStatus()", () => {
    it(`shows the plan with how much of it is used, and asks before removing the license (${ISSUE_1200})`, async () => {
      const { container } = await renderStatus();

      expect(screen.getByText("plus")).toBeTruthy();
      expect(container.textContent).toContain("5h 12% · Weekly 34% used");
      fireEvent.click(screen.getByRole("button", { name: "Remove" }));
      expect(mockConfirmRemoveLicense).toHaveBeenCalledWith(mockApp);
    });

    it.each([
      ["believer", "Lifetime"],
      [undefined, "Active"],
    ])("names the plan %s as %s", async (plan, label) => {
      mockLicenseState = { status: "active", plan };
      await renderStatus();

      expect(screen.getByText(label)).toBeTruthy();
    });

    it("shows the plan without usage when usage can't be read", async () => {
      const failure = new Error("offline");
      readUsage.mockRejectedValue(failure);
      const { container } = await renderStatus();

      expect(screen.getByText("plus")).toBeTruthy();
      expect(container.textContent).not.toContain("used");
      expect(mockLogError).toHaveBeenCalledWith(expect.any(String), failure);
    });

    it(`never shows a removed license's usage under the next one (${ISSUE_1200})`, async () => {
      const view = await renderStatus();
      expect(view.container.textContent).toContain("Weekly 34% used");

      readUsage.mockReturnValue(new Promise(() => {}));
      mockLicenseState = { status: "none" };
      view.rerender(<LicenseStatus readUsage={readUsage} />);
      mockLicenseState = { status: "active", plan: "believer" };
      view.rerender(<LicenseStatus readUsage={readUsage} />);

      expect(screen.getByText("Lifetime")).toBeTruthy();
      expect(view.container.textContent).not.toContain("used");
    });

    it.each(["none", "inactive"])("shows nothing when the license is %s", async (status) => {
      mockLicenseState = { status };
      const { container } = await renderStatus();

      expect(container.textContent).toBe("");
      expect(readUsage).not.toHaveBeenCalled();
    });
  });
});
