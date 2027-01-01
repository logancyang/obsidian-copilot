import type { BuiltinPreferences } from "@/settings/builtinSkillPreferences";
import type { CopilotSettings } from "@/settings/model";
import { OBSIDIAN_SKILLS } from "./obsidianSkills";

export interface BuiltinSkill {
  readonly name: string;
  readonly summary: string;
  readonly version: number;
  readonly defaultPreference?: BuiltinPreferences[string];
  readonly skillMd: string;
  readonly files: ReadonlyArray<{ readonly path: string; readonly content: string }>;
}

/**
 * Retain retired names so Copilot can remove their managed folders and preferences.
 * https://github.com/logancyang/obsidian-copilot/issues/3022
 */
export const RETIRED_BUILTIN_SKILLS: readonly Pick<BuiltinSkill, "name">[] = [
  { name: "symposium-publish" },
  { name: "copilot-read-pdf" },
  // Search moved to the miyo_search tool. https://github.com/Brevilabs/obsidian-copilot-private/issues/736
  { name: "miyo-search" },
  // Parsing moved to the miyo_parse tool. https://github.com/Brevilabs/obsidian-copilot-private/issues/740
  { name: "miyo-parse" },
  // Publishing moved to the openartifacts_* tools, so turning a skill off can't leave them on. https://github.com/Brevilabs/obsidian-copilot-private/issues/746
  { name: "openartifacts-publish" },
  // The CLI moved to the obsidian_cli tool, which runs outside agent sandboxes. https://github.com/Brevilabs/obsidian-copilot-private/issues/833
  { name: "obsidian-cli" },
  // Web search, page reading, YouTube and X moved to Copilot's own tools, which Codex's sandbox can't block. https://github.com/Brevilabs/obsidian-copilot-private/issues/1191
  { name: "copilot-web-search" },
  { name: "copilot-web-fetch" },
  { name: "copilot-youtube-transcript" },
  { name: "copilot-fetch-x" },
];

export const BUILTIN_SKILLS: readonly BuiltinSkill[] = OBSIDIAN_SKILLS;

// Default-off is stored as an opt-out because older releases drop every other record,
// which would erase opt-ins synced from newer devices:
// https://github.com/Brevilabs/obsidian-copilot-private/issues/629
export const DEFAULT_BUILTIN_PREFERENCES: BuiltinPreferences = Object.freeze(
  Object.fromEntries(
    BUILTIN_SKILLS.flatMap(({ name, defaultPreference }) =>
      defaultPreference ? [[name, Object.freeze(defaultPreference)] as const] : []
    )
  )
);

export function isBuiltinSkillEnabledFor(
  settings: CopilotSettings,
  skillName: string,
  agentId: string
): boolean {
  const pref = settings.agentMode.skills.builtinPreferences?.[skillName];
  if (pref?.disabled || pref?.disabledAgents?.includes(agentId)) return false;
  return BUILTIN_SKILLS.some((skill) => skill.name === skillName);
}
