import { processInlineCitations } from "./inlineCitations";

const citation = (label: string) => `<span class="copilot-citation-ref">[${label}]</span>`;

const sourcesDetails = (items: string[]) =>
  "\n\n<br/>\n" +
  '<details class="copilot-sources"><summary class="copilot-sources__summary">Sources</summary>\n' +
  '<ul class="copilot-sources__list">\n' +
  items
    .map(
      (html, index) =>
        `<li class="copilot-sources__item"><span class="copilot-sources__index">[${index + 1}]</span><span class="copilot-sources__text">${html}</span></li>`
    )
    .join("\n") +
  "\n</ul>\n</details>";

describe("inlineCitations", () => {
  describe("processInlineCitations()", () => {
    it("numbers footnote citations by first mention and folds the sources into a collapsible list", () => {
      const reply =
        "Cats sleep a lot [^2]. They also purr [^1].\n\n#### Sources\n" +
        "[^1]: [[Purring]]\n[^2]: [Sleep Study](https://example.com/sleep)";

      expect(processInlineCitations(reply)).toBe(
        `Cats sleep a lot ${citation("1")} They also purr ${citation("2")}` +
          sourcesDetails(['<a href="https://example.com/sleep">Sleep Study</a>', "[[Purring]]"])
      );
    });

    it("lists a note cited twice once and points both citations at it", () => {
      const reply = "Fact one [^1]. Fact two [^2].\n\n#### Sources\n[^1]: [[Cats]]\n[^2]: [[Cats]]";

      expect(processInlineCitations(reply)).toBe(
        `Fact one ${citation("1")} Fact two ${citation("1")}` + sourcesDetails(["[[Cats]]"])
      );
    });

    it("numbers a plain sources list in order and escapes text that is not a link", () => {
      const reply = "An answer.\n\nSources:\n- First <source>\n- [Site](https://example.com)";

      expect(processInlineCitations(reply)).toBe(
        "An answer." +
          sourcesDetails(["First &lt;source&gt;", '<a href="https://example.com">Site</a>'])
      );
    });

    it("returns a reply with no sources section unchanged", () => {
      expect(processInlineCitations("Plain answer with no sources.")).toBe(
        "Plain answer with no sources."
      );
    });

    it("returns the reply unchanged when inline citations are turned off", () => {
      const reply = "Cats purr [^1].\n\n#### Sources\n[^1]: [[Purring]]";

      expect(processInlineCitations(reply, false)).toBe(reply);
    });
  });
});
