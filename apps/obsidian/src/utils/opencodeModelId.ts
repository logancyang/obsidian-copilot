export const OPENCODE_ZEN_PROVIDER_ID = "opencode";

export function isOpencodeZenWireId(wireId: string): boolean {
  return wireId.startsWith(`${OPENCODE_ZEN_PROVIDER_ID}/`);
}

const OPENCODE_LOCAL_PROVIDER_IDS = new Set(["lmstudio", "ollama"]);

// opencode's built-in local providers default to a server on this computer.
// https://github.com/logancyang/obsidian-copilot/issues/2889
export function isOpencodeLocalProviderId(providerId: string): boolean {
  return OPENCODE_LOCAL_PROVIDER_IDS.has(providerId);
}
