const CITATION_RULES = `CITATION RULES:
1. START with [^1] and increment sequentially ([^1], [^2], [^3], etc.) with NO gaps
2. BE SELECTIVE: ONLY cite when introducing NEW factual claims, specific data, or direct quotes from sources
3. IMPORTANT: Do NOT cite every sentence or bullet point. This creates clutter and poor readability.
4. DO NOT cite for:
   - General knowledge or common facts
   - Your own analysis or synthesis
   - Transitional or concluding statements
   - Every single sentence (AVOID CITATION CLUTTER - aim for 1-3 citations per paragraph maximum)
5. Citations are for SOURCE ATTRIBUTION, not for proving every statement
6. GOOD: One citation per key concept. BAD: Citation after every sentence.
7. Place citations immediately after the specific claim: "The study found X [^1]" not "The study found X. [^1]"
8. Do not reuse any bracketed numbers that appear inside the source content itself
9. If multiple source chunks come from the same document, cite each relevant chunk separately (e.g., [^1] and [^2] can both be from the same document title)
10. End with '#### Sources' section containing: [^n]: [[Title]] (one per line, matching citation order)`;

const WEB_CITATION_RULES = `WEB CITATION RULES:
1. START with [^1] and increment sequentially ([^1], [^2], [^3], etc.) with NO gaps
2. Cite ONLY when introducing new factual claims, statistics, or direct quotes from the search results
3. After every cited claim, place the corresponding footnote immediately after the sentence ("The study found X [^1]")
4. End with '#### Sources' and provide definitions EXACTLY in this format: [^n]: [Short Title](URL)

IMPORTANT: Each source definition must follow this exact pattern:
- Start with [^n]: (where n is the citation number)
- Follow with [Title](URL) where Title is SHORT (2-5 words) and wrapped in square brackets
- Example: [^1]: [Paul Graham Essay](https://paulgraham.com/wealth.html)
- DO NOT write long descriptions - keep titles concise`;

export function getLocalSearchGuidance(
  sourceCatalog: string[],
  enableInlineCitations: boolean = true
): string {
  if (!enableInlineCitations) {
    return `

<guidance>
IMAGE INCLUSION:
When the retrieved documents contain relevant images (in formats like ![alt](image.png) or ![[image.png]]), include them in your response at appropriate locations using their exact original markdown format from the source.

Source Catalog (for reference only):
${sourceCatalog.join("\n")}
</guidance>`;
  }

  return `

<guidance>
${CITATION_RULES}

IMAGE INCLUSION:
When the retrieved documents contain relevant images (in formats like ![alt](image.png) or ![[image.png]]), include them in your response at appropriate locations using their exact original markdown format from the source.

Source Catalog (for reference only):
${sourceCatalog.join("\n")}
</guidance>`;
}

export function getCitationFormatReminder(enableInlineCitations: boolean): string | null {
  if (!enableInlineCitations) return null;
  return "REMINDER: End your response with an '#### Sources' section listing each cited source as [^n]: [[Title]], numbered sequentially from [^1].";
}

const MAX_FALLBACK_SOURCES = 20;

export function addFallbackSources(
  response: string | null | undefined,
  sources: { title?: string; path?: string }[],
  enableInlineCitations: boolean = true
): string {
  if (!enableInlineCitations) {
    return response || "";
  }

  if (!sources?.length || !response) {
    return response || "";
  }

  if (hasExistingCitations(response)) {
    return response;
  }

  const sourcesList = sources
    .slice(0, MAX_FALLBACK_SOURCES)
    .map((s, i) => {
      const title = (s.title || s.path || "Untitled").replace(/^\[\[|\]\]$/g, "");
      return `[^${i + 1}]: [[${title}]]`;
    })
    .join("\n");

  return `${response}\n\n#### Sources:\n\n${sourcesList}`;
}

export function sanitizeContentForCitations(text: string | null | undefined): string {
  if (!text) return "";

  let out = text.replace(/\[\^\d+\]/g, "");

  out = out.replace(/\[(\d+(?:\s*,\s*\d+)*)\](?!\()/g, "");

  out = out.replace(/^\s*\[\^\d+\]:.*$/gm, "");

  return out;
}

export function hasExistingCitations(response: string | null | undefined): boolean {
  const content = response || "";
  const hasMarkdownHeading = /(^|\n)\s*#{1,6}\s*Sources\b/i.test(content);
  const hasPlainLabel = /(^|\n)\s*Sources\s*(?:[:-]\s*)?(\n|$)/i.test(content);
  const hasSummaryTag = /<summary[^>]*>\s*Sources\s*<\/summary>/i.test(content);
  const hasFootnoteDefinitions = /(^|\n)\s*\[\^\d+\]:\s*/.test(content);
  return hasMarkdownHeading || hasPlainLabel || hasSummaryTag || hasFootnoteDefinitions;
}

export function getWebSearchCitationInstructions(enableInlineCitations: boolean = true): string {
  if (!enableInlineCitations) {
    return "";
  }

  return `\n\n${WEB_CITATION_RULES}`;
}

export interface SourceCatalogEntry {
  title: string;
  path: string;
}

export function formatSourceCatalog(sources: SourceCatalogEntry[]): string[] {
  return sources.map((source) => {
    const title = source.title || source.path || "Untitled";
    const path = source.path || title;
    return `- [[${title}]] (${path})`;
  });
}
