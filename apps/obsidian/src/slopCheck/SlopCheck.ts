import { logWarn } from "@/logger";
import { askJev, failureOf, SENTENCES_PER_REQUEST, type JevClient } from "@/slopCheck/jev";
import { isCovered, toProse, type Prose } from "@/slopCheck/scoring/prose";
import { scoreNote, type Answer } from "@/slopCheck/scoring/scoreNote";
import {
  hasFailed,
  type SlopCheckState,
  type SlopMark,
  type SlopReading,
} from "@/slopCheck/ui/slopCheckState";

const REQUESTS_AT_ONCE = 4;
const NOTHING_TO_CHECK: SlopCheckState = Object.freeze({ kind: "nothingToCheck" });
const OTHER_LANGUAGE: SlopCheckState = Object.freeze({ kind: "otherLanguage" });

interface NoteText {
  markdown: string;
  prose: Prose;
}

export class SlopCheck {
  private state: SlopCheckState = NOTHING_TO_CHECK;
  private latest: NoteText | null = null;
  private scored: NoteText | null = null;
  private readonly answers = new Map<string, Answer>();
  private readonly dismissed = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private run = 0;
  private asking: Promise<void> = Promise.resolve();

  constructor(private readonly client: JevClient) {}

  readonly getState = (): SlopCheckState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  // While changed sentences are being checked the marks still belong to the earlier text, so their places fit only that text.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
  get scoredMarkdown(): string | undefined {
    return this.scored?.markdown;
  }

  read(markdown: string): Promise<void> {
    if (this.latest?.markdown === markdown) {
      // An agent's edit can be scored before Obsidian loads the new text into the note, so the marks are placed again once the note asks.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
      this.show(this.state);
      return this.asking;
    }
    this.latest = { markdown, prose: toProse(markdown) };
    return this.retry();
  }

  readOrRetry(markdown: string): Promise<void> {
    return hasFailed(this.state) && this.latest?.markdown === markdown
      ? this.retry()
      : this.read(markdown);
  }

  readonly retry = (): Promise<void> => (this.asking = this.askAboutNewSentences());

  readonly dismiss = ({ id }: SlopMark): void => {
    this.dismissed.add(id);
    this.rescore();
  };

  readonly restoreDismissed = (): void => {
    this.dismissed.clear();
    this.rescore();
  };

  stop(): void {
    this.run += 1;
    this.latest = null;
  }

  private async askAboutNewSentences(): Promise<void> {
    const run = ++this.run;
    const latest = this.latest!;
    const { prose } = latest;
    if (prose.lines.length === 0) return this.show(NOTHING_TO_CHECK);
    if (!isCovered(prose.text)) return this.show(OTHER_LANGUAGE);

    const requests = this.requestsFor(prose);
    if (requests.length === 0) return this.score(latest);
    const sentences = prose.lines.length;
    if (this.state.kind === "ready") this.show({ ...this.state, recheck: "running" });
    else this.show({ kind: "checking", checked: 0, sentences });

    let checked = sentences - requests.reduce((sum, { which }) => sum + which.length, 0);
    const askNext = async (): Promise<void> => {
      for (let next = requests.shift(); next; next = requests.shift()) {
        const { texts, which } = next;
        const answers = await askJev(this.client, texts, which);
        which.forEach((line, i) => this.answers.set(texts[line], answers[i]));
        if (run !== this.run) return;
        checked += which.length;
        if (this.state.kind === "checking") this.show({ kind: "checking", checked, sentences });
      }
    };
    try {
      await Promise.all(Array.from({ length: REQUESTS_AT_ONCE }, askNext));
    } catch (error) {
      logWarn("The AI slop check could not get its answers.", error);
      if (run !== this.run) return;
      requests.length = 0;
      const failure = failureOf(error);
      if (this.state.kind === "ready") this.show({ ...this.state, recheck: failure });
      else this.show({ kind: "failed", failure });
      return;
    }
    if (run === this.run) this.score(latest);
  }

  private requestsFor({ lines }: Prose): Array<{ texts: string[]; which: number[] }> {
    return Array.from({ length: Math.ceil(lines.length / SENTENCES_PER_REQUEST) }, (_, i) => {
      const from = i * SENTENCES_PER_REQUEST;
      const texts = lines.slice(from, from + SENTENCES_PER_REQUEST).map(({ text }) => text);
      return { texts, which: texts.flatMap((text, line) => (this.answers.has(text) ? [] : line)) };
    }).filter(({ which }) => which.length > 0);
  }

  private score(text: NoteText): void {
    this.scored = text;
    this.show({ kind: "ready", reading: this.readingOf(text), recheck: "none" });
  }

  // Sentences changed since the last score may still have no answer, so a dismissal rescores the text that has them all and leaves a running or failed recheck as it is.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
  private rescore(): void {
    if (this.state.kind !== "ready") return;
    this.show({ ...this.state, reading: this.readingOf(this.scored!) });
  }

  private readingOf({ prose }: NoteText): SlopReading {
    return scoreNote({
      prose,
      answerTo: (sentence) => this.answers.get(sentence),
      dismissed: this.dismissed,
    });
  }

  private show(state: SlopCheckState): void {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
}
