export function diffTargetPaths(
  outputs: ReadonlyArray<{ type: string; path?: string | null }> | null | undefined
): string[] {
  const paths = new Set<string>();
  for (const output of outputs ?? []) {
    if (output.type === "diff" && typeof output.path === "string" && output.path.length > 0) {
      paths.add(output.path);
    }
  }
  return [...paths];
}
