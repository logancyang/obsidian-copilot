import type { Answer, FoundPattern } from "@/slopCheck/scoring/scoreNote";
import type { SlopCheckFailure } from "@/slopCheck/ui/slopCheckState";
import { withTimeout } from "@/utils";

const PATTERNS: Record<FoundPattern, string> = {
  contrast:
    'Knocks down an idea to make the real point look bigger. The two halves can sit in one sentence or two, in either order, with or without a "not".',
  turn: "Stages a change of mind or a late discovery, so an ordinary opinion sounds hard won.",
  line: "A sentence built to be quoted or to sound momentous: a tidy general truth, or a short declaration that something matters or changes everything.",
  weighty:
    "Words grander or heavier than the facts they carry. That covers stacked ornate language, and the stock AI words that make a plain remark sound important.",
  candour:
    "Performs honesty: tells the reader that what follows is honest, plain or uncomfortable.",
  setup: "Announces that a point is coming before making it, or asks a question only to answer it.",
  comfort: "Soothes the reader with warmth nobody asked for, as if holding them.",
  threes:
    "Items or clauses lined up in matching form by reflex, most often three, when the content does not need the list.",
  image: "A comparison or picture that adds nothing or does not fit the thing it describes.",
  depth: "Claims to reach the essence or the hidden logic of something without showing any.",
  ending: "Closes the piece on uplift, a moral or a look to the future that the text did not earn.",
  transition: "A stock connector that carries no meaning.",
  tail: "A clause tacked on the end that explains why the fact is important.",
};
const CRITERIA = {
  plain: "Says something plainly. None of the other options fits.",
  ...PATTERNS,
};

export const SENTENCES_PER_REQUEST = 80;
// Chosen in the research on practice sentences and on people's own writing. A lower bar marks more of what people wrote.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const SURE_ENOUGH = 0.85;
const TIMEOUT_MS = 15_000;

interface Choice {
  probabilities: Record<keyof typeof CRITERIA, number>;
}

export interface JevClient {
  broca(
    state: { lines: Record<string, string> },
    questions: Record<string, { type: "choice"; instructions: string; criteria: typeof CRITERIA }>
  ): Promise<Record<string, Choice>>;
}

const idOf = (line: number) => `L${line + 1}`;

function readChoice({ probabilities }: Choice): Answer {
  const sure = 1 - probabilities.plain;
  if (sure < SURE_ENOUGH) return { pattern: null, sure };
  const patterns = Object.keys(PATTERNS) as FoundPattern[];
  const pattern = patterns.reduce((best, next) =>
    probabilities[next] > probabilities[best] ? next : best
  );
  return { pattern, sure };
}

export async function askJev(
  client: JevClient,
  sentences: readonly string[],
  which: readonly number[]
): Promise<Answer[]> {
  const lines = Object.fromEntries(sentences.map((text, line) => [idOf(line), text]));
  const questions = Object.fromEntries(
    which.map((line) => [
      idOf(line),
      {
        type: "choice" as const,
        instructions: `What does the writer do in \`lines.${idOf(line)}\`?`,
        criteria: CRITERIA,
      },
    ])
  );
  const choices = await withTimeout(
    () => client.broca({ lines }, questions),
    TIMEOUT_MS,
    "AI slop check"
  );
  return which.map((line) => readChoice(choices[idOf(line)]));
}

// Brevilabs passes on the HTTP status of the company that runs Jev, so only the error code in its answer tells a refused license or a used-up limit from an outage there.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
export function failureOf(error: unknown): SlopCheckFailure {
  switch (error instanceof Error && error.name) {
    case "FORBIDDEN":
    case "MissingPlusLicenseError":
      return "license";
    case "RATE_LIMIT_EXCEEDED":
      return "limit";
    default:
      return "unreachable";
  }
}
