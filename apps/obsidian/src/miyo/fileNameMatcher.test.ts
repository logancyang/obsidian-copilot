import {
  EMPTY_FILE_NAME_MATCHES,
  FileNameIndex,
  fuseWithFileNameMatches,
} from "@/miyo/fileNameMatcher";

function nameMatch(item: string, matchesEveryWord = false) {
  return { item, matchesEveryWord };
}

function matchedPaths(paths: string[], query: string): string[] {
  return new FileNameIndex(paths).match(query).map((match) => match.path);
}

describe("fileNameMatcher", () => {
  describe("FileNameIndex", () => {
    describe("match()", () => {
      it("lists files whose name contains a query word", () => {
        expect(
          matchedPaths(["People/Kowalczyk CRM.md", "Meetings/Weekly sync.md"], "kowalczyk")
        ).toEqual(["People/Kowalczyk CRM.md"]);
      });

      it("matches a name typed with one letter missing, wrong, or extra (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
        const paths = ["Meeting with Smith.md", "Market research summary.md"];

        expect(matchedPaths(paths, "smth")).toEqual(["Meeting with Smith.md"]);
        expect(matchedPaths(paths, "smyth")).toEqual(["Meeting with Smith.md"]);
        expect(matchedPaths(paths, "smitth")).toEqual(["Meeting with Smith.md"]);
      });

      it("matches a word typed with a doubled letter (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
        expect(matchedPaths(["Market research summary.md"], "marrket")).toEqual([
          "Market research summary.md",
        ]);
      });

      it("counts two swapped neighbouring letters as one mistake (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
        expect(matchedPaths(["Meeting with Smith.md"], "smtih")).toEqual(["Meeting with Smith.md"]);
      });

      it("allows two mistakes in a word of 8 letters or more but one in a shorter word (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
        const paths = ["Kowalczyk CRM.md", "Interview notes.md"];

        expect(matchedPaths(paths, "kowalcik")).toEqual(["Kowalczyk CRM.md"]);
        expect(matchedPaths(paths, "intrvew")).toEqual([]);
      });

      it("does not match a word that merely shares letters in order, so marku misses Market research summary (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
        expect(matchedPaths(["Market research summary.md"], "marku")).toEqual([]);
      });

      it("matches words of 3 letters or fewer only when spelled exactly, so short words do not flood the list (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
        const paths = ["Kowalczyk CRM.md", "CRT monitor.md", "Car insurance.md"];

        expect(matchedPaths(paths, "crm")).toEqual(["Kowalczyk CRM.md"]);
        expect(matchedPaths(paths, "rcm")).toEqual([]);
      });

      it("ranks a file matching a rare word, even misspelled, above files matching only a common one, also when the common word has a doubled letter (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
        const paths = [
          "Interview with Alice.md",
          "Interview with Bob.md",
          "Meeting with Kowalczyk.md",
          "Budget plan.md",
          "Travel log.md",
          "Reading list.md",
          "Weekly sync.md",
          "Project roadmap.md",
        ];

        expect(matchedPaths(paths, "kowalcyk interview")[0]).toBe("Meeting with Kowalczyk.md");
        const meetings = [
          "Weekly meeting.md",
          "Meeting prep.md",
          "Meeting notes.md",
          "Smith call.md",
          "Smith review.md",
          "Budget plan.md",
          "Travel log.md",
        ];
        expect(matchedPaths(meetings, "meeting smith")[0]).toBe("Smith call.md");
      });

      it("marks which matches contain every word of the query", () => {
        const matches = new FileNameIndex(["Kowalczyk CRM.md", "Meeting with Kowalczyk.md"]).match(
          "kowalcyk crm"
        );

        expect(matches.map(({ path, matchesEveryWord }) => [path, matchesEveryWord])).toEqual([
          ["Kowalczyk CRM.md", true],
          ["Meeting with Kowalczyk.md", false],
        ]);
      });

      it("ranks a file matching more of the query's words above one matching fewer", () => {
        const paths = ["Meeting with Kowalczyk.md", "Kowalczyk CRM.md"];

        expect(matchedPaths(paths, "kowalcyk crm")).toEqual([
          "Kowalczyk CRM.md",
          "Meeting with Kowalczyk.md",
        ]);
      });

      it("leaves out files whose name matches fewer than half the query's words, so a question's common words list no unrelated names (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
        const paths = ["Book notes - Working in Public.md", "Dim sum in Sheung Wan.md"];

        expect(matchedPaths(paths, "which notes mention dim sum in sheung wan")).toEqual([
          "Dim sum in Sheung Wan.md",
        ]);
      });

      it("ranks an exact spelling above a near one, also when the near one has two neighbouring letters swapped (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
        expect(matchedPaths(["Data model.md", "Date ideas.md"], "date")).toEqual([
          "Date ideas.md",
          "Data model.md",
        ]);
        expect(matchedPaths(["Dairy.md", "Diary 2026-12-07.md"], "diary")).toEqual([
          "Diary 2026-12-07.md",
          "Dairy.md",
        ]);
        const notes = Array.from({ length: 25 }, (_, i) => `Note ${i}.md`);
        const diaries = ["Diary 1.md", "Diary 2.md", "Diary 3.md"];
        expect(
          matchedPaths(["Dairy farm.md", "Dairy prices.md", ...diaries, ...notes], "diary").slice(
            0,
            3
          )
        ).toEqual(diaries);
      });

      it("matches only the file's own name, ignoring its folders and extension", () => {
        const paths = ["Kowalczyk/Notes.md", "Reports/Budget.pdf"];

        expect(matchedPaths(paths, "kowalczyk")).toEqual([]);
        expect(matchedPaths(paths, "pdf")).toEqual([]);
        expect(matchedPaths(paths, "budget")).toEqual(["Reports/Budget.pdf"]);
      });

      it("ignores letter case and punctuation in names and queries", () => {
        expect(matchedPaths(["Q3-planning_KOWALCZYK.md"], "Kowalczyk, planning!")).toEqual([
          "Q3-planning_KOWALCZYK.md",
        ]);
      });

      it("keeps vowel signs inside a word, so a Hindi word matches only names containing it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
        const paths = ["हिन्दी कविता.md", "नदी किनारे.md", "दिल्ली यात्रा.md"];

        expect(matchedPaths(paths, "हिन्दी")).toEqual(["हिन्दी कविता.md"]);
      });

      it("returns the shared empty list when no file name matches", () => {
        expect(new FileNameIndex(["Weekly sync.md"]).match("kowalczyk")).toBe(
          EMPTY_FILE_NAME_MATCHES
        );
        expect(new FileNameIndex(["Weekly sync.md"]).match("  ")).toBe(EMPTY_FILE_NAME_MATCHES);
      });
    });
  });

  describe("fuseWithFileNameMatches()", () => {
    it("keeps the search's first result first when files matching only some of the query's words are found by both (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
      const miyo = ["Marcus Aurelius", "Notes on calm", "How to meditate", "Reading list"];
      const fileNames = [
        nameMatch("Notes on calm"),
        nameMatch("How to meditate"),
        nameMatch("Reading list"),
      ];

      expect(fuseWithFileNameMatches(miyo, fileNames)).toEqual([
        "Marcus Aurelius",
        "Notes on calm",
        "How to meditate",
        "Reading list",
      ]);
    });

    it("puts a file whose name matches every query word above the search's first result when the search also found it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
      const miyo = ["Transcript", "Unrelated", "Kowalczyk CRM"];

      expect(fuseWithFileNameMatches(miyo, [nameMatch("Kowalczyk CRM", true)])).toEqual([
        "Kowalczyk CRM",
        "Transcript",
        "Unrelated",
      ]);
    });

    it("interleaves files only the file-name matches found, each after the search result of the same rank (https://github.com/Brevilabs/obsidian-copilot-private/issues/1096)", () => {
      const miyo = ["Transcript", "Unrelated A", "Unrelated B"];
      const fileNames = [nameMatch("Kowalczyk CRM", true), nameMatch("Meeting with Kowalczyk")];

      expect(fuseWithFileNameMatches(miyo, fileNames)).toEqual([
        "Transcript",
        "Kowalczyk CRM",
        "Unrelated A",
        "Meeting with Kowalczyk",
        "Unrelated B",
      ]);
    });

    it("lists the file-name matches when the search found nothing", () => {
      expect(fuseWithFileNameMatches([], [nameMatch("Meeting with Kowalczyk")])).toEqual([
        "Meeting with Kowalczyk",
      ]);
    });
  });
});
