export type PlusToolSetting = "premiumWebSearch" | "youtubeTranscripts" | "xPosts";

export interface PlusToolsMigration {
  readonly turnedOn: readonly PlusToolSetting[];
}

export interface PlusToolSettings {
  premiumWebSearch: boolean;
  youtubeTranscripts: boolean;
  xPosts: boolean;
  plusToolsMigration?: PlusToolsMigration;
}

export const PLUS_TOOL_SETTINGS: readonly PlusToolSetting[] = Object.freeze([
  "premiumWebSearch",
  "youtubeTranscripts",
  "xPosts",
]);
const NOTHING_TURNED_ON: readonly PlusToolSetting[] = Object.freeze([]);
const RETIRED_SKILL_AGENTS = Object.freeze(["claude", "codex", "opencode"]);

interface RetiredSkillPreference {
  disabled?: unknown;
  disabledAgents?: unknown;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function disabledAgents(preference: RetiredSkillPreference | undefined): readonly unknown[] {
  return Array.isArray(preference?.disabledAgents) ? preference.disabledAgents : [];
}

function offForEveryAgent(preference: RetiredSkillPreference | undefined): boolean {
  return (
    preference?.disabled === true ||
    RETIRED_SKILL_AGENTS.every((agent) => disabledAgents(preference).includes(agent))
  );
}

function onForEveryAgent(preference: RetiredSkillPreference | undefined): boolean {
  return preference?.disabled !== true && disabledAgents(preference).length === 0;
}

function retiredSkillPreferences(
  raw: Record<string, unknown>
): Readonly<Record<string, RetiredSkillPreference | undefined>> | null {
  const agentMode = raw.agentMode as { skills?: { builtinPreferences?: unknown } } | undefined;
  const preferences = agentMode?.skills?.builtinPreferences;
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) return null;
  return preferences as Record<string, RetiredSkillPreference | undefined>;
}

function sanitizeMigration(value: unknown): PlusToolsMigration | undefined {
  const turnedOn = (value as { turnedOn?: unknown } | null | undefined)?.turnedOn;
  if (!Array.isArray(turnedOn)) return undefined;
  const known = PLUS_TOOL_SETTINGS.filter((setting) => turnedOn.includes(setting));
  return { turnedOn: known.length > 0 ? known : NOTHING_TURNED_ON };
}

// The relay skills became Copilot tools with one switch each. YouTube and X were on by default, so an off
// for every agent was the user's choice and carries over; web search's saved default-off can't be told
// apart from a choice, so it turns on. The record tells existing users what changed.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
export function sanitizePlusToolSettings(raw: Record<string, unknown>): PlusToolSettings {
  const preferences = retiredSkillPreferences(raw);
  const youtube = preferences?.["copilot-youtube-transcript"];
  const x = preferences?.["copilot-fetch-x"];
  const settings = {
    premiumWebSearch: asBoolean(raw.premiumWebSearch) ?? true,
    youtubeTranscripts: asBoolean(raw.youtubeTranscripts) ?? !offForEveryAgent(youtube),
    xPosts: asBoolean(raw.xPosts) ?? !offForEveryAgent(x),
  };
  const saved = sanitizeMigration(raw.plusToolsMigration);
  if (saved || typeof raw.premiumWebSearch === "boolean" || !preferences) {
    return { ...settings, plusToolsMigration: saved };
  }
  const wasOn: Record<PlusToolSetting, boolean> = {
    premiumWebSearch:
      onForEveryAgent(preferences["copilot-web-search"]) &&
      onForEveryAgent(preferences["copilot-web-fetch"]),
    youtubeTranscripts: onForEveryAgent(youtube),
    xPosts: onForEveryAgent(x),
  };
  const turnedOn = PLUS_TOOL_SETTINGS.filter((setting) => settings[setting] && !wasOn[setting]);
  return {
    ...settings,
    plusToolsMigration: { turnedOn: turnedOn.length > 0 ? turnedOn : NOTHING_TURNED_ON },
  };
}
