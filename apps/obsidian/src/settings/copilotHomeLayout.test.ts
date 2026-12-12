import { CopilotHomeLayout, NEW_HOME_SHOWN_STORAGE_KEY } from "@/settings/copilotHomeLayout";
import { resetSettings } from "@/settings/model";
import {
  applyLicense,
  refreshStoredLicense,
  removeLicense,
  setHomeLayoutAccess,
  verifyStoredToken,
} from "@/settings/testing/homeLayoutAccess";

jest.mock("@/entitlement");

const NO_FLASH_ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";

function deviceStorage(lastShownNewHome?: boolean) {
  const store = new Map<string, unknown>();
  if (lastShownNewHome !== undefined) store.set(NEW_HOME_SHOWN_STORAGE_KEY, lastShownNewHome);
  return {
    store,
    loadLocalStorage: (key: string) => store.get(key) ?? null,
    saveLocalStorage: (key: string, value: unknown) => {
      store.set(key, value);
    },
  };
}

describe("copilotHomeLayout", () => {
  beforeEach(() => {
    resetSettings();
  });

  describe("CopilotHomeLayout", () => {
    describe("isNewHome()", () => {
      it.each([
        {
          who: "a Supporter whose verified license carries navigation_v2",
          access: "supporter",
          expected: true,
        },
        {
          who: "a verified license without navigation_v2",
          access: "plus-without-new-home",
          expected: false,
        },
        { who: "no license", access: "free", expected: false },
      ] as const)("shows the new home only to $who: $expected", async ({ access, expected }) => {
        await setHomeLayoutAccess(access);

        expect(new CopilotHomeLayout(deviceStorage()).isNewHome()).toBe(expected);
      });

      it.each([true, false])(
        `keeps the layout this device showed last (new home: %s) while a stored license is still being checked (${NO_FLASH_ISSUE})`,
        async (lastShownNewHome) => {
          await setHomeLayoutAccess("unverified");

          expect(new CopilotHomeLayout(deviceStorage(lastShownNewHome)).isNewHome()).toBe(
            lastShownNewHome
          );
        }
      );

      it(`shows today's layout while a check is pending on a device that never showed a layout (${NO_FLASH_ISSUE})`, async () => {
        await setHomeLayoutAccess("unverified");

        expect(new CopilotHomeLayout(deviceStorage()).isNewHome()).toBe(false);
      });

      it(`switches once the stored license's check finishes and remembers the result for the next startup (${NO_FLASH_ISSUE})`, async () => {
        await setHomeLayoutAccess("unverified");
        const storage = deviceStorage(false);
        const layout = new CopilotHomeLayout(storage);
        expect(layout.isNewHome()).toBe(false);

        await verifyStoredToken(true);

        expect(layout.isNewHome()).toBe(true);
        expect(storage.store.get(NEW_HOME_SHOWN_STORAGE_KEY)).toBe(true);
      });

      it.each([true, false])(
        `keeps the layout this device showed last (new home: %s), and leaves it stored, while a stored license past its expiry cannot be refreshed for lack of network (${NO_FLASH_ISSUE})`,
        async (lastShownNewHome) => {
          await setHomeLayoutAccess("expired");
          const storage = deviceStorage(lastShownNewHome);
          const layout = new CopilotHomeLayout(storage);

          await refreshStoredLicense("no network");

          expect(layout.isNewHome()).toBe(lastShownNewHome);
          expect(storage.store.get(NEW_HOME_SHOWN_STORAGE_KEY)).toBe(lastShownNewHome);
        }
      );

      it(`keeps the new home on screen while a stored license past its expiry is renewed, then stays on it once the renewal carries navigation_v2 (${NO_FLASH_ISSUE})`, async () => {
        await setHomeLayoutAccess("expired");
        const storage = deviceStorage(true);
        const layout = new CopilotHomeLayout(storage);
        expect(layout.isNewHome()).toBe(true);

        await refreshStoredLicense("renewed with navigation_v2");

        expect(layout.isNewHome()).toBe(true);
        expect(storage.store.get(NEW_HOME_SHOWN_STORAGE_KEY)).toBe(true);
      });

      it(`switches to today's layout, and remembers it, once the server refuses a stored license past its expiry (${NO_FLASH_ISSUE})`, async () => {
        await setHomeLayoutAccess("expired");
        const storage = deviceStorage(true);
        const layout = new CopilotHomeLayout(storage);
        expect(layout.isNewHome()).toBe(true);

        await refreshStoredLicense("license refused");

        expect(layout.isNewHome()).toBe(false);
        expect(storage.store.get(NEW_HOME_SHOWN_STORAGE_KEY)).toBe(false);
      });

      it(`switches once a later refresh reaches the server after one failed for lack of network (${NO_FLASH_ISSUE})`, async () => {
        await setHomeLayoutAccess("expired");
        const layout = new CopilotHomeLayout(deviceStorage(true));
        await refreshStoredLicense("no network");
        expect(layout.isNewHome()).toBe(true);

        await refreshStoredLicense("renewed without navigation_v2");

        expect(layout.isNewHome()).toBe(false);
      });

      it("switches to the new home when a license with navigation_v2 is entered, and back when it is removed", async () => {
        await setHomeLayoutAccess("free");
        const storage = deviceStorage();
        const layout = new CopilotHomeLayout(storage);
        expect(layout.isNewHome()).toBe(false);

        await applyLicense(true);
        expect(layout.isNewHome()).toBe(true);

        removeLicense();
        expect(layout.isNewHome()).toBe(false);
        expect(storage.store.get(NEW_HOME_SHOWN_STORAGE_KEY)).toBe(false);
      });

      it("returns to today's layout when a renewed license no longer carries navigation_v2", async () => {
        await setHomeLayoutAccess("supporter");
        const layout = new CopilotHomeLayout(deviceStorage());
        expect(layout.isNewHome()).toBe(true);

        await applyLicense(false);

        expect(layout.isNewHome()).toBe(false);
      });
    });

    describe("subscribe()", () => {
      it("tells listeners when a stored license's check finishes", async () => {
        await setHomeLayoutAccess("unverified");
        const listener = jest.fn();
        const unsubscribe = new CopilotHomeLayout(deviceStorage()).subscribe(listener);

        await verifyStoredToken(true);
        unsubscribe();

        expect(listener).toHaveBeenCalled();
      });
    });
  });
});
