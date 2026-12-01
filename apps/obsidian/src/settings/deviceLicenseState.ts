import type { CopilotSettings } from "@/settings/model";
import type { App } from "obsidian";

// Paid status comes from this device's license key and token, which stay in its Keychain, so a
// synced value signed out keyless devices and then every other device:
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1077
export const DEVICE_LICENSE_STATE_STORAGE_KEY = "obsidian-copilot:license-state:v1";

export type LicenseFlags = Pick<
  CopilotSettings,
  "isPaidUser" | "isPlusUser" | "entitlementExpiresAt"
>;

type LocalStorage = Pick<App, "loadLocalStorage" | "saveLocalStorage">;

const NOT_PAID: LicenseFlags = Object.freeze({
  isPaidUser: false,
  isPlusUser: false,
  entitlementExpiresAt: 0,
});

function pickLicenseFlags(settings: LicenseFlags): LicenseFlags {
  return {
    isPaidUser: settings.isPaidUser,
    isPlusUser: settings.isPlusUser,
    entitlementExpiresAt: settings.entitlementExpiresAt,
  };
}

export class DeviceLicenseState {
  #synced: LicenseFlags = NOT_PAID;

  constructor(private readonly storage: LocalStorage) {}

  get syncedIsPaidUser(): boolean {
    return this.#synced.isPaidUser === true;
  }

  hydrate(settings: CopilotSettings): CopilotSettings {
    this.#synced = pickLicenseFlags(settings);
    const stored = this.storage.loadLocalStorage(
      DEVICE_LICENSE_STATE_STORAGE_KEY
    ) as LicenseFlags | null;
    if (stored) return { ...settings, ...pickLicenseFlags(stored) };
    // The first launch after the update starts from the synced status only when this device holds
    // a key, so paid devices keep working and keyless ones start signed out without the renew popup:
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1077
    const seeded = settings.plusLicenseKey ? this.#synced : NOT_PAID;
    this.storage.saveLocalStorage(DEVICE_LICENSE_STATE_STORAGE_KEY, seeded);
    return { ...settings, ...seeded };
  }

  dehydrate(data: CopilotSettings): CopilotSettings {
    const device = pickLicenseFlags(data);
    this.storage.saveLocalStorage(DEVICE_LICENSE_STATE_STORAGE_KEY, device);
    // Older Copilot versions on other devices still read the synced flags, and a false there makes
    // them delete the Copilot models at startup, so only a paid device updates it:
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1077
    // Once those versions are gone, stop writing the synced flags at all:
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1079
    if (device.isPaidUser === true) this.#synced = device;
    return { ...data, ...this.#synced };
  }
}
