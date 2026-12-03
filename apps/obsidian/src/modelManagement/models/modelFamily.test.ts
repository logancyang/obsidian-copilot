import { compareModelNames, newestModelPerFamily } from "./modelFamily";

function models(names: string[]): Array<{ baseModelId: string; name: string }> {
  return names.map((name) => ({ baseModelId: `id:${name}`, name }));
}

function ids(names: string[]): string[] {
  return names.map((name) => `id:${name}`);
}

describe("modelFamily", () => {
  describe("newestModelPerFamily()", () => {
    it("keeps the highest version of each family of Codex models and drops the older ones", () => {
      const reported = models([
        "GPT-6.2-Sol",
        "GPT-6.2-Astra",
        "GPT-6.1 Terra",
        "GPT-6.1-Sol",
        "GPT-6-Astra",
        "GPT-6-Sol",
        "GPT-6-Luna",
        "GPT-5.6-Sol",
        "GPT-5.6-Terra",
        "GPT-5.6-Luna",
      ]);

      expect(newestModelPerFamily(reported)).toEqual(
        ids(["GPT-6.2-Sol", "GPT-6.2-Astra", "GPT-6.1 Terra", "GPT-6-Luna"])
      );
    });

    it("keeps Claude's newest Opus, Fable, Sonnet and Haiku plus its unversioned default", () => {
      const reported = models([
        "Default (recommended)",
        "Opus 5.5",
        "Fable 5.2",
        "Sonnet 5.5",
        "Haiku 5.5",
        "Fable 5.1",
        "Haiku 4.5",
        "Sonnet 5",
        "Opus 5",
        "Fable 5",
        "Opus 4.8",
        "Opus 4.7",
        "Opus 4.6",
        "Sonnet 4.6",
      ]);

      expect(newestModelPerFamily(reported)).toEqual(
        ids(["Default (recommended)", "Opus 5.5", "Fable 5.2", "Sonnet 5.5", "Haiku 5.5"])
      );
    });

    it("keeps a model from a family it has never seen when it is that family's only model", () => {
      expect(newestModelPerFamily(models(["GPT-7-Nova", "GPT-6.2-Sol", "GPT-6-Sol"]))).toEqual(
        ids(["GPT-7-Nova", "GPT-6.2-Sol"])
      );
    });

    it("treats spaces, hyphens and underscores in names as the same separator", () => {
      expect(
        newestModelPerFamily(models(["GPT-6.1 Terra", "GPT-5.6-Terra", "gpt_5_terra"]))
      ).toEqual(ids(["GPT-6.1 Terra"]));
    });

    it("compares versions numerically so 5.10 outranks 5.9", () => {
      expect(newestModelPerFamily(models(["Opus 5.9", "Opus 5.10"]))).toEqual(ids(["Opus 5.10"]));
    });

    it("keeps every model tied at a family's highest version, treating 6 and 6.0 as equal", () => {
      expect(newestModelPerFamily(models(["GPT-6 Sol", "GPT-6.0 Sol", "GPT-5 Sol"]))).toEqual(
        ids(["GPT-6 Sol", "GPT-6.0 Sol"])
      );
    });

    it("keeps every model whose name has no version, including an empty name (https://github.com/Brevilabs/obsidian-copilot-private/issues/1081)", () => {
      expect(newestModelPerFamily(models(["Big Pickle", "", "Small Gherkin"]))).toEqual(
        ids(["Big Pickle", "", "Small Gherkin"])
      );
    });

    it("returns nothing for an empty model list", () => {
      expect(newestModelPerFamily([])).toEqual([]);
    });
  });

  describe("compareModelNames()", () => {
    it("groups Claude models by model line, newest first, with the unversioned default in alphabetical place", () => {
      const names = [
        "Opus 4.6",
        "Haiku 4.5",
        "Fable 5.2",
        "Opus 5.5",
        "Default (recommended)",
        "Fable 5",
      ];

      expect([...names].sort(compareModelNames)).toEqual([
        "Default (recommended)",
        "Fable 5.2",
        "Fable 5",
        "Haiku 4.5",
        "Opus 5.5",
        "Opus 4.6",
      ]);
    });

    it("groups Codex models by tier even though the version comes before the tier name", () => {
      const names = [
        "GPT-5.6-Sol",
        "GPT-6-Astra",
        "GPT-6.1 Terra",
        "GPT-6.2-Sol",
        "GPT-6.2-Astra",
        "GPT-5.6-Terra",
      ];

      expect([...names].sort(compareModelNames)).toEqual([
        "GPT-6.2-Astra",
        "GPT-6-Astra",
        "GPT-6.2-Sol",
        "GPT-5.6-Sol",
        "GPT-6.1 Terra",
        "GPT-5.6-Terra",
      ]);
    });

    it("orders versions numerically so 5.10 comes before 5.9", () => {
      expect(["Opus 5.9", "Opus 5.10"].sort(compareModelNames)).toEqual(["Opus 5.10", "Opus 5.9"]);
    });

    it("treats names that differ only in case or separators as equal", () => {
      expect(compareModelNames("GPT-6 Sol", "gpt_6-sol")).toBe(0);
    });
  });
});
