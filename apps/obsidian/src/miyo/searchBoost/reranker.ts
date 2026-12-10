import { logInfo } from "@/logger";
import { type BoostCandidate, buildBoostPool } from "@/miyo/searchBoost/boostPool";
import type { NoteMatch, SearchableFiles } from "@/miyo/searchNotesWithMiyo";
import { getSettings } from "@/settings/model";
import { getTagsFromNote, withTimeout } from "@/utils";
import { formatBytes } from "@/utils/formatBytes";
import { DateTime } from "luxon";
import { type App, getFrontMatterInfo, type TFile } from "obsidian";

const AI_BOOST_TIMEOUT_MS = 1500;
const NOTE_TEXT_CHARS = 1000;

export interface RerankClient {
  rerank(
    query: string,
    documents: string[]
  ): Promise<{ response: { data: ReadonlyArray<{ index: number; relevance_score: number }> } }>;
}

interface Judgment {
  readonly miyoRank: number | null;
  readonly aiRank: number;
}

const NO_JUDGMENTS: ReadonlyMap<TFile, Judgment> = new Map();

function ignore(): void {}

function localDate(timestamp: number, now: DateTime): string {
  const date = DateTime.fromMillis(timestamp);
  const relative = date.toRelativeCalendar({ base: now, unit: "days", locale: "en-US" });
  return `${date.toFormat("yyyy-MM-dd HH:mm")} (${relative})`;
}

export function rerankDocument(
  { file, snippet }: BoostCandidate,
  tags: readonly string[],
  now: Date,
  content: string
): string {
  const localNow = DateTime.fromJSDate(now);
  const folder = file.path.slice(0, Math.max(0, file.path.lastIndexOf("/")));
  return [
    `File: ${file.name}`,
    ...(folder ? [`Folder: ${folder}`] : []),
    `Type: ${file.extension.toLowerCase()}`,
    `Created: ${localDate(file.stat.ctime, localNow)}`,
    `Modified: ${localDate(file.stat.mtime, localNow)}`,
    `Size: ${formatBytes(file.stat.size)}`,
    ...(tags.length > 0 ? [`Tags: ${tags.join(", ")}`] : []),
    ...(snippet ? [`Snippet: ${snippet}`] : []),
    ...(content ? [`Content: ${content}`] : []),
  ].join("\n");
}

// A long note's Miyo snippet is often its header, which buried it; its first 1,000 characters lifted R@1 from 76% to 86% in the eval, so Markdown notes send them.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/516
async function noteText(app: App, file: TFile): Promise<string> {
  if (file.extension !== "md") return "";
  const text = await app.vault.cachedRead(file);
  const body = text.slice(getFrontMatterInfo(text).contentStart).replace(/\s+/g, " ").trim();
  return Array.from(body).slice(0, NOTE_TEXT_CHARS).join("");
}

export class AiBooster {
  private newestRequest = 0;
  private inFlight: Promise<void> | null = null;
  private judgments = NO_JUDGMENTS;

  constructor(
    private readonly app: App,
    private readonly searchable: SearchableFiles,
    private readonly client: RerankClient,
    private readonly now: () => Date = () => new Date()
  ) {}

  async rerank(query: string, rows: readonly NoteMatch[]): Promise<readonly NoteMatch[] | null> {
    const startedAt = Date.now();
    const request = ++this.newestRequest;
    // Each search is a paid rerank call, and a newer query makes an older answer useless, so a query waits for the call in flight and only the newest waiting query runs.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
    if (this.inFlight) await this.inFlight;
    if (request !== this.newestRequest) return null;
    let settled: Promise<void> | null = null;
    try {
      // Miyo keeps the folder rules it was registered with, so it can return files Copilot search now leaves out; those are never sent and so never listed once AI boost answers.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
      const searchable = new Set(this.searchable.files);
      const pool = buildBoostPool(
        rows.filter(({ file }) => searchable.has(file)),
        this.searchable.matchFileNames(query).map(({ item }) => item)
      );
      const now = this.now();
      const ranking = withTimeout(
        async (signal) => {
          const documents = await Promise.all(
            pool.map(async (candidate) =>
              rerankDocument(
                candidate,
                getTagsFromNote(this.app, candidate.file, false),
                now,
                // A note that cannot be read is still judged on its name and snippet rather than failing the whole search.
                // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
                await noteText(this.app, candidate.file).catch(() => "")
              )
            )
          );
          // Reads that outlast the 1.5 s or a newer query would otherwise still send a paid call nobody waits for.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
          if (signal.aborted || request !== this.newestRequest) {
            throw new Error("AI boost was dropped while reading notes");
          }
          return this.client.rerank(query, documents);
        },
        // The dialog waits for this answer before it shows any list, so a query that queued behind an older call keeps only what is left of its 1.5 s.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
        AI_BOOST_TIMEOUT_MS - (Date.now() - startedAt),
        "AI boost"
      );
      settled = ranking.then(ignore, ignore);
      this.inFlight = settled;
      const scores = new Map<TFile, number>();
      for (const { index, relevance_score } of (await ranking).response.data) {
        scores.set(pool[index].file, relevance_score);
      }
      // Redrawing an unchanged list would still reset its scroll, so an answer with nothing usable counts as a failure.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
      if (scores.size === 0) throw new Error("AI boost answered without a score");
      const judged = pool
        .filter(({ file }) => scores.has(file))
        .map((candidate) => ({ ...candidate, score: scores.get(candidate.file) ?? 0 }))
        .sort((a, b) => b.score - a.score);
      this.judgments = new Map(
        judged.map(({ file, miyoRank }, index) => [file, { miyoRank, aiRank: index + 1 }])
      );
      logInfo("[Copilot search] AI boost", {
        // The log goes into diagnostic reports, so the search text is kept out unless debug is on.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
        ...(getSettings().debug ? { query } : {}),
        queryLength: query.length,
        poolSize: pool.length,
        scores: judged.map(({ score }) => score),
        latencyMs: Date.now() - startedAt,
      });
      // The pool keeps Miyo's snippet and score only for Miyo's top matches, but a lifted row shows what the list showed.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
      const listed = new Map(rows.map((row) => [row.file, row]));
      // Rows past the pool would sit below the scored ones in Miyo's order, which reads as a ranking nobody made, so an answered search lists only what AI boost scored.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
      return judged.map(({ file, score }) => ({
        ...(listed.get(file) ?? { file, miyoScore: null, snippet: null }),
        aiScore: score,
      }));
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
