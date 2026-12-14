import {
  hasVerifiedFeature,
  isEntitlementExpired,
  isEntitlementVerificationPending,
  subscribeToEntitlementChange,
} from "@/plusUtils";
import { getSettings } from "@/settings/model";
import type { App } from "obsidian";

export const NEW_HOME_SHOWN_STORAGE_KEY = "obsidian-copilot:new-home-shown:v1";

type LocalStorage = Pick<App, "loadLocalStorage" | "saveLocalStorage">;

export class CopilotHomeLayout {
  #lastShown: boolean | undefined;

  constructor(private readonly storage: LocalStorage) {}

  readonly subscribe = subscribeToEntitlementChange;

  readonly isNewHome = (): boolean => {
    // A stored license is checked only after Copilot Chat first paints, so until then the pane keeps the layout
    // this device showed last instead of flashing the other one: https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
    if (isEntitlementVerificationPending()) return this.lastShown();
    // A token past its expiry is answered only by a refresh that reaches the server and replaces or clears it,
    // so a Supporter offline with an expired token keeps the layout: https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
    const settings = getSettings();
    if (settings.entitlementToken && isEntitlementExpired(settings)) return this.lastShown();
    const newHome = hasVerifiedFeature("navigation_v2");
    if (newHome !== this.lastShown()) {
      this.#lastShown = newHome;
      this.storage.saveLocalStorage(NEW_HOME_SHOWN_STORAGE_KEY, newHome);
    }
    return newHome;
  };

  private lastShown(): boolean {
    this.#lastShown ??= this.storage.loadLocalStorage(NEW_HOME_SHOWN_STORAGE_KEY) === true;
    return this.#lastShown;
  }
}
