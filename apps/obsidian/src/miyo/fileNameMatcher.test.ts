import { fuseWithFileNameMatches, rankFileNames } from "@/miyo/fileNameMatcher";

function named(...basenames: string[]) {
  return basenames.map((basename) => ({ basename }));
}

function rankedNames(basenames: string[], query: string): string[] {
  return rankFileNames(named(...basenames), query).map(({ basename }) => basename);
}

describe("fileNameMatcher", () => {
  describe("rankFileNames()", () => {
    it("lists the files whose name fuzzy-matches the query, closest match first", () => {
      expect(
        rankedNames(["Markus Kowalczyk CRM", "Weekly sync", "Kowalczyk CRM"], "kowalczyk crm")
      ).toEqual(["Kowalczyk CRM", "Markus Kowalczyk CRM"]);
    });

    it("matches a query that is part of a longer word in the name (https://github.com/Brevilabs/obsidian-copilot-private/issues/1151)", () => {
      expect(rankedNames(["008 mrbrannigan@example.com", "Weekly sync"], "BRANNIGAN")).toEqual([
        "008 mrbrannigan@example.com",
      ]);
    });

    it("matches a name typed with a letter missing (https://github.com/Brevilabs/obsidian-copilot-private/issues/1151)", () => {
      expect(rankedNames(["Kowalczyk CRM", "Pavlova recipe"], "kowalcyk crm")).toEqual([
        "Kowalczyk CRM",
      ]);
    });

    it("lists nothing when no name holds the query's letters in order", () => {
      expect(rankedNames(["Kowalczyk CRM"], "crm kowalczyk")).toEqual([]);
    });
  });

  describe("fuseWithFileNameMatches()", () => {
    it("puts a file both the search and its name found above the search's first result (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
      const miyo = ["Transcript", "Unrelated", "Kowalczyk CRM"];

      expect(fuseWithFileNameMatches(miyo, ["Kowalczyk CRM"])).toEqual([
        "Kowalczyk CRM",
        "Transcript",
        "Unrelated",
      ]);
    });

    it("interleaves files only their names found, each after the search result of the same rank (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
      const miyo = ["Transcript", "Unrelated A", "Unrelated B"];

      expect(fuseWithFileNameMatches(miyo, ["Kowalczyk CRM", "Meeting with Kowalczyk"])).toEqual([
        "Transcript",
        "Kowalczyk CRM",
        "Unrelated A",
        "Meeting with Kowalczyk",
        "Unrelated B",
      ]);
    });

    it("lists the file-name matches when the search found nothing", () => {
      expect(fuseWithFileNameMatches([], ["Meeting with Kowalczyk"])).toEqual([
        "Meeting with Kowalczyk",
      ]);
    });
  });
});
