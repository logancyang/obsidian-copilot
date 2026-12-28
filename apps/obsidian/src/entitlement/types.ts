export type EntitlementTier = "free" | "lite" | "plus" | "pro";

export type EntitlementFeature =
  | "multi_agent"
  | "self_host"
  | "connectors"
  | "custom_agents"
  | "search_ai_boost"
  | "preview";

export const PAID_ACTION_FEATURES = {
  ai_boost_attempt: "search_ai_boost",
  ai_boost_enable: "search_ai_boost",
  teammate_create: "custom_agents",
  teammate_chat: "custom_agents",
  connector_activate: "connectors",
  connector_tool_use: "connectors",
} as const satisfies Record<string, EntitlementFeature>;

export type PaidAction = keyof typeof PAID_ACTION_FEATURES;

export interface EntitlementClaims {
  user_id: string;
  plan: string;
  tier: EntitlementTier;
  features: EntitlementFeature[];
  iat: number;
  exp: number;
}
