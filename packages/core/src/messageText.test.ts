import {
  cleanMessageForCopy,
  extractTextFromChunk,
  removeThinkTags,
} from "@copilot/core/messageText";

describe("messageText", () => {
  describe("extractTextFromChunk()", () => {
    it("returns string content as is", () => {
      expect(extractTextFromChunk("plain reply")).toBe("plain reply");
    });

    it("joins the text parts of an array of content parts and skips the others", () => {
      const content = [
        { type: "text", text: "Hello, " },
        { type: "image_url", image_url: "data:image/png;base64,AAAA" },
        { type: "text", text: "world" },
        { type: "text" },
      ];
      expect(extractTextFromChunk(content)).toBe("Hello, world");
    });

    it("returns an empty string for content that is neither a string nor an array", () => {
      expect(extractTextFromChunk(undefined)).toBe("");
      expect(extractTextFromChunk({ text: "not a part list" })).toBe("");
    });
  });

  describe("removeThinkTags()", () => {
    it("removes complete think blocks, including multi-line content with inner tags", () => {
      const input = `Main text <think>
I need to consider:
- Point 1
<inner>nested content</inner>
</think> Final text`;
      expect(removeThinkTags(input)).toBe("Main text  Final text");
    });

    it("removes every think block in the text", () => {
      const input = "Text <think>First thought</think> middle <think>Second thought</think> end";
      expect(removeThinkTags(input)).toBe("Text  middle  end");
    });

    it("drops an unclosed think block while it is still streaming", () => {
      const input = "Before content <think>Partial thought that is still being";
      expect(removeThinkTags(input)).toBe("Before content");
    });

    it("removes an empty think block", () => {
      expect(removeThinkTags("Text <think></think> more text")).toBe("Text  more text");
    });

    it("keeps the text around a think block at the start or end", () => {
      expect(removeThinkTags("<think>Initial thoughts</think>Main content here")).toBe(
        "Main content here"
      );
      expect(removeThinkTags("Main content here<think>Final thoughts</think>")).toBe(
        "Main content here"
      );
    });

    it("returns text without think blocks unchanged apart from trimming", () => {
      expect(removeThinkTags("  regular text  ")).toBe("regular text");
      expect(removeThinkTags("  <think>content</think>  ")).toBe("");
    });
  });

  describe("cleanMessageForCopy()", () => {
    it("preserves normal Markdown content", () => {
      const input = `# Heading
This is a normal message with:
- Bullet points
- Code blocks: \`const x = 1;\`
- **Bold** and *italic* text

\`\`\`javascript
function test() {
  return true;
}
\`\`\`

More content here.`;
      expect(cleanMessageForCopy(input)).toBe(input);
    });

    it("removes multi-line think blocks", () => {
      const input = "Start\n<think>\nLine 1 of thought\nLine 2 of thought\n</think>\nEnd";
      expect(cleanMessageForCopy(input)).toBe("Start\n\nEnd");
    });

    it("removes writeFile blocks wrapped in an xml code fence", () => {
      const input = `Some text before
\`\`\`xml
<writeFile>
<path>test.md</path>
<content>File content here</content>
</writeFile>
\`\`\`
Some text after`;
      expect(cleanMessageForCopy(input)).toBe("Some text before\n\nSome text after");
    });

    it("removes standalone writeFile blocks", () => {
      const input = `Text before
<writeFile>
<path>test.md</path>
<content>File content</content>
</writeFile>
Text after`;
      expect(cleanMessageForCopy(input)).toBe("Text before\n\nText after");
    });

    it("removes tool call markers together with the text they wrap", () => {
      const input =
        "Before\n<!--TOOL_CALL_START:123:localSearch:Local Search:🔍::true-->Searching...<!--TOOL_CALL_END:123:Found 5 results-->\nAfter";
      expect(cleanMessageForCopy(input)).toBe("Before\n\nAfter");
    });

    it("removes agent reasoning markers and keeps the surrounding text", () => {
      const input = `Some intro text
<!--AGENT_REASONING:collapsed:5:["Searching notes"]-->
Here is the actual response.`;
      expect(cleanMessageForCopy(input)).toBe("Some intro text\n\nHere is the actual response.");
    });

    it("removes agent reasoning markers whose step summaries contain -->", () => {
      const input = `<!--AGENT_REASONING:complete:8:["Step with --> inside"]-->Actual response.`;
      expect(cleanMessageForCopy(input)).toBe("Actual response.");
    });

    it("removes every kind of block when several appear in one message", () => {
      const input = `Start of message
<think>First thought</think>
Middle part
<writeFile><path>file.md</path><content>content</content></writeFile>
<!--TOOL_CALL_START:456:webSearch:Web Search:🌐::false-->Searching web<!--TOOL_CALL_END:456:Results-->
End of message`;
      expect(cleanMessageForCopy(input)).toBe("Start of message\n\nMiddle part\n\nEnd of message");
    });

    it("collapses runs of blank lines to a single blank line", () => {
      expect(cleanMessageForCopy("Text\n\n\n\n\nMore text")).toBe("Text\n\nMore text");
    });

    it("trims leading and trailing whitespace", () => {
      expect(cleanMessageForCopy("\n\n  Content with spaces  \n\n")).toBe("Content with spaces");
    });

    it("returns an empty string for an empty message or one made only of removable blocks", () => {
      expect(cleanMessageForCopy("")).toBe("");
      expect(cleanMessageForCopy("<think>Only a thought</think>")).toBe("");
    });
  });
});
