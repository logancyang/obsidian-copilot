export const PRODUCT_URLS = {
  COPILOT_PRICING: "https://www.obsidiancopilot.com/pricing",
  COPILOT_DASHBOARD: "https://www.obsidiancopilot.com/dashboard",
  MIYO: "https://www.miyo.md/",
  OPENARTIFACTS: "https://openartifacts.ai/",
} as const;

type ProductUrl = (typeof PRODUCT_URLS)[keyof typeof PRODUCT_URLS];

export type ProductUtmMedium =
  | "settings"
  | "license_settings"
  | "usage_footer"
  | "miyo_settings"
  | "miyo_note_search_dialog"
  | "connection"
  | "relevant_notes"
  | "expired_modal"
  | "welcome_modal"
  | "chat_mode_select"
  | "model_picker_lock"
  | "model_settings_lock"
  | "preview_hint"
  | "custom_agent_dialog"
  | "custom_agent_mention"
  | "custom_agent_synced"
  | "connectors_settings"
  | "connectors_chat"
  | "skill_no_license"
  | "skill_license_invalid"
  | "openartifacts_private_sharing"
  | "openartifacts_access"
  | "plus_settings";

export function createProductUrl(
  destination: ProductUrl,
  medium: ProductUtmMedium,
  content?: string
): string {
  const url = new URL(destination);
  url.searchParams.set("utm_source", "obsidian_copilot");
  url.searchParams.set("utm_medium", medium);
  if (content) url.searchParams.set("utm_content", content);
  return url.toString();
}
