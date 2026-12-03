import { logInfo } from "@/logger";
import { type BoostSource, buildBoostPool } from "@/miyo/searchBoost/boostPool";
import {
  buildJevRequest,
  type JevNoulAnswer,
  type JevSearchQuestion,
  type JevSearchState,
  parseJevProbabilities,
} from "@/miyo/searchBoost/jevQuestions";
import type { NoteMatch, SearchableFiles } from "@/miyo/searchNotesWithMiyo";
import { getSettings } from "@/settings/model";
import { getTagsFromNote, withTimeout } from "@/utils";
import type { App, TFile } from "obsidian";

export const AI_BOOST_TIMEOUT_MS = 2500;
export const RECENT_FILE_MIN_PROBABILITY = 0.5;

export interface JevClient {
  broca<TState, TQuestion, TAnswer>(
    state: TState,
    questions: Record<string, TQuestion>
  ): Promise<Record<string, TAnswer>>;
}

interface Judgment {
  readonly sources: readonly BoostSource[];
  readonly miyoRank: number | null;
  readonly jevRank: number;
}

const NO_JUDGMENTS: ReadonlyMap<TFile, Judgment> = new Map();

function ignore(): void {}

export class JevBooster {
  private newestRequest = 0;
  private inFlight: Promise<void> | null = null;
  private judgments = NO_JUDGMENTS;

  constructor(
    private readonly app: App,
    private readonly searchable: SearchableFiles,
    private readonly client: JevClient,
    private readonly now: () => Date = () => new Date()
  ) {}

  async rerank(query: string, rows: readonly NoteMatch[]): Promise<readonly NoteMatch[] | null> {
    const startedAt = Date.now();
    const request = ++this.newestRequest;
    // Each search shares the license's Jev rate limit, so a query waits for the call in flight and only the newest waiting query runs.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (this.inFlight) await this.inFlight;
    if (request !== this.newestRequest) return null;
    let settled: Promise<void> | null = null;
    try {
      // The file list is taken when the dialog opens, and a file deleted since then would open nothing.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
      const files = this.searchable.files.filter(
        (file) => this.app.vault.getAbstractFileByPath(file.path) === file
      );
      // Miyo keeps the folder rules it was registered with, so it can return files Copilot search now leaves out; those are shown but never sent.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
      const searchable = new Set(files);
      const pool = buildBoostPool(
        rows.filter(({ file }) => searchable.has(file)),
        this.searchable.matchFileNames(query).map(({ item }) => item),
        files
      );
      const { state, questions } = buildJevRequest(
        query,
        this.app.vault.getName(),
        pool,
        this.now(),
        (file) => getTagsFromNote(this.app, file, false)
      );
      const answers = withTimeout(
        () => this.client.broca<JevSearchState, JevSearchQuestion, JevNoulAnswer>(state, questions),
        AI_BOOST_TIMEOUT_MS,
        "AI boost"
      );
      settled = answers.then(ignore, ignore);
      this.inFlight = settled;
      const probabilities = parseJevProbabilities(pool, await answers);
      // Redrawing an unchanged list would still reset its scroll, so an answer with nothing usable counts as a failure.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
      if (probabilities.size === 0)
        throw new Error("AI boost answered without a usable probability");
      const judged = pool
        .filter(({ file }) => probabilities.has(file))
        .map((candidate) => ({ ...candidate, probability: probabilities.get(candidate.file) ?? 0 }))
        // Jev rates unrelated recent files up to about 45%, above weaker real matches, so a file the search did not find needs a likely match to be lifted.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
        .filter(
          ({ sources, probability }) =>
            probability >= RECENT_FILE_MIN_PROBABILITY ||
            sources.some((source) => source === "miyo" || source === "fileName")
        )
        .sort((a, b) => b.probability - a.probability);
      this.judgments = new Map(
        judged.map(({ file, sources, miyoRank }, index) => [
          file,
          { sources, miyoRank, jevRank: index + 1 },
        ])
      );
      logInfo("[Copilot search] AI boost", {
        // The log goes into diagnostic reports, so the search text is kept out unless debug is on.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
        ...(getSettings().debug ? { query } : {}),
        queryLength: query.length,
        poolSize: pool.length,
        poolSizeBySource: Object.fromEntries(
          (["miyo", "fileName", "created", "modified"] as const).map((source) => [
            source,
            pool.filter(({ sources }) => sources.includes(source)).length,
          ])
        ),
        probabilities: judged.map(({ probability }) => probability),
        latencyMs: Date.now() - startedAt,
      });
      // The pool keeps Miyo's snippet and score only for Miyo's top matches, but a lifted row shows what the list showed.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
      const listed = new Map(rows.map((row) => [row.file, row]));
      return [
        ...judged.map(({ file, probability }) => ({
          file,
          miyoScore: listed.get(file)?.miyoScore ?? null,
          snippet: listed.get(file)?.snippet ?? null,
          aiProbability: probability,
        })),
        ...rows.filter(({ file }) => !this.judgments.has(file)),
      ];
    } catch (error) {
      logInfo("[Copilot search] AI boost failed; the list stays in Miyo's order", error);
      return null;
    } finally {
      if (this.inFlight === settled) this.inFlight = null;
    }
  }

  cancel(): void {
    this.newestRequest++;
  }

  logOpened(file: TFile): void {
    logInfo("[Copilot search] Opened a result", this.judgments.get(file) ?? "outside AI boost");
  }
}
