import ChatModeInput from "@/components/chat-components/ChatModeInput";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createEditor, type LexicalEditor } from "lexical";
import { TFile, TFolder, type App } from "obsidian";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1008";

interface MockEditorProps {
  onSubmit: () => void;
  onEditorReady: (editor: LexicalEditor) => void;
  onNotesChange: (notes: { path: string; basename: string }[]) => void;
  onFoldersChange: (folders: string[]) => void;
  onURLsChange?: (urls: string[]) => void;
}
let mockEditorProps: MockEditorProps | undefined;
jest.mock("@/components/chat-components/LexicalEditor", () => ({
  __esModule: true,
  default: function MockLexicalEditor(props: MockEditorProps) {
    mockEditorProps = props;
    const { onEditorReady } = props;
    React.useEffect(() => {
      onEditorReady(
        createEditor({
          namespace: "send-test",
          onError: (error) => {
            throw error;
          },
        })
      );
    }, [onEditorReady]);
    return (
      <input
        aria-label="Message"
        onKeyDown={(event) => event.key === "Enter" && props.onSubmit()}
      />
    );
  },
}));
const MENU_PLAN = { category: "notes", data: { path: "Notes/Plan.md", basename: "Plan" } };
let mockMenuPick: unknown = MENU_PLAN;
jest.mock("@/components/chat-components/ContextControl", () => ({
  ContextControl: (props: { onAddToContext: (selection: unknown) => void }) => (
    <button type="button" onClick={() => props.onAddToContext(mockMenuPick)}>
      pick from the menu
    </button>
  ),
}));
jest.mock("@/components/chat-components/AddContextButton", () => ({
  AddContextButton: () => null,
}));
jest.mock("@/components/chat-components/ChatToolControls", () => ({
  ChatToolControls: () => null,
}));
jest.mock("@/components/ui/ModelSelector", () => ({ ModelSelector: () => null }));
/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix -- jest mock factories stand in for hooks */
let mockChain = "llm_chain";
jest.mock("@/aiParams", () => ({ useChainType: () => [mockChain] }));
jest.mock("@/settings/model", () => ({
  useSettingsValue: () => ({ enableAutonomousAgent: true }),
}));

/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks above stand in for hooks */
const vaultFile = (path: string): TFile =>
  new (TFile as unknown as new (path: string) => TFile)(path);
const vaultFolder = (path: string): TFolder =>
  new (TFolder as unknown as new (path: string) => TFolder)(path);

function fakeVault(files: (TFile | TFolder)[], linkTargets: TFile[]) {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const app = {
    workspace: { getActiveFile: () => null, on: jest.fn(), offref: jest.fn() },
    vault: { getAbstractFileByPath: (path: string) => byPath.get(path) ?? null },
    metadataCache: {
      getFirstLinkpathDest: (linkpath: string) =>
        linkTargets.find((file) => file.basename === linkpath) ?? null,
    },
  } as unknown as App;
  return { app, byPath };
}

type Props = React.ComponentProps<typeof ChatModeInput>;

function renderInput(app: App, overrides: Partial<Props>) {
  const props: Props = {
    inputMessage: "",
    setInputMessage: jest.fn(),
    handleSendMessage: jest.fn(),
    isGenerating: false,
    onStopGenerating: jest.fn(),
    app,
    contextNotes: [],
    setContextNotes: jest.fn(),
    includeActiveNote: false,
    setIncludeActiveNote: jest.fn(),
    includeActiveWebTab: false,
    setIncludeActiveWebTab: jest.fn(),
    activeWebTab: null,
    selectedImages: [],
    onAddImage: jest.fn(),
    setSelectedImages: jest.fn(),
    ...overrides,
  };
  render(<ChatModeInput {...props} />);
  return props;
}

function mention(notes: TFile[], folders: string[] = []) {
  act(() => {
    mockEditorProps!.onNotesChange(notes.map(({ path, basename }) => ({ path, basename })));
    mockEditorProps!.onFoldersChange(folders);
  });
}

function pressEnter() {
  fireEvent.keyDown(screen.getByLabelText("Message"), { key: "Enter" });
}

function sentNotes(handler: jest.Mock | undefined): unknown[] {
  return (handler!.mock.calls[0][0] as { contextNotes: unknown[] }).contextNotes;
}

describe("ChatModeInput", () => {
  beforeEach(() => {
    mockChain = "llm_chain";
    mockMenuPick = MENU_PLAN;
  });

  describe("ChatModeInput() through the real composer, which its unit suite mocks", () => {
    it(`hands Quick Chat the pilled and typed notes as the vault files themselves outside Copilot Plus (${ISSUE})`, () => {
      const plan = vaultFile("Notes/Plan.md");
      const spec = vaultFile("Specs/Spec.md");
      const { app } = fakeVault([plan, spec], [spec]);
      const props = renderInput(app, {
        inputMessage: "Compare [[Plan]] with [[Spec]]",
        contextNotes: [vaultFile("Projects/Attached.md")],
      });
      mention([plan]);

      pressEnter();

      expect(props.handleSendMessage).toHaveBeenCalledWith({
        webTabs: [],
        contextNotes: [plan, spec],
      });
      const notes = sentNotes(props.handleSendMessage as jest.Mock);
      expect(notes[0]).toBe(plan);
      expect(notes[1]).toBe(spec);
    });

    it(`hands Copilot Plus the attached, pilled and typed notes as the vault files themselves, with the folders (${ISSUE})`, () => {
      mockChain = "copilot_plus";
      const attached = vaultFile("Projects/Attached.md");
      const plan = vaultFile("Notes/Plan.md");
      const spec = vaultFile("Specs/Spec.md");
      const { app } = fakeVault([attached, plan, spec, vaultFolder("Archive")], [spec]);
      const props = renderInput(app, {
        inputMessage: "Compare [[Plan]] with [[Spec]] in {Archive}",
        contextNotes: [attached],
      });
      mention([plan], ["Research"]);

      pressEnter();

      expect(props.handleSendMessage).toHaveBeenCalledWith({
        contextNotes: [attached, plan, spec],
        urls: [],
        contextFolders: ["Research", "Archive"],
        webTabs: [],
      });
      const notes = sentNotes(props.handleSendMessage as jest.Mock);
      [attached, plan, spec].forEach((file, index) => expect(notes[index]).toBe(file));
    });

    it(`hands Quick Chat a pilled note renamed before sending as the same vault file under its new path (${ISSUE})`, () => {
      const plan = vaultFile("Notes/Plan.md");
      const { app, byPath } = fakeVault([plan], []);
      const props = renderInput(app, { inputMessage: "Summarize [[Plan]]" });
      mention([plan]);

      byPath.delete("Notes/Plan.md");
      plan.path = "Archive/Plan.md";
      byPath.set(plan.path, plan);
      act(() => mockEditorProps!.onNotesChange([{ path: "Notes/Plan.md", basename: "Plan" }]));
      pressEnter();

      const notes = sentNotes(props.handleSendMessage as jest.Mock);
      expect(notes).toHaveLength(1);
      expect(notes[0]).toBe(plan);
      expect(plan.path).toBe("Archive/Plan.md");
    });

    it(`hands Copilot Plus an attached note deleted before sending as the vault file it was (${ISSUE})`, () => {
      mockChain = "copilot_plus";
      const attached = vaultFile("Projects/Attached.md");
      const { app } = fakeVault([], []);
      const props = renderInput(app, { inputMessage: "Summarize", contextNotes: [attached] });

      pressEnter();

      const notes = sentNotes(props.handleSendMessage as jest.Mock);
      expect(notes).toHaveLength(1);
      expect(notes[0]).toBe(attached);
    });

    it(`hands Copilot Plus a web tab picked from the menu and a URL pill with the message (${ISSUE})`, () => {
      mockChain = "copilot_plus";
      mockMenuPick = {
        category: "webTabs",
        data: {
          url: "https://example.com/guide",
          title: "Guide",
          faviconUrl: "https://example.com/icon.png",
        },
      };
      const { app } = fakeVault([], []);
      const props = renderInput(app, { inputMessage: "Compare these https://example.com/spec" });
      fireEvent.click(screen.getByText("pick from the menu"));
      act(() => mockEditorProps!.onURLsChange!(["https://example.com/spec"]));

      pressEnter();

      expect(props.handleSendMessage).toHaveBeenCalledWith({
        contextNotes: [],
        urls: ["https://example.com/spec"],
        contextFolders: [],
        webTabs: [
          {
            url: "https://example.com/guide",
            title: "Guide",
            faviconUrl: "https://example.com/icon.png",
            isLoaded: undefined,
            isActive: undefined,
          },
        ],
      });
    });

    it(`stores a note picked from the menu in Quick Chat's draft as the vault file at its path (${ISSUE})`, () => {
      const attached = vaultFile("Projects/Attached.md");
      const plan = vaultFile("Notes/Plan.md");
      const { app } = fakeVault([attached, plan], []);
      let notes: TFile[] = [attached];
      const setContextNotes = jest.fn((update: React.SetStateAction<TFile[]>) => {
        notes = typeof update === "function" ? update(notes) : update;
      });
      renderInput(app, { contextNotes: notes, setContextNotes });

      fireEvent.click(screen.getByText("pick from the menu"));

      expect(notes).toHaveLength(2);
      expect(notes[0]).toBe(attached);
      expect(notes[1]).toBe(plan);
    });

    it(`hands an edited message's save the attached and pilled notes as the vault files themselves (${ISSUE})`, () => {
      mockChain = "copilot_plus";
      const attached = vaultFile("Projects/Attached.md");
      const plan = vaultFile("Notes/Plan.md");
      const { app } = fakeVault([attached, plan], []);
      const onEditSave = jest.fn();
      renderInput(app, {
        inputMessage: "Summarize [[Plan]]",
        contextNotes: [attached],
        editMode: true,
        onEditSave,
        onEditCancel: jest.fn(),
        initialContext: { notes: [attached], urls: [], folders: [] },
      });
      mention([plan]);

      pressEnter();

      expect(onEditSave).toHaveBeenCalledWith("Summarize [[Plan]]", {
        notes: [attached, plan],
        urls: [],
        folders: [],
      });
      const { notes } = onEditSave.mock.calls[0][1] as { notes: unknown[] };
      expect(notes[0]).toBe(attached);
      expect(notes[1]).toBe(plan);
    });
  });
});
