import { DEFAULT_SETTINGS } from "@/constants";
import type { CopilotSettings } from "@/settings/model";

import { DEVICE_LICENSE_STATE_STORAGE_KEY, DeviceLicenseState } from "./deviceLicenseState";

const PAID = { isPaidUser: true, isPlusUser: true, entitlementExpiresAt: 2_000 };
const NOT_PAID = { isPaidUser: false, isPlusUser: false, entitlementExpiresAt: 0 };

function settings(overrides: Partial<CopilotSettings> = {}): CopilotSettings {
  return { ...DEFAULT_SETTINGS, ...overrides };
}

function localStorage(initial?: unknown) {
  const store = new Map<string, unknown>();
  if (initial !== undefined) store.set(DEVICE_LICENSE_STATE_STORAGE_KEY, initial);
  return {
    store,
    loadLocalStorage: (key: string) => store.get(key) ?? null,
    saveLocalStorage: (key: string, value: unknown) => {
      store.set(key, value);
    },
  };
}

describe("deviceLicenseState", () => {
  describe("DeviceLicenseState", () => {
    describe("hydrate()", () => {
      it("uses this device's saved paid status instead of the synced one (https://github.com/Brevilabs/obsidian-copilot-private/issues/1077)", () => {
        const state = new DeviceLicenseState(localStorage(NOT_PAID));

        const result = state.hydrate(settings({ ...PAID, plusLicenseKey: "key" }));

        expect(result).toMatchObject(NOT_PAID);
        expect(state.syncedIsPaidUser).toBe(true);
      });

      it("keeps a paid device paid on its first launch with a stored key and saves that status (https://github.com/Brevilabs/obsidian-copilot-private/issues/1077)", () => {
        const storage = localStorage();
        const state = new DeviceLicenseState(storage);

        const result = state.hydrate(settings({ ...PAID, plusLicenseKey: "key" }));

        expect(result).toMatchObject({ ...PAID, plusLicenseKey: "key" });
        expect(storage.store.get(DEVICE_LICENSE_STATE_STORAGE_KEY)).toEqual(PAID);
      });

      it("starts a device with no stored key as not paid even when the synced status says paid (https://github.com/Brevilabs/obsidian-copilot-private/issues/1077)", () => {
        const storage = localStorage();
        const state = new DeviceLicenseState(storage);

        const result = state.hydrate(settings({ ...PAID, plusLicenseKey: "" }));

        expect(result).toMatchObject(NOT_PAID);
        expect(storage.store.get(DEVICE_LICENSE_STATE_STORAGE_KEY)).toEqual(NOT_PAID);
        expect(state.syncedIsPaidUser).toBe(true);
      });
      it("falls back to the synced paid status when this device's storage cannot be read (https://github.com/Brevilabs/obsidian-copilot-private/issues/1077)", () => {
        const state = new DeviceLicenseState({
          loadLocalStorage: () => {
            throw new Error("storage unavailable");
          },
          saveLocalStorage: () => {
            throw new Error("storage unavailable");
          },
        });

        const result = state.hydrate(settings({ ...PAID, plusLicenseKey: "key" }));

        expect(result).toMatchObject(PAID);
        expect(state.dehydrate(settings({ ...PAID, plusLicenseKey: "key" }))).toMatchObject(PAID);
      });
    });

    describe("dehydrate()", () => {
      it("saves this device's paid status locally and writes it to the synced settings when paid", () => {
        const storage = localStorage(NOT_PAID);
        const state = new DeviceLicenseState(storage);
        state.hydrate(settings(NOT_PAID));

        const disk = state.dehydrate(settings({ ...PAID, plusLicenseKey: "key" }));

        expect(storage.store.get(DEVICE_LICENSE_STATE_STORAGE_KEY)).toEqual(PAID);
        expect(disk).toMatchObject({ ...PAID, plusLicenseKey: "key" });
      });

      it("leaves the synced paid status untouched when this device is not paid, so older versions elsewhere stay signed in (https://github.com/Brevilabs/obsidian-copilot-private/issues/1077)", () => {
        const storage = localStorage();
        const state = new DeviceLicenseState(storage);
        state.hydrate(settings({ ...PAID, plusLicenseKey: "" }));

        const disk = state.dehydrate(settings(NOT_PAID));

        expect(storage.store.get(DEVICE_LICENSE_STATE_STORAGE_KEY)).toEqual(NOT_PAID);
        expect(disk).toMatchObject(PAID);
      });

      it("keeps the last paid status in the synced settings after this device signs out", () => {
        const state = new DeviceLicenseState(localStorage(NOT_PAID));
        state.hydrate(settings(NOT_PAID));
        const renewed = { ...PAID, entitlementExpiresAt: 9_000 };
        state.dehydrate(settings(renewed));

        const disk = state.dehydrate(settings(NOT_PAID));

        expect(disk).toMatchObject(renewed);
        expect(state.syncedIsPaidUser).toBe(true);
      });
    });
  });
});
