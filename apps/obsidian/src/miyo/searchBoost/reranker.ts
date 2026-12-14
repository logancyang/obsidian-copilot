import { logInfo } from "@/logger";
import { type BoostCandidate, buildBoostPool } from "@/miyo/searchBoost/boostPool";
import type { NoteMatch, SearchableFiles } from "@/miyo/searchNotesWithMiyo";
import { hasVerifiedFeature } from "@/plusUtils";
import { getSettings } from "@/settings/model";
import { getTagsFromNote, withTimeout } from "@/utils";
import { formatBytes } from "@/utils/formatBytes";
import { DateTime } from "luxon";
import { type App, getFrontMatterInfo, type TFile } from "obsidian";

const AI_BOOST_TIMEOUT_MS = 1500;
const NOTE_TEXT_CHARS = 1000;
const PASSAGE_CHARS = 1000;
// Jev refuses a request over 64,000 tokens, and 25 all-Chinese notes at these lengths came to about 62,000, so a note with very long properties must not add more.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1147
const PROPERTIES_CHARS = 500;

interface RelevanceQuestion {
  type: "noul";
  instructions: { ask: string; file: Record<string, string | string[]> };
  criteria: { true: string; false: string };
}

export interface RerankClient {
  broca(
    state: { query: string; now: string },
    questions: Record<string, RelevanceQuestion>
  ): Promise<Record<string, { noul: number }>>;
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

function firstCharacters(text: string, count: number): string {
  return Array.from(text.replace(/\s+/g, " ").trim()).slice(0, count).join("");
}

// Where a note came from is often only in its properties: a podcast transcript whose author property named the show scored 25% for a search with the show's name, and 76% once its properties were sent.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1147
function noteProperties(app: App, file: TFile): string {
  const properties = Object.entries(app.metadataCache.getFileCache(file)?.frontmatter ?? {}).filter(
    ([key]) => key !== "tags"
  );
  return properties.length === 0
    ? ""
    : firstCharacters(JSON.stringify(Object.fromEntries(properties)), PROPERTIES_CHARS);
}

async function noteText(app: App, file: TFile): Promise<string> {
  if (file.extension !== "md") return "";
  const text = await app.vault.cachedRead(file);
  return firstCharacters(text.slice(getFrontMatterInfo(text).contentStart), NOTE_TEXT_CHARS);
}

export function relevanceQuestion(
  app: App,
  { file, passage }: BoostCandidate,
  now: DateTime,
  content: string
): RelevanceQuestion {
  const tags = getTagsFromNote(app, file, false);
  const properties = noteProperties(app, file);
  return {
    type: "noul",
    instructions: {
      ask: "Would someone who typed this search be glad to open this file?",
      file: {
        name: file.name,
        folder: file.path.slice(0, Math.max(0, file.path.lastIndexOf("/"))),
        type: file.extension.toLowerCase(),
        created: localDate(file.stat.ctime, now),
        modified: localDate(file.stat.mtime, now),
        size: formatBytes(file.stat.size),
        ...(tags.length > 0 ? { tags } : {}),
        ...(properties ? { properties } : {}),
        ...(passage ? { matching_part: firstCharacters(passage, PASSAGE_CHARS) } : {}),
        ...(content ? { content } : {}),
      },
    },
    criteria: {
      true: "The file is what the search asks for, or has real information about it, even when the search is short, misspelled or in another language",
      false:
        "The file only shares a word or a broad subject with the search, or has nothing to do with it",
    },
  };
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
        this.searchable.matchFileNames(query)
      );
      const now = DateTime.fromJSDate(this.now());
      const ranking = withTimeout(
        async (signal) => {
          const questions = await Promise.all(
            pool.map(async (candidate) =>
              relevanceQuestion(
                this.app,
                candidate,
                now,
                // A note that cannot be read is still judged on its name and matching part rather than failing the whole search.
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
          // A license can change while the dialog is open. Never send excerpts after preview access ends.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1143
          if (!hasVerifiedFeature("miyo_note_search"))
            throw new Error("Note search access expired");
          return this.client.broca(
            { query, now: now.toFormat("yyyy-MM-dd cccc HH:mm", { locale: "en-US" }) },
            Object.fromEntries(questions.entries())
          );
        },
        // The dialog waits for this answer before it shows any list, so a query that queued behind an older call keeps only what is left of its 1.5 s.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/516
        AI_BOOST_TIMEOUT_MS - (Date.now() - startedAt),
        "AI boost"
      );
      settled = ranking.then(ignore, ignore);
      this.inFlight = settled;
      const scores = new Map<TFile, number>();
      for (const [id, { noul }] of Object.entries(await ranking)) {
        scores.set(pool[Number(id)].file, noul);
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
