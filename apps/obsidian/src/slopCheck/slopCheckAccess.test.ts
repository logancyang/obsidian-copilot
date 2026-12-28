import { AppContext } from "@/context";
import { ensureLicenseEntitlement } from "@/entitlement/paidActions";
import { hasVerifiedFeature, isEntitlementVerificationPending } from "@/plusUtils";
import {
  SLOP_CHECK_ACCEPTED_KEY,
  SlopCheckPrivacyModal,
  SlopCheckUpsellModal,
  withSlopCheckAccess,
} from "@/slopCheck/slopCheckAccess";
import { fireEvent, render, screen } from "@testing-library/react";
import type { App } from "obsidian";
import { createElement } from "react";

jest.mock("@/entitlement/paidActions", () => ({ ensureLicenseEntitlement: jest.fn() }));
jest.mock("@/plusUtils", () => ({
  hasVerifiedFeature: jest.fn(),
  isEntitlementVerificationPending: jest.fn(),
}));

const mockOpened: object[] = [];
jest.mock("@/components/modals/ReactModal", () => ({
  ReactModal: class {
    open() {
      mockOpened.push(this);
    }
  },
}));

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";

function device(accepted = false) {
  const values = new Map<string, unknown>([[SLOP_CHECK_ACCEPTED_KEY, accepted]]);
  return {
    loadLocalStorage: (key: string) => values.get(key),
    saveLocalStorage: (key: string, value: unknown) => values.set(key, value),
  } as unknown as App;
}

describe("slopCheckAccess", () => {
  beforeEach(() => {
    mockOpened.length = 0;
    jest.mocked(ensureLicenseEntitlement).mockReset().mockResolvedValue(true);
    jest.mocked(hasVerifiedFeature).mockReset().mockReturnValue(false);
    jest.mocked(isEntitlementVerificationPending).mockReset().mockReturnValue(false);
  });

  describe("withSlopCheckAccess()", () => {
    it(`explains the preview instead of checking when there is no Supporter license (${ISSUE})`, async () => {
      jest.mocked(ensureLicenseEntitlement).mockResolvedValue(false);
      const start = jest.fn();
      await withSlopCheckAccess(device(true), start);
      expect(mockOpened).toEqual([expect.any(SlopCheckUpsellModal)]);
      expect(start).not.toHaveBeenCalled();
    });

    it(`asks a Supporter once before any text is sent, and never again on this device (${ISSUE})`, async () => {
      const app = device();
      const start = jest.fn();
      await withSlopCheckAccess(app, start);
      expect(start).not.toHaveBeenCalled();
      const modal = mockOpened[0] as SlopCheckPrivacyModal;
      render(modal["renderContent"](jest.fn()));
      fireEvent.click(screen.getByRole("button", { name: "Check this note" }));
      expect(start).toHaveBeenLastCalledWith(true);
      await withSlopCheckAccess(app, start);
      expect(start).toHaveBeenLastCalledWith(false);
      expect(mockOpened).toEqual([expect.any(SlopCheckPrivacyModal)]);
    });

    it(`counts a license that is still being verified as access (${ISSUE})`, async () => {
      await withSlopCheckAccess(device(true), jest.fn());
      const [, feature, isGranted] = jest.mocked(ensureLicenseEntitlement).mock.calls[0];
      expect(feature).toBe("preview");
      expect(isGranted()).toBe(false);
      jest.mocked(isEntitlementVerificationPending).mockReturnValue(true);
      expect(isGranted()).toBe(true);
    });
  });

  describe("SlopCheckPrivacyModal", () => {
    describe("renderContent()", () => {
      it(`names both companies that receive the text and checks nothing when the writer says not now (${ISSUE})`, () => {
        const accept = jest.fn();
        const close = jest.fn();
        render(new SlopCheckPrivacyModal({} as App, accept)["renderContent"](close));
        expect(screen.getByRole("note").textContent).toContain(
          "sends this note’s sentences to Brevilabs, which passes them on to TypeSafe AI"
        );
        expect(
          screen.getByRole("link", { name: "Learn what gets shared" }).getAttribute("href")
        ).toBe("https://docs.obsidiancopilot.com/ai-slop-check/#what-gets-shared");
        fireEvent.click(screen.getByRole("button", { name: "Not now" }));
        expect(close).toHaveBeenCalledTimes(1);
        expect(accept).not.toHaveBeenCalled();
      });
    });
  });

  describe("SlopCheckUpsellModal", () => {
    describe("renderContent()", () => {
      it("shows what a mark looks like and how to become a Supporter", () => {
        const modal = new SlopCheckUpsellModal({} as App);
        render(
          createElement(
            AppContext.Provider,
            { value: {} as App },
            modal["renderContent"](jest.fn())
          )
        );
        expect(screen.getByRole("figure").textContent).toContain("Staged contrast");
        expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
          "Already a Supporter? Enter your license key",
          "See plans ",
        ]);
      });
    });
  });
});
