import type { ModelEntry } from "@/agentMode/session/types";

const VERSION = /\d+(?:\.\d+)*/;

interface FamilyVersion {
  family: string;
  version: number[];
}

function parseFamilyVersion(name: string): FamilyVersion | null {
  const match = VERSION.exec(name);
  if (!match) return null;
  return {
    family: name
      .toLowerCase()
      .replace(VERSION, "#")
      .replace(/[\s_-]+/g, " "),
    version: match[0].split(".").map(Number),
  };
}

function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function newestModelPerFamily(
  models: ReadonlyArray<Pick<ModelEntry, "baseModelId" | "name">>
): string[] {
  const entries = models.map((model) => ({ model, parsed: parseFamilyVersion(model.name) }));
  const newest = new Map<string, number[]>();
  for (const { parsed: p } of entries) {
    if (!p) continue;
    const best = newest.get(p.family);
    if (!best || compareVersions(p.version, best) > 0) newest.set(p.family, p.version);
  }
  return entries
    .filter(({ parsed: p }) => {
      // A name with no version can't be ranked, so it stays on rather than risk hiding the newest model.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1081
      if (!p) return true;
      const best = newest.get(p.family);
      return best !== undefined && compareVersions(p.version, best) === 0;
    })
    .map(({ model }) => model.baseModelId);
}
