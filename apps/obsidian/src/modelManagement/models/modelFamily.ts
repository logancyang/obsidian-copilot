export interface NamedModel {
  baseModelId: string;
  name: string;
}

const VERSION = /\d+(?:\.\d+)*/;

interface FamilyVersion {
  family: string;
  version: number[] | null;
}

function parseFamilyVersion(name: string): FamilyVersion {
  const match = VERSION.exec(name);
  return {
    family: name
      .toLowerCase()
      .replace(VERSION, "#")
      .replace(/[\s_-]+/g, " "),
    version: match ? match[0].split(".").map(Number) : null,
  };
}

function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function newestModelPerFamily(models: ReadonlyArray<NamedModel>): string[] {
  const entries = models.map((model) => ({ model, parsed: parseFamilyVersion(model.name) }));
  const newest = new Map<string, number[]>();
  for (const { parsed } of entries) {
    if (!parsed.version) continue;
    const best = newest.get(parsed.family);
    if (!best || compareVersions(parsed.version, best) > 0) {
      newest.set(parsed.family, parsed.version);
    }
  }
  return entries
    .filter(({ parsed }) => {
      // A name with no version can't be ranked, so it stays on rather than risk hiding the newest model.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1081
      if (!parsed.version) return true;
      const best = newest.get(parsed.family);
      return best !== undefined && compareVersions(parsed.version, best) === 0;
    })
    .map(({ model }) => model.baseModelId);
}

export function compareModelNames(a: string, b: string): number {
  const pa = parseFamilyVersion(a);
  const pb = parseFamilyVersion(b);
  if (pa.family !== pb.family) return pa.family < pb.family ? -1 : 1;
  return compareVersions(pb.version ?? [], pa.version ?? []);
}
