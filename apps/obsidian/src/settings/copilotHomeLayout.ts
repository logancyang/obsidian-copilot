import {
  hasVerifiedFeature,
  isEntitlementVerificationPending,
  subscribeToEntitlementChange,
} from "@/plusUtils";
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
