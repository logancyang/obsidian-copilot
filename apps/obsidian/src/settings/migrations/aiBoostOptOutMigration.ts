import { updateSetting } from "@/settings/model";
import type { App } from "obsidian";

const RETIRED_AI_BOOST_CHOICE_KEY = "copilot-search-ai-boost";

// People who turned AI boost off on this device must not have searches sent for scoring once the vault setting, on by default, decides.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1193
export function carryOverAiBoostOptOut(app: App, savedAiBoostSearch: unknown): void {
  if (savedAiBoostSearch !== undefined) return;
  if (app.loadLocalStorage(RETIRED_AI_BOOST_CHOICE_KEY) === false) {
    updateSetting("aiBoostSearch", false);
  }
  app.saveLocalStorage(RETIRED_AI_BOOST_CHOICE_KEY, null);
}
