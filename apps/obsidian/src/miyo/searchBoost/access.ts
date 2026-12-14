import { hasVerifiedFeature } from "@/plusUtils";
import { shouldUseMiyo } from "@/miyo/miyoRuntimePolicy";
import { getSettings } from "@/settings/model";
import type { App } from "obsidian";

export const BOOST_KEY = "copilot-search-ai-boost";

// The verified Plus grant protects scoring even if a different license replaces the one that enabled it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1143
export function canBoost(): boolean {
  return hasVerifiedFeature("multi_agent") && shouldUseMiyo(getSettings());
}

export function isBoostEnabled(app: App): boolean {
  return app.loadLocalStorage(BOOST_KEY) === true && canBoost();
}
