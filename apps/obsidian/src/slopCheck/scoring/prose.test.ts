import {
  endsSentence,
  hanCount,
  isCovered,
  overlaps,
  splitSentences,
  textLang,
  toProse,
  toSource,
  wordCount,
} from "@/slopCheck/scoring/prose";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1185";

const blocksOf = (markdown: string) => {
  const blocks: string[][] = [];
  for (const { text, block } of toProse(markdown).lines) (blocks[block] ??= []).push(text);
  return blocks.filter(Boolean);
};

const sourceOf = (markdown: string, words: string) => {
  const prose = toProse(markdown);
  const from = prose.text.indexOf(words);
  expect(from).not.toBe(-1);
  const source = toSource(prose, { from, to: from + words.length });
  return markdown.slice(source.from, source.to);
};

describe("prose", () => {
  describe("toProse()", () => {
    it("reads English and Chinese paragraphs as sentences", () => {
      expect(blocksOf("One here. Two there!\n\nThree.")).toEqual([
        ["One here.", "Two there!"],
        ["Three."],
      ]);
      expect(blocksOf("先说结论：很美。下场之后，最难的不是技术。")).toEqual([
        ["先说结论：很美。", "下场之后，最难的不是技术。"],
      ]);
    });

    it("leaves out properties, headings, code, tables, other people's quotes and tags", () => {
      expect(
        blocksOf("---\ntitle: x\n---\n# Heading\nBody text.\n```js\nrun()\n```\nAfter.")
      ).toEqual([["Body text."], ["After."]]);
      expect(blocksOf("| a | b |\n|---|---|\n| delve | into |")).toEqual([]);
      expect(blocksOf("> Someone else said this.\n\nMine.")).toEqual([["Mine."]]);
      expect(blocksOf("#todo Call Dana about #work/budget today.")).toEqual([
        ["Call Dana about today."],
      ]);
    });

    it.each([
      ["a list item", "- Run this.\n  ```js\n  key = one\n  ```\n- Done."],
      ["a numbered item, indented by a tab", "1. Run this.\n\t~~~\n\tkey = one\n\t~~~\n2. Done."],
      ["the first line of a list item", "Run this.\n- ```\n  key = one\n  ```\n- Done."],
      ["a callout", "> [!tip] T\n> Run this.\n> ```js\n> key = one\n> ```\n> Done."],
      [
        "a paragraph's place, indented by four spaces",
        "Run this.\n\n    key = one\n\n    two\n\nDone.",
      ],
      ["a paragraph's place, indented by a tab", "Run this.\n\n\tkey = one\n\nDone."],
      ["a list item, indented past its text", "- Run this.\n\n      key = one\n\nDone."],
      [
        "a longer fence that shows a shorter one",
        "Run this.\n````\n```\nkey = one\n```\n````\nDone.",
      ],
    ])(`never takes code for sentences when it stands in %s (${ISSUE})`, (_place, markdown) => {
      expect(blocksOf(markdown).flat()).toEqual(["Run this.", "Done."]);
    });

    it.each([
      ["a table without outer pipes", "Mine.\nName | Value\n--- | ---\nkey | one\n\nDone."],
      ["a table in a list item", "- Mine.\n\n  Name | Value\n  :--- | ---:\n  key | one\n\nDone."],
      ["a table with one column", "Mine.\n\n| Value |\n| --- |\n| one |\n\nDone."],
      ["an HTML table", "Mine.\n\n<table><tr><td>one</td></tr></table>\n\nDone."],
      ["an HTML code block", "Mine.\n\n<pre>\nkey = one\n</pre>\n\nDone."],
      ["HTML code in a sentence", "Mine<code> one</code>. Done."],
      ["code that holds a backtick", "Mine`` a ` one``. Done."],
      ["code that wraps onto a second line", "Mine.\n`key =\none`\n\nDone."],
      ["properties with a space after the dashes", "--- \nkey: one\n--- \nMine. Done."],
    ])(`never takes %s for sentences (${ISSUE})`, (_what, markdown) => {
      expect(blocksOf(markdown).flat()).toEqual(["Mine.", "Done."]);
    });

    it("rates the paragraphs around a backtick that no other backtick closes", () => {
      expect(blocksOf("Press ` first.\n\nMine. Press ` again.").flat()).toEqual([
        "Press ` first.",
        "Mine.",
        "Press ` again.",
      ]);
    });

    it("rates a sentence with a pipe in it, and one with a renamed link above a rule", () => {
      expect(blocksOf("Pick tea | coffee.\n\nSee [[Note|here]].\n\n---\n\nMine.").flat()).toEqual([
        "Pick tea | coffee.",
        "See here.",
        "Mine.",
      ]);
    });

    it("keeps rating after an empty code block and after inline code between three backticks", () => {
      expect(blocksOf("```\n```\nMine.")).toEqual([["Mine."]]);
      expect(blocksOf("```run()``` starts it.\n\nMine.")).toEqual([["starts it."], ["Mine."]]);
    });

    it.each([
      ["its next line", "> Theirs.\nStill theirs.\n\nMine."],
      ["a line under a quoted item", "> - Theirs.\nStill theirs.\n\nMine."],
      ["a line under a quoted heading", "> # Theirs\nStill theirs.\n\nMine."],
      ["a line under an empty quoted one", "> Theirs.\n>\nStill theirs.\n\nMine."],
    ])(`leaves out all of a quote when %s has no ">" (${ISSUE})`, (_place, markdown) => {
      expect(blocksOf(markdown)).toEqual([["Mine."]]);
    });

    it.each([
      ["a callout", "> [!note] T\n> Mine.\n> > Theirs.\n> Still theirs."],
      ["a list item", "- > Theirs.\n  > Still theirs.\n- Mine."],
      ["a numbered item in a callout", "> [!note] T\n> 1. > Theirs.\n>\n> Mine."],
      ["a list item right below a callout", "> [!note] T\n> Mine.\n- > Theirs."],
    ])(`leaves out a quote inside %s (${ISSUE})`, (_place, markdown) => {
      expect(blocksOf(markdown)).toEqual([["Mine."]]);
    });

    it.each([
      ["inside someone's quote", "> > [!note] T\n> > Theirs.\n\nMine."],
      ["that starts in the middle of a quote", "> Theirs.\n> [!note] T\n> Theirs.\n\nMine."],
    ])(`leaves out a callout %s (${ISSUE})`, (_place, markdown) => {
      expect(blocksOf(markdown)).toEqual([["Mine."]]);
    });

    it(`rates the writer's words in a callout inside another callout or a list item (${ISSUE})`, () => {
      expect(blocksOf("> [!note] T\n> Mine.\n> > [!tip] T\n> > Mine too.").flat()).toEqual([
        "Mine.",
        "Mine too.",
      ]);
      expect(blocksOf("- > [!note] T\n  > Mine.")).toEqual([["Mine."]]);
    });

    it(`goes on rating after a code block in a list item's quote (${ISSUE})`, () => {
      expect(blocksOf("- > ```\n  > key = one\n  > ```\n- Mine.")).toEqual([["Mine."]]);
    });

    it.each([
      ["a heading", "> Theirs.\n# Heading\nMine."],
      ["a rule", "> Theirs.\n---\nMine."],
      ["a code block", "> Theirs.\n```\nkey = one\n```\nMine."],
      ["a list item", "> Theirs.\n- Mine."],
    ])(`rates the writer's words again after %s ends a quote (${ISSUE})`, (_end, markdown) => {
      expect(blocksOf(markdown)).toEqual([["Mine."]]);
    });

    it.each(["**TL;DR**", "__Key points__", "**第一步：准备**", "> [!tip] T\n> **Why it works**"])(
      `leaves out a title written as a bold line: %s (${ISSUE})`,
      (title) => {
        expect(blocksOf(`${title}\n\nMine. Done.`)).toEqual([["Mine.", "Done."]]);
      }
    );

    it.each(["**This is the end.**", "**不是终点，而是起点**", "**One** and **two**", "- **One**"])(
      `still reads a bold line that is more than a title: %s (${ISSUE})`,
      (line) => {
        expect(blocksOf(line)).toEqual([[line.replace(/^- |\*/g, "")]]);
      }
    );

    it("leaves out headings and tables inside a callout", () => {
      expect(
        blocksOf("> [!note] T\n> ## Heading\n> Mine.\n> | a | b |\n> |---|---|\n> | c | d |")
      ).toEqual([["Mine."]]);
    });

    it("rates paragraphs and nested items that are indented because they belong to a list item", () => {
      expect(
        blocksOf("1. First.\n\n    More on it.\n\n    - Nested.\n\n        More on that.\n\nMine.")
      ).toEqual([["First."], ["More on it."], ["Nested."], ["More on that."], ["Mine."]]);
    });

    it("rates the writer's own words in callouts and list items", () => {
      expect(blocksOf("> [!note] Title\n> My own words.")).toEqual([["My own words."]]);
      expect(blocksOf("- first item\n- second item")).toEqual([["first item"], ["second item"]]);
    });

    it(`reads a note of two million characters, which once ran out of memory (${ISSUE})`, () => {
      const paragraph = "The shop opens at nine. Bring your card, and ask for Dana at the desk.";
      const { text, offsets, lines } = toProse(`${paragraph}\n\n`.repeat(28_000));
      expect(lines).toHaveLength(56_000);
      expect(offsets).toHaveLength(text.length);
    });

    it(`reads a transcript pasted as one paragraph of 400,000 characters (${ISSUE})`, () => {
      const { lines } = toProse("The shop opens at nine. ".repeat(17_000));
      expect(lines).toHaveLength(17_000);
    });

    it("drops emphasis marks but keeps stars and underscores that belong to the words", () => {
      expect(blocksOf("It is *really* **big**, 3 * 4, snake_case.")).toEqual([
        ["It is really big, 3 * 4, snake_case."],
      ]);
    });
  });

  describe("toSource()", () => {
    it("maps a place in the prose back to the Markdown it came from", () => {
      expect(sourceOf("我们要**深入**探讨这件事。", "深入探讨")).toBe("深入**探讨");
      expect(
        sourceOf("See [the guide](https://x.y/z) and [[Note|my alias]] now.", "my alias")
      ).toBe("my alias");
      expect(sourceOf("😀 emoji first, then delve into it.", "delve into")).toBe("delve into");
      expect(sourceOf("code `delve into` then delve into", "delve into")).toBe("delve into");
    });
  });

  describe("splitSentences()", () => {
    it("does not end a sentence at an abbreviation, a number or a trailing thought", () => {
      const text = "Dr. Smith paid $3.50 for v1.2. Then he left. Wait... what?";
      expect(splitSentences(text).map(({ from, to }) => text.slice(from, to))).toEqual([
        "Dr. Smith paid $3.50 for v1.2.",
        "Then he left.",
        "Wait... what?",
      ]);
    });

    it("keeps a closing quote with its sentence", () => {
      const text = "他说：“你好。”然后走了。";
      expect(splitSentences(text).map(({ from, to }) => text.slice(from, to))).toEqual([
        "他说：“你好。”",
        "然后走了。",
      ]);
    });
  });

  describe("endsSentence()", () => {
    it("tells the stop after a title or initial from the end of a sentence", () => {
      const stopsIn = (text: string) =>
        [...text.matchAll(/\.|。/g)].map((stop) => endsSentence(text, stop));
      expect(stopsIn("Mr. Smith met J. Doe.")).toEqual([false, false, true]);
      expect(stopsIn("我回家了。")).toEqual([true]);
    });
  });

  describe("textLang()", () => {
    it("calls a text Chinese when more than a quarter of it is Chinese characters", () => {
      expect(textLang("我们用 Obsidian 写笔记")).toBe("zh");
      expect(textLang("The word 笔记 means note.")).toBe("en");
    });
  });

  describe("isCovered()", () => {
    it(`refuses a note that is mostly in another language (${ISSUE})`, () => {
      const german = "Die Besprechung wurde auf Donnerstag verschoben, weil der Raum frei ist. ";
      const russian = "Мы перенесли встречу на четверг, потому что комната свободна. ";
      expect(isCovered(german.repeat(6))).toBe(false);
      expect(isCovered(russian.repeat(8))).toBe(false);
    });

    it("covers English, Chinese and texts too short to tell", () => {
      expect(
        isCovered("We moved the meeting to Thursday because the room is free. ".repeat(8))
      ).toBe(true);
      expect(isCovered("我们把周会挪到了周四，因为会议室到中午都空着。".repeat(20))).toBe(true);
      expect(isCovered("Guten Tag.")).toBe(true);
    });
  });

  describe("overlaps()", () => {
    it("is true only when two places share a character", () => {
      expect(overlaps({ from: 0, to: 5 }, { from: 4, to: 9 })).toBe(true);
      expect(overlaps({ from: 0, to: 5 }, { from: 5, to: 9 })).toBe(false);
    });
  });

  describe("hanCount()", () => {
    it("counts Chinese characters without punctuation", () => {
      expect(hanCount("你好，world。")).toBe(2);
    });
  });

  describe("wordCount()", () => {
    it("counts a contraction as one word", () => {
      expect(wordCount("It isn’t late, 你好.")).toBe(3);
    });
  });
});
