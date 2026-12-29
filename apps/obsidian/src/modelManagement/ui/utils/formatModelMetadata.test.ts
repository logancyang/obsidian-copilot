import { formatContextWindow, formatReleaseDate, parseContextWindow } from "./formatModelMetadata";

describe("formatModelMetadata", () => {
  describe("formatContextWindow()", () => {
    it("returns an empty string for a missing or zero context window", () => {
      expect(formatContextWindow(undefined)).toBe("");
      expect(formatContextWindow(0)).toBe("");
    });

    it("shows a context window below 1000 as the plain number", () => {
      expect(formatContextWindow(512)).toBe("512");
    });

    it("shows thousands as a rounded K value", () => {
      expect(formatContextWindow(1000)).toBe("1K");
      expect(formatContextWindow(128000)).toBe("128K");
      expect(formatContextWindow(200000)).toBe("200K");
    });

    it("shows millions as an M value without a trailing .0", () => {
      expect(formatContextWindow(1_000_000)).toBe("1M");
      expect(formatContextWindow(1_500_000)).toBe("1.5M");
      expect(formatContextWindow(2_000_000)).toBe("2M");
    });
  });

  describe("parseContextWindow()", () => {
    it.each([
      ["128000", 128000],
      ["128,000", 128000],
      ["128k", 128000],
      [" 128 K ", 128000],
      ["1.5M", 1500000],
    ])(
      "https://github.com/logancyang/obsidian-copilot/issues/5014 reads %s as %d tokens",
      (text, tokens) => {
        expect(parseContextWindow(text)).toBe(tokens);
      }
    );

    it("https://github.com/logancyang/obsidian-copilot/issues/5014 reads a blank field as no context window set", () => {
      expect(parseContextWindow("  ")).toBeUndefined();
    });

    it.each(["big", "-5", "0", "k", "128"])(
      "https://github.com/logancyang/obsidian-copilot/issues/5014 rejects %s, which is no usable size in tokens",
      (text) => {
        expect(parseContextWindow(text)).toBeNull();
      }
    );
  });

  describe("formatReleaseDate()", () => {
    it("returns an empty string for a missing or unparseable date", () => {
      expect(formatReleaseDate(undefined)).toBe("");
      expect(formatReleaseDate("")).toBe("");
      expect(formatReleaseDate("not-a-date")).toBe("");
    });

    it("formats an ISO date as short month and 2-digit year without shifting first-of-month dates in any timezone", () => {
      expect(formatReleaseDate("2025-09-01")).toBe("Sep 25");
      expect(formatReleaseDate("2025-01-01")).toBe("Jan 25");
    });
  });
});
