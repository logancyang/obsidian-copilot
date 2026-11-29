import { ContextProcessor } from "@/contextProcessor";
import type { FileParserManager } from "@/tools/FileParserManager";
import { EMBEDDED_NOTE_TAG } from "@/constants";
import { ChainType } from "@/lib/chainType";
import { TFile, Vault } from "obsidian";

type FileCacheMap = Record<string, unknown>;
type FileContentMap = Record<string, string>;

const createMockFile = (path: string): TFile =>
  new (TFile as unknown as new (path: string) => TFile)(path);

describe("contextProcessor", () => {
  describe("ContextProcessor", () => {
    let contextProcessor: ContextProcessor;
    let vault: Vault;
    let fileParserManager: unknown;
    let fileCaches: FileCacheMap;
    let fileContents: FileContentMap;
    let fileIndex: Map<string, TFile>;

    beforeEach(() => {
      fileCaches = {};
      fileContents = {};
      fileIndex = new Map<string, TFile>();

      const metadataCacheMock = {
        getFirstLinkpathDest: jest.fn((link: string, _sourcePath: string) => {
          const normalized = link.endsWith(".md") ? link : `${link}.md`;
          return fileIndex.get(normalized) ?? null;
        }),
        getFileCache: jest.fn((file: TFile) => fileCaches[file.path] ?? {}),
      };

      (window as unknown as Record<string, unknown>).app = {
        metadataCache: metadataCacheMock,
      };

      contextProcessor = ContextProcessor.getInstance(window.app);

      vault = {
        adapter: {
          stat: jest.fn().mockResolvedValue({ ctime: 0, mtime: 0 }),
        },
      } as unknown as Vault;

      (vault as Vault & Record<string, unknown>).getAbstractFileByPath = jest.fn();

      fileParserManager = {
        supportsExtension: jest.fn(
          (extension: string) => extension === "md" || extension === "canvas"
        ),
        parseFile: jest.fn(async (file: TFile) => {
          const content = fileContents[file.path];
          if (content === undefined) {
            throw new Error(`Missing mock content for ${file.path}`);
          }
          return content;
        }),
      };
    });

    const registerFile = (file: TFile, content: string, cache: unknown = {}): void => {
      fileIndex.set(file.path, file);
      fileContents[file.path] = content;
      fileCaches[file.path] = cache;
    };

    describe("processContextNotes()", () => {
      it("inlines the body of an embedded note inside an embedded-note block", async () => {
        const source = createMockFile("Source.md");
        const embedded = createMockFile("Embedded.md");

        registerFile(source, "Introduction\n![[Embedded]]\nConclusion");
        registerFile(embedded, "Embedded note body");

        const result = await contextProcessor.processContextNotes(
          new Set(),
          fileParserManager as FileParserManager,
          vault,
          [source],
          false,
          null,
          ChainType.LLM_CHAIN
        );

        expect(result).toContain(`<${EMBEDDED_NOTE_TAG}>`);
        expect(result).toContain("Embedded note body");
      });

      it("includes only the targeted section when the embed points at a heading", async () => {
        const source = createMockFile("Source.md");
        const embedded = createMockFile("Embedded.md");
        const embeddedContent = "## Section\nImportant details\n\n## Other\nOther details";

        registerFile(source, "Root\n![[Embedded#Section]]\nTail");
        registerFile(embedded, embeddedContent, {
          headings: [
            {
              heading: "Section",
              level: 2,
              position: { start: { offset: 0 } },
            },
            {
              heading: "Other",
              level: 2,
              position: { start: { offset: embeddedContent.indexOf("## Other") } },
            },
          ],
        });

        const result = await contextProcessor.processContextNotes(
          new Set(),
          fileParserManager as FileParserManager,
          vault,
          [source],
          false,
          null,
          ChainType.LLM_CHAIN
        );

        expect(result).toContain("<heading>Section</heading>");
        expect(result).toContain("Important details");
        expect(result).not.toContain("Other details");
      });

      it("includes only the referenced block when the embed points at a block id", async () => {
        const source = createMockFile("Source.md");
        const embedded = createMockFile("Embedded.md");
        const embeddedContent = "Paragraph 1\nParagraph 2 ^block-ref\nParagraph 3\n";
        const blockStart = embeddedContent.indexOf("Paragraph 2");
        const blockEnd = embeddedContent.indexOf("Paragraph 3");

        registerFile(source, "![[Embedded#^block-ref]]");
        registerFile(embedded, embeddedContent, {
          blocks: {
            "block-ref": {
              position: {
                start: { offset: blockStart },
                end: { offset: blockEnd },
              },
            },
          },
        });

        const result = await contextProcessor.processContextNotes(
          new Set(),
          fileParserManager as FileParserManager,
          vault,
          [source],
          false,
          null,
          ChainType.LLM_CHAIN
        );

        expect(result).toContain("<block_id>block-ref</block_id>");
        expect(result).toContain("Paragraph 2 ^block-ref");
        expect(result).not.toContain("Paragraph 3");
      });

      it("keeps a nested embed as literal text when notes embed each other", async () => {
        const source = createMockFile("Source.md");
        const embedded = createMockFile("Embedded.md");

        registerFile(source, "Parent\n![[Embedded]]", {});
        registerFile(embedded, "Child\n![[Source]]", {});

        const result = await contextProcessor.processContextNotes(
          new Set(),
          fileParserManager as FileParserManager,
          vault,
          [source],
          false,
          null,
          ChainType.LLM_CHAIN
        );

        expect(result).toContain("<content>");
        expect(result).toContain("![[Source]]");
      });

      it("reports an error entry when the embedded note cannot be resolved", async () => {
        const source = createMockFile("Source.md");

        registerFile(source, "Missing\n![[Absent]]", {});

        const result = await contextProcessor.processContextNotes(
          new Set(),
          fileParserManager as FileParserManager,
          vault,
          [source],
          false,
          null,
          ChainType.LLM_CHAIN
        );

        expect(result).toContain("<error>Embedded note not found</error>");
      });
    });
  });
});
