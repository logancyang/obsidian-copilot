import type { AgentChatBackend } from "@/agentMode/session/AgentChatBackend";
import {
  AgentInputDraftStore,
  type AgentInputDraft,
} from "@/agentMode/session/AgentInputDraftStore";
import { buildPromptBlocks } from "@/agentMode/session/promptEnvelope";
import { AgentChatInput } from "@/agentMode/ui/AgentChatInput";
import { useAgentInputDrafts } from "@/agentMode/ui/hooks/useAgentInputDrafts";
import type { MessageContext } from "@/types/message";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createEditor, type LexicalEditor } from "lexical";
import { TFile, TFolder, type App } from "obsidian";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1008";

interface MockEditorProps {
  onSubmit: () => void;
  onEditorReady: (editor: LexicalEditor) => void;
  onNotesChange: (notes: { path: string; basename: string }[]) => void;
  onFoldersChange: (folders: string[]) => void;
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
jest.mock("@/components/chat-components/ContextControl", () => ({
  ContextControl: (props: { onAddToContext: (selection: unknown) => void }) => (
    <button
      type="button"
      onClick={() =>
        props.onAddToContext({
          category: "notes",
          data: { path: "Notes/Plan.md", basename: "Plan" },
        })
      }
    >
      pick Plan from the menu
    </button>
  ),
}));
jest.mock("@/components/chat-components/AddContextButton", () => ({
  AddContextButton: () => null,
}));
jest.mock("@/components/ui/ModelSelector", () => ({ ModelSelector: () => null }));
/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix -- jest mock factories stand in for hooks */
jest.mock("@/aiParams", () => ({ useChainType: () => ["llm_chain"] }));
jest.mock("@/components/chat-components/hooks/useActiveWebTabState", () => ({
  useActiveWebTabState: () => ({ activeWebTabForMentions: undefined }),
}));
jest.mock("@/selection/selectionStore", () => ({
  clearSelection: jest.fn(),
  dismissSelection: jest.fn(),
  useSelectedTextContexts: () => [],
}));
jest.mock("@/settings/model", () => ({
  getModelKeyFromModel: (model: { name: string; provider: string }) =>
    `${model.name}|${model.provider}`,
  useSettingsValue: () => ({}),
  getSettings: () => ({ debug: false }),
}));
/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks above stand in for hooks */
jest.mock("@/agents/customAgentsGate", () => ({ useCustomAgentsGate: jest.fn(() => "full") }));
jest.mock("@/commands/customCommandManager", () => ({
  CustomCommandManager: { getInstance: () => ({ recordUsage: jest.fn() }) },
}));
jest.mock("@/commands/state", () => ({ getCachedCustomCommands: () => [] }));
jest.mock("@/agentMode/session/expandCustomCommandPrefix", () => ({
  expandCustomCommandPrefix: jest.fn(async (text: string) => ({ text })),
}));
jest.mock("@/services/webViewerService/activeWebTabSnapshot", () => ({
  buildWebTabsWithActiveSnapshot: () => [],
}));

const vaultFile = (path: string): TFile =>
  new (TFile as unknown as new (path: string) => TFile)(path);
const vaultFolder = (path: string): TFolder =>
  new (TFolder as unknown as new (path: string) => TFolder)(path);

function fakeVault(activeNote: TFile, files: (TFile | TFolder)[], linkTargets: TFile[]) {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const app = {
    workspace: { getActiveFile: () => activeNote, on: jest.fn(), offref: jest.fn() },
    vault: { getAbstractFileByPath: (path: string) => byPath.get(path) ?? null },
    metadataCache: {
      getFirstLinkpathDest: (linkpath: string) =>
        linkTargets.find((file) => file.basename === linkpath) ?? null,
    },
  } as unknown as App;
  return { app, byPath };
}

function renderComposer(app: App, draft: Partial<AgentInputDraft>) {
  const backend = {
    sendMessage: jest.fn((_text: string, _context?: MessageContext) => ({
      turn: Promise.resolve(),
    })),
    takeWithdrawnPrompts: () => [],
  };
  const store = new AgentInputDraftStore(app, () => true);
  store.update("input-1", (current) => ({ ...current, ...draft }));
  function Composer() {
    const controls = useAgentInputDrafts({ store, chatInputId: "input-1" });
    return (
      <AgentChatInput
        backend={backend as unknown as AgentChatBackend}
        chatInputId="input-1"
        draft={controls}
        app={app}
        updateUserMessageHistory={jest.fn()}
        isStarting={false}
        isLoading={false}
        isReplyRunning={false}
        queuedPrompts={[]}
        acceptsMidTurnMessages={false}
        hasPendingPlanPermission={false}
        modelPickerOverride={undefined}
        modePickerOverride={undefined}
        onCycleMode={jest.fn()}
        hasChatMovedFrom={() => false}
      />
    );
  }
  render(<Composer />);
  return backend;
}

async function sent(backend: ReturnType<typeof renderComposer>) {
  fireEvent.keyDown(screen.getByLabelText("Message"), { key: "Enter" });
  await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
  const [text, context] = backend.sendMessage.mock.calls[0];
  return { text, context: context!, prompt: buildPromptBlocks(text, context)[0] };
}

describe("AgentChatInput", () => {
  describe("AgentChatInput() through the real composer, which the unit suite mocks", () => {
    it(`sends the active, attached, pilled and typed notes as the vault files themselves and lists them with the folders in the prompt (${ISSUE})`, async () => {
      const today = vaultFile("Daily/Today.md");
      const attached = vaultFile("Projects/Attached.md");
      const plan = vaultFile("Notes/Plan.md");
      const spec = vaultFile("Specs/Spec.md");
      const { app } = fakeVault(
        today,
        [today, attached, plan, spec, vaultFolder("Archive")],
        [spec]
      );
      const backend = renderComposer(app, {
        input: "Compare [[Plan]] with [[Spec]] in {Archive}",
        contextNotes: [attached],
        contextFolders: ["Projects"],
        includeActiveNote: true,
      });
      act(() => {
        mockEditorProps!.onNotesChange([{ path: plan.path, basename: plan.basename }]);
        mockEditorProps!.onFoldersChange(["Research"]);
      });

      const { context, prompt } = await sent(backend);

      expect(context.notes).toHaveLength(4);
      [today, attached, plan, spec].forEach((file, index) =>
        expect(context.notes[index]).toBe(file)
      );
      expect(context.folders).toEqual(["Projects", "Research", "Archive"]);
      expect(prompt).toEqual({
        type: "text",
        text: [
          "<copilot-context>",
          "The user attached the following vault items as context. The vault is your current working directory; open them if you need their contents.",
          "",
          "Notes:",
          "- Daily/Today.md",
          "- Projects/Attached.md",
          "- Notes/Plan.md",
          "- Specs/Spec.md",
          "",
          "Folders:",
          "- Projects",
          "- Research",
          "- Archive",
          "</copilot-context>",
          "",
          "<user-message>",
          "Compare [[Plan]] with [[Spec]] in {Archive}",
          "</user-message>",
        ].join("\n"),
      });
    });

    it(`keeps a note picked from the menu in the chat's draft as the vault file and sends it as attached (${ISSUE})`, async () => {
      const today = vaultFile("Daily/Today.md");
      const plan = vaultFile("Notes/Plan.md");
      const { app } = fakeVault(today, [today, plan], []);
      const backend = renderComposer(app, { input: "Summarize this" });

      fireEvent.click(screen.getByText("pick Plan from the menu"));
      const { context, prompt } = await sent(backend);

      expect(context.notes).toHaveLength(1);
      expect(context.notes[0]).toBe(plan);
      expect(prompt.type === "text" && prompt.text).toContain("Notes:\n- Notes/Plan.md\n");
    });

    it(`sends a pilled note renamed before sending as the same vault file under its new path (${ISSUE})`, async () => {
      const today = vaultFile("Daily/Today.md");
      const plan = vaultFile("Notes/Plan.md");
      const { app, byPath } = fakeVault(today, [today, plan], []);
      const backend = renderComposer(app, { input: "Summarize [[Plan]]" });
      act(() => mockEditorProps!.onNotesChange([{ path: "Notes/Plan.md", basename: "Plan" }]));

      byPath.delete("Notes/Plan.md");
      plan.path = "Archive/Plan.md";
      byPath.set(plan.path, plan);
      act(() => mockEditorProps!.onNotesChange([{ path: "Notes/Plan.md", basename: "Plan" }]));
      const { context, prompt } = await sent(backend);

      expect(context.notes).toHaveLength(1);
      expect(context.notes[0]).toBe(plan);
      expect(prompt.type === "text" && prompt.text).toContain("Notes:\n- Archive/Plan.md\n");
    });

    it(`sends a pilled note deleted before sending as the vault file it was resolved to, under its old path (${ISSUE})`, async () => {
      const today = vaultFile("Daily/Today.md");
      const plan = vaultFile("Notes/Plan.md");
      const { app, byPath } = fakeVault(today, [today, plan], []);
      const backend = renderComposer(app, { input: "Summarize [[Plan]]" });
      act(() => mockEditorProps!.onNotesChange([{ path: "Notes/Plan.md", basename: "Plan" }]));

      byPath.delete("Notes/Plan.md");
      const { context, prompt } = await sent(backend);

      expect(context.notes).toHaveLength(1);
      expect(context.notes[0]).toBe(plan);
      expect(prompt.type === "text" && prompt.text).toContain("Notes:\n- Notes/Plan.md\n");
    });
  });
});
