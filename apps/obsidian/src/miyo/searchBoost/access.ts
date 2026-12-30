import { hasVerifiedFeature } from "@/plusUtils";
import { shouldUseMiyo } from "@/miyo/miyoRuntimePolicy";
import { getSettings } from "@/settings/model";
import type { App } from "obsidian";

export const BOOST_KEY = "copilot-search-ai-boost";

// The dedicated AI boost grant protects scoring even if a different license replaces the one that enabled it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1143
export function canBoost(): boolean {
  const settings = getSettings();
  return settings.aiBoostSearch && hasVerifiedFeature("search_ai_boost") && shouldUseMiyo(settings);
}

export function isBoostEnabled(app: App): boolean {
  return app.loadLocalStorage(BOOST_KEY) === true && canBoost();
}
