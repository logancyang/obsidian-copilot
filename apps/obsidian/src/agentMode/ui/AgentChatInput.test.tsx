import { ChatAgentsContext } from "@/agents/ui/chatAgents";
import { THREE_AGENTS } from "@/agents/ui/testing/rosterFixtures";
import { expandCustomCommandPrefix } from "@/agentMode/session/expandCustomCommandPrefix";
import { AgentChatInput } from "@/agentMode/ui/AgentChatInput";
import type { AgentChatBackend } from "@/agentMode/session/AgentChatBackend";
import { AgentInputDraftStore } from "@/agentMode/session/AgentInputDraftStore";
import type { QueuedPrompt } from "@/agentMode/session/types";
import type { AgentInputDraftControls } from "@/agentMode/ui/hooks/useAgentInputDrafts";
import { useAgentInputDrafts } from "@/agentMode/ui/hooks/useAgentInputDrafts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Notice, TFile, type App } from "obsidian";
import type {
  ChatReplyQuoteContext,
  NoteSelectedTextContext,
  QuoteContext,
  SelectedTextContext,
  WebSelectedTextContext,
  WebTabContext,
} from "@/types/message";
import React from "react";

/* eslint-disable @eslint-react/hooks-extra/no-unnecessary-use-prefix */

const mockPrependContent = jest.fn();
jest.mock("@/components/chat-components/ChatInput", () => ({
  __esModule: true,
  default: jest.requireActual<typeof React>("react").forwardRef(
    (
      props: {
        inputMessage: string;
        setInputMessage: React.Dispatch<React.SetStateAction<string>>;
        handleSendMessage?: (meta?: {
          contextNotes?: import("obsidian").TFile[];
          contextFolders?: string[];
          webTabs?: WebTabContext[];
        }) => void;
        onStopGenerating?: () => void;
        isGenerating?: boolean;
        placeholder?: string;
        selectedTextContexts?: SelectedTextContext[];
        onRemoveSelectedText?: (id: string) => void;
      },
      ref: React.ForwardedRef<import("@/components/chat-components/ChatInput").ChatInputHandle>
    ) => {
      const editorText = React.useRef(props.inputMessage);
      editorText.current = props.inputMessage;
      React.useImperativeHandle(ref, () => ({
        removeToolPills: jest.fn(),
        prependContent: (text: string, webTabs: readonly unknown[]) => {
          mockPrependContent(text, webTabs);
          props.setInputMessage(
            [text, editorText.current].filter((part) => part.trim()).join("\n\n")
          );
        },
      }));
      return (
        <>
          <span data-testid="generating-state">{props.isGenerating ? "running" : "idle"}</span>
          <span data-testid="placeholder">{props.placeholder}</span>
          <button type="button" onClick={() => props.handleSendMessage?.()}>
            send
          </button>
          <button
            type="button"
            onClick={() =>
              props.handleSendMessage?.({
                contextNotes: mockMentionedNotes,
                contextFolders: ["Research", "Daily"],
              })
            }
          >
            send with mentions
          </button>
          <button
            type="button"
            onClick={() =>
              props.handleSendMessage?.({
                webTabs: [{ url: "https://example.com/board", title: "Board" }],
              })
            }
          >
            send with web tab
          </button>
          <button type="button" onClick={() => props.onStopGenerating?.()}>
            stop
          </button>
          {props.selectedTextContexts?.map((selection) => (
            <button
              key={selection.id}
              type="button"
              onClick={() => props.onRemoveSelectedText?.(selection.id)}
            >
              remove {selection.content}
            </button>
          ))}
        </>
      );
    }
  ),
}));

let mockMentionedNotes: TFile[] = [];
let mockActiveWebTab: WebTabContext | undefined;
jest.mock("@/components/chat-components/hooks/useActiveWebTabState", () => ({
  useActiveWebTabState: () => ({ activeWebTabForMentions: mockActiveWebTab }),
}));
let mockSelectedTextContexts: SelectedTextContext[] = [];
jest.mock("@/selection/selectionStore", () => ({
  clearSelection: jest.fn(),
  dismissSelection: jest.fn(),
  useSelectedTextContexts: () => mockSelectedTextContexts,
}));
jest.mock("@/settings/model", () => ({
  getModelKeyFromModel: (model: { name: string; provider: string; _backendId?: string }) => {
    const baseKey = `${model.name}|${model.provider}`;
    return model._backendId ? `${model._backendId}:${baseKey}` : baseKey;
  },
  useSettingsValue: () => ({}),
  getSettings: () => ({ debug: false }),
}));
/* eslint-enable @eslint-react/hooks-extra/no-unnecessary-use-prefix */

jest.mock("@/agents/customAgentsGate", () => ({ useCustomAgentsGate: jest.fn(() => "full") }));

jest.mock("@/commands/customCommandManager", () => ({
  CustomCommandManager: { getInstance: () => ({ recordUsage: jest.fn() }) },
}));
jest.mock("@/commands/state", () => ({ getCachedCustomCommands: () => [] }));
jest.mock("@/agentMode/session/expandCustomCommandPrefix", () => ({
  expandCustomCommandPrefix: jest.fn(async (text: string) => ({ text })),
}));
const mockBuildWebTabsWithActiveSnapshot = jest.fn(
  (_app: unknown, _tabs: unknown, _includeActive: boolean): WebTabContext[] => []
);
jest.mock("@/services/webViewerService/activeWebTabSnapshot", () => ({
  buildWebTabsWithActiveSnapshot: (app: unknown, tabs: unknown, includeActive: boolean) =>
    mockBuildWebTabsWithActiveSnapshot(app, tabs, includeActive),
}));

let mockActiveFile: TFile | null = null;
const makeApp = (): App =>
  ({ workspace: { getActiveFile: () => mockActiveFile } }) as unknown as App;

const makeFile = (path: string): TFile =>
  new (TFile as unknown as new (path: string) => TFile)(path);

const image = {
  type: "image/png",
  arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
} as File;
const imageBlock = { type: "image", mimeType: "image/png", data: "AQID" };

const NEVER_MOVED = () => false;

const QUOTE: ChatReplyQuoteContext = { id: "q1", sourceType: "chat", content: "Use Postgres" };
const COMMENT: ChatReplyQuoteContext = {
  id: "q2",
  sourceType: "chat",
  content: "Ship on Friday",
  comment: "Too soon",
};
const NOTE_SELECTION: NoteSelectedTextContext = {
  id: "s1",
  sourceType: "note",
  notePath: "Plans/Launch.md",
  noteTitle: "Launch",
  startLine: 3,
  endLine: 4,
  content: "Hire two contractors",
};
const NOTE_QUOTE: QuoteContext = {
  ...NOTE_SELECTION,
  id: "q3",
  quoted: true,
  comment: "Budget allows one",
};

const makeDraft = (overrides: Partial<AgentInputDraftControls> = {}): AgentInputDraftControls => ({
  input: "hello",
  images: [],
  contextNotes: [],
  contextFolders: [],
  quotes: [],
  includeActiveNote: false,
  includeActiveWebTab: false,
  loading: false,
  queue: [],
  setInput: jest.fn(),
  setContextNotes: jest.fn(),
  setContextFolders: jest.fn(),
  setQuotes: jest.fn(),
  setSelectedImages: jest.fn(),
  addImages: jest.fn(),
  setIncludeActiveNote: jest.fn(),
  setIncludeActiveWebTab: jest.fn(),
  setLoading: jest.fn(),
  setQueue: jest.fn(),
  resetCompose: jest.fn(),
  ...overrides,
});

function inputNode(
  backend: AgentChatBackend,
  draft: AgentInputDraftControls,
  extraProps: Partial<React.ComponentProps<typeof AgentChatInput>> = {}
) {
  return (
    <AgentChatInput
      backend={backend}
      chatInputId="input-1"
      draft={draft}
      app={makeApp()}
      updateUserMessageHistory={jest.fn()}
      isStarting={false}
      isLoading={draft.loading}
      isReplyRunning={draft.loading}
      queuedPrompts={[]}
      acceptsMidTurnMessages={false}
      hasPendingPlanPermission={false}
      modelPickerOverride={undefined}
      modePickerOverride={undefined}
      onCycleMode={jest.fn()}
      hasChatMovedFrom={NEVER_MOVED}
      {...extraProps}
    />
  );
}

const renderInput = (
  backend: AgentChatBackend,
  draft: AgentInputDraftControls,
  extraProps: Partial<React.ComponentProps<typeof AgentChatInput>> = {}
) => render(inputNode(backend, draft, extraProps));

function setupCancellation() {
  let settleTurn!: () => void;
  let settleCancel!: () => void;
  const cancellation = new Promise<void>((resolve) => {
    settleCancel = resolve;
  });
  const backend = {
    sendMessage: jest.fn(() => ({
      turn: new Promise<void>((resolve) => {
        settleTurn = resolve;
      }),
    })),
    cancel: jest.fn(() => {
      settleTurn();
      return cancellation;
    }),
    takeWithdrawnPrompts: () => [],
  } as unknown as AgentChatBackend;
  let draft!: AgentInputDraftControls;
  const store = new AgentInputDraftStore(
    { vault: { on: () => ({}) }, workspace: { getActiveFile: () => null } } as unknown as App,
    () => true
  );
  function Composer() {
    draft = useAgentInputDrafts({ store, chatInputId: "input-1" });
    return inputNode(backend, draft);
  }
  render(<Composer />);
  return { backend, getDraft: () => draft, settleCancel, settleTurn: () => settleTurn() };
}

describe("AgentChatInput", () => {
  beforeEach(() => {
    mockSelectedTextContexts = [];
    mockActiveWebTab = undefined;
    mockActiveFile = null;
  });

  describe("AgentChatInput()", () => {
    it.each([
      {
        scenario: "the active note and its selection together",
        includeActiveNote: true,
        includeSelection: true,
      },
      {
        scenario: "the active note without a selection",
        includeActiveNote: true,
        includeSelection: false,
      },
      {
        scenario: "a selection without the active note",
        includeActiveNote: false,
        includeSelection: true,
      },
    ])(
      "sends $scenario as independent context https://github.com/Brevilabs/obsidian-copilot-private/issues/465",
      async ({ includeActiveNote, includeSelection }) => {
        const note = makeFile("Research.md");
        const selection: NoteSelectedTextContext = {
          id: "research-excerpt",
          sourceType: "note",
          noteTitle: "Research",
          notePath: note.path,
          content: "Compare the interview findings.",
          startLine: 3,
          endLine: 3,
        };
        mockSelectedTextContexts = includeSelection ? [selection] : [];
        const backend = {
          sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
          takeWithdrawnPrompts: () => [],
        } as unknown as AgentChatBackend;
        const app = {
          workspace: { getActiveFile: () => note },
        } as unknown as App;
        renderInput(backend, makeDraft({ includeActiveNote }), { app });

        fireEvent.click(screen.getByText("send"));

        await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
        expect(jest.mocked(backend.sendMessage).mock.calls[0][1]).toEqual({
          notes: includeActiveNote ? [note] : [],
          urls: [],
          selectedTextContexts: includeSelection ? [selection] : undefined,
          webTabs: undefined,
        });
      }
    );

    it("sends a web selection together with the active web tab https://github.com/Brevilabs/obsidian-copilot-private/issues/667", async () => {
      const selection: WebSelectedTextContext = {
        id: "video-excerpt",
        sourceType: "web",
        title: "Me at the zoo",
        url: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
        content: "really really long trunks",
      };
      const activeTab: WebTabContext = {
        url: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
        title: "Me at the zoo",
        isActive: true,
      };
      mockSelectedTextContexts = [selection];
      mockBuildWebTabsWithActiveSnapshot.mockImplementationOnce((_app, _tabs, includeActive) =>
        includeActive ? [activeTab] : []
      );
      const backend = {
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      renderInput(backend, makeDraft({ includeActiveWebTab: true }));

      fireEvent.click(screen.getByText("send"));

      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(jest.mocked(backend.sendMessage).mock.calls[0][1]).toEqual({
        notes: [],
        urls: [],
        selectedTextContexts: [selection],
        webTabs: [activeTab],
      });
    });

    it("hints at @ for context and / for commands, naming the agent when one is given (https://github.com/Brevilabs/obsidian-copilot-private/issues/588)", () => {
      const backend = { takeWithdrawnPrompts: () => [] } as unknown as AgentChatBackend;
      const { unmount } = renderInput(backend, makeDraft());
      expect(screen.getByTestId("placeholder").textContent).toBe(
        "Ask anything • @ to add context • / for commands"
      );
      unmount();

      renderInput(backend, makeDraft(), {
        placeholder: "Ask Coco anything • @ to add context • / for commands",
      });
      expect(screen.getByTestId("placeholder").textContent).toBe(
        "Ask Coco anything • @ to add context • / for commands"
      );
    });

    it("spaces the composer with the class it is given, and keeps that spacing while it is disabled", () => {
      const backend = { takeWithdrawnPrompts: () => [] } as unknown as AgentChatBackend;
      const { container, rerender } = renderInput(backend, makeDraft(), {
        className: "tw-mx-2 tw-mb-2",
      });
      expect(container.firstElementChild?.className).toBe("tw-mx-2 tw-mb-2");

      rerender(inputNode(backend, makeDraft(), { className: "tw-mx-2 tw-mb-2", disabled: true }));
      expect(container.firstElementChild?.className).toBe(
        "tw-mx-2 tw-mb-2 tw-pointer-events-none tw-opacity-50"
      );
    });

    it("sends text-only commands that expand to empty without an image-read error https://github.com/logancyang/obsidian-copilot/issues/2850", async () => {
      jest.mocked(expandCustomCommandPrefix).mockResolvedValueOnce({ text: "" });
      jest.mocked(Notice).mockClear();
      const backend = {
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      renderInput(backend, makeDraft({ input: "/empty" }));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(Notice).not.toHaveBeenCalled();
    });

    it.each(["", "   ", "Describe this"])(
      "sends image content with draft %p https://github.com/logancyang/obsidian-copilot/issues/2850",
      async (input) => {
        const backend = {
          sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
          cancel: jest.fn(),
          takeWithdrawnPrompts: () => [],
        } as unknown as AgentChatBackend;
        const draft = makeDraft({ input, images: [image] });
        renderInput(backend, draft);
        fireEvent.click(screen.getByText("send"));
        await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
        expect(jest.mocked(backend.sendMessage).mock.calls[0].slice(0, 3)).toEqual([
          input.trim(),
          undefined,
          [imageBlock],
        ]);
        expect(draft.resetCompose).toHaveBeenCalledTimes(1);
      }
    );

    it.each(["", "   "])(
      "does not send empty draft %p without images https://github.com/logancyang/obsidian-copilot/issues/2850",
      async (input) => {
        const backend = {
          sendMessage: jest.fn(),
          cancel: jest.fn(),
          takeWithdrawnPrompts: () => [],
        } as unknown as AgentChatBackend;
        const draft = makeDraft({ input });
        renderInput(backend, draft);
        await act(async () => fireEvent.click(screen.getByText("send")));
        expect(backend.sendMessage).not.toHaveBeenCalled();
        expect(draft.resetCompose).not.toHaveBeenCalled();
      }
    );

    it.each(["empty", "unreadable"])(
      "does not send or queue an image-only draft when its image is %s https://github.com/logancyang/obsidian-copilot/issues/2850",
      async (failure) => {
        jest.mocked(Notice).mockClear();
        const brokenImage = {
          type: "image/png",
          arrayBuffer: async () => {
            if (failure === "unreadable") throw new Error("Image read failed");
            return new ArrayBuffer(0);
          },
        } as File;
        const backend = {
          sendMessage: jest.fn(),
          cancel: jest.fn(),
          takeWithdrawnPrompts: () => [],
        } as unknown as AgentChatBackend;
        const draft = makeDraft({ input: "", images: [brokenImage], loading: true });
        renderInput(backend, draft);
        await act(async () => fireEvent.click(screen.getByText("send")));
        expect(backend.sendMessage).not.toHaveBeenCalled();
        expect(draft.setQueue).not.toHaveBeenCalled();
        expect(draft.setLoading).not.toHaveBeenCalled();
        expect(Notice).toHaveBeenCalledWith(
          "Could not read the attached images. Please attach them again."
        );
      }
    );

    it("keeps an image-only draft when the selected model lacks vision https://github.com/logancyang/obsidian-copilot/issues/2850", async () => {
      const backend = {
        sendMessage: jest.fn(),
        cancel: jest.fn(),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      const draft = makeDraft({ input: "", images: [image] });
      renderInput(backend, draft, {
        modelPickerOverride: {
          models: [{ name: "text-only", provider: "agent", enabled: true, capabilities: [] }],
          value: "text-only|agent",
          onChange: jest.fn(),
        },
      });
      await act(async () => fireEvent.click(screen.getByText("send")));
      expect(backend.sendMessage).not.toHaveBeenCalled();
      expect(draft.resetCompose).not.toHaveBeenCalled();
    });

    it("sends /compact without its image when the selected model lacks vision https://github.com/Brevilabs/obsidian-copilot-private/issues/634", async () => {
      const backend = {
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        cancel: jest.fn(),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      const draft = makeDraft({ input: "/compact", images: [image] });
      renderInput(backend, draft, {
        modelPickerOverride: {
          models: [{ name: "text-only", provider: "agent", enabled: true, capabilities: [] }],
          value: "text-only|agent",
          onChange: jest.fn(),
        },
      });
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(jest.mocked(backend.sendMessage).mock.calls[0][0]).toBe("/compact");
      expect(jest.mocked(backend.sendMessage).mock.calls[0][2]).toBeUndefined();
    });

    it("preserves a queued image-only follow-up through normal auto-send https://github.com/logancyang/obsidian-copilot/issues/2850", async () => {
      const { backend, getDraft, settleTurn } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      act(() => getDraft().setSelectedImages([image]));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(getDraft().queue).toHaveLength(1));
      expect(getDraft().queue[0]).toMatchObject({ text: "", promptContent: [imageBlock] });
      expect(getDraft().images).toHaveLength(0);

      await act(async () => settleTurn());

      expect(backend.sendMessage).toHaveBeenCalledTimes(2);
      expect(jest.mocked(backend.sendMessage).mock.calls[1].slice(0, 3)).toEqual([
        "",
        undefined,
        [imageBlock],
      ]);
      expect(getDraft().queue).toHaveLength(0);
      await act(async () => settleTurn());
    });
    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/974 returns a queued follow-up the chat refuses on auto-send to the composer once", async () => {
      const { backend, getDraft, settleTurn } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      act(() => getDraft().setInput("follow-up"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(getDraft().queue).toHaveLength(1));
      jest.mocked(backend.sendMessage).mockImplementationOnce(() => {
        throw new Error("Copilot Teammates is locked.");
      });

      await act(async () => settleTurn());

      expect(backend.sendMessage).toHaveBeenCalledTimes(2);
      expect(getDraft().queue).toHaveLength(0);
      expect(getDraft().input).toBe("follow-up");
    });
    it("returns queued follow-ups to the composer before cancellation settles the active turn https://github.com/Brevilabs/obsidian-copilot-private/issues/485", async () => {
      const { backend, getDraft, settleCancel } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      act(() => getDraft().setInput("queued follow-up"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(getDraft().queue).toHaveLength(1));

      await act(async () => fireEvent.click(screen.getByText("stop")));

      expect(backend.sendMessage).toHaveBeenCalledTimes(1);
      expect(getDraft().queue).toHaveLength(0);
      expect(getDraft().input).toBe("queued follow-up");
      expect(getDraft().loading).toBe(false);
      await act(async () => settleCancel());
    });

    it("joins several queued follow-ups ahead of text typed since they were queued https://github.com/Brevilabs/obsidian-copilot-private/issues/485", async () => {
      const { backend, getDraft, settleCancel } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      act(() => getDraft().setInput("first follow-up"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(getDraft().queue).toHaveLength(1));
      act(() => getDraft().setInput("second follow-up"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(getDraft().queue).toHaveLength(2));
      act(() => getDraft().setInput("still typing"));

      await act(async () => fireEvent.click(screen.getByText("stop")));

      expect(getDraft().input).toBe("first follow-up\n\nsecond follow-up\n\nstill typing");
      await act(async () => settleCancel());
    });

    it.each([
      { queued: ["/compact", "foo"], restored: "foo" },
      { queued: ["foo", "/compact", "bar"], restored: "foo\n\nbar" },
      { queued: ["/compact keep the API"], restored: "/compact keep the API" },
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/634 restores queue $queued as $restored, keeping /compact only when it was queued alone",
      async ({ queued, restored }) => {
        const { backend, getDraft, settleCancel } = setupCancellation();
        act(() => getDraft().setInput("first turn"));
        fireEvent.click(screen.getByText("send"));
        await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
        for (const [index, text] of queued.entries()) {
          act(() => getDraft().setInput(text));
          fireEvent.click(screen.getByText("send"));
          await waitFor(() => expect(getDraft().queue).toHaveLength(index + 1));
        }

        await act(async () => fireEvent.click(screen.getByText("stop")));

        expect(getDraft().input).toBe(restored);
        await act(async () => settleCancel());
      }
    );

    it("sends the chat's quotes and comments as the message's selected text and empties them from the draft https://github.com/Brevilabs/obsidian-copilot-private/issues/1045", async () => {
      const { backend, getDraft, settleCancel } = setupCancellation();
      act(() => {
        getDraft().setInput("");
        getDraft().setQuotes([QUOTE, COMMENT]);
      });

      fireEvent.click(screen.getByText("send"));

      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(jest.mocked(backend.sendMessage).mock.calls[0][1]?.selectedTextContexts).toEqual([
        QUOTE,
        COMMENT,
      ]);
      expect(getDraft().quotes).toEqual([]);
      await act(async () => settleCancel());
    });

    it("takes a quote off the draft when its badge is removed, keeping the others https://github.com/Brevilabs/obsidian-copilot-private/issues/1045", async () => {
      const { getDraft, settleCancel } = setupCancellation();
      act(() => getDraft().setQuotes([QUOTE, COMMENT]));

      fireEvent.click(screen.getByText(`remove ${QUOTE.content}`));

      expect(getDraft().quotes).toEqual([COMMENT]);
      await act(async () => settleCancel());
    });

    it("returns a queued follow-up's quotes and comments to the composer, unlike note selections https://github.com/Brevilabs/obsidian-copilot-private/issues/1045", async () => {
      const { backend, getDraft, settleCancel } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      act(() => {
        getDraft().setInput("and these");
        getDraft().setQuotes([COMMENT]);
      });
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(getDraft().queue).toHaveLength(1));
      expect(getDraft().quotes).toEqual([]);

      await act(async () => fireEvent.click(screen.getByText("stop")));

      expect(getDraft().quotes).toEqual([COMMENT]);
      await act(async () => settleCancel());
    });

    it("returns a queued follow-up's note quotes and their comments to the composer, but not the note selection that follows the editor https://github.com/Brevilabs/obsidian-copilot-private/issues/1099", async () => {
      const { backend, getDraft, settleCancel } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      mockSelectedTextContexts = [NOTE_SELECTION];
      act(() => {
        getDraft().setInput("and these");
        getDraft().setQuotes([NOTE_QUOTE, COMMENT]);
      });
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(getDraft().queue).toHaveLength(1));
      expect(getDraft().quotes).toEqual([]);

      await act(async () => fireEvent.click(screen.getByText("stop")));

      expect(getDraft().quotes).toEqual([NOTE_QUOTE, COMMENT]);
      await act(async () => settleCancel());
    });

    it("returns a queued follow-up's notes and images to the composer https://github.com/Brevilabs/obsidian-copilot-private/issues/485", async () => {
      const note = makeFile("Queued.md");
      const { backend, getDraft, settleCancel } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      act(() => {
        getDraft().setInput("look at this");
        getDraft().setContextNotes([note]);
        getDraft().setSelectedImages([image]);
      });
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(getDraft().queue).toHaveLength(1));
      expect(getDraft().contextNotes).toHaveLength(0);
      expect(getDraft().images).toHaveLength(0);

      await act(async () => fireEvent.click(screen.getByText("stop")));

      expect(getDraft().input).toBe("look at this");
      expect(getDraft().contextNotes).toEqual([note]);
      expect(getDraft().images).toHaveLength(1);
      expect(getDraft().images[0]).toMatchObject({ type: "image/png", size: 3 });
      await act(async () => settleCancel());
    });

    it("sends the folders attached to the draft as the message's context (https://github.com/logancyang/obsidian-copilot/issues/3858)", async () => {
      const backend = {
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      renderInput(backend, makeDraft({ contextFolders: ["Research/Pricing"] }));

      fireEvent.click(screen.getByText("send"));

      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(jest.mocked(backend.sendMessage).mock.calls[0][1]).toEqual({
        notes: [],
        urls: [],
        folders: ["Research/Pricing"],
      });
    });

    it.each([
      {
        attached: "an attached note",
        draft: { contextNotes: [makeFile("Research.md")] },
        selections: [] as SelectedTextContext[],
        context: { notes: [makeFile("Research.md")], urls: [] },
      },
      {
        attached: "a note selection",
        draft: {},
        selections: [
          {
            id: "excerpt",
            sourceType: "note",
            noteTitle: "Research",
            notePath: "Research.md",
            content: "Compare the interview findings.",
            startLine: 3,
            endLine: 3,
          },
        ] as SelectedTextContext[],
        context: {
          notes: [],
          urls: [],
          selectedTextContexts: [expect.objectContaining({ id: "excerpt" })],
        },
      },
    ])(
      "sends $attached with no typed text as a message of its own https://github.com/Brevilabs/obsidian-copilot-private/issues/1044",
      async ({ draft, selections, context }) => {
        mockSelectedTextContexts = selections;
        const backend = {
          sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
          takeWithdrawnPrompts: () => [],
        } as unknown as AgentChatBackend;
        renderInput(backend, makeDraft({ input: "", ...draft }));

        fireEvent.click(screen.getByText("send"));

        await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
        expect(jest.mocked(backend.sendMessage).mock.calls[0][0]).toBe("");
        expect(jest.mocked(backend.sendMessage).mock.calls[0][1]).toEqual(context);
      }
    );

    it.each([
      { only: "the active note", button: "send", draft: { includeActiveNote: true } },
      { only: "the active web tab", button: "send", draft: { includeActiveWebTab: true } },
      { only: "an attached web tab", button: "send with web tab", draft: {} },
    ])(
      "sends nothing from an empty draft whose only context is $only https://github.com/Brevilabs/obsidian-copilot-private/issues/1044",
      ({ button, draft: overrides }) => {
        mockActiveFile = makeFile("Open.md");
        const backend = {
          sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
          takeWithdrawnPrompts: () => [],
        } as unknown as AgentChatBackend;
        const draft = makeDraft({ input: "", ...overrides });
        renderInput(backend, draft);
        jest.mocked(expandCustomCommandPrefix).mockClear();

        fireEvent.click(screen.getByText(button));

        expect(expandCustomCommandPrefix).not.toHaveBeenCalled();
        expect(backend.sendMessage).not.toHaveBeenCalled();
      }
    );

    it("sends each agent the text @-mentions, other than the chat's own, as the message's context (https://github.com/Brevilabs/obsidian-copilot-private/issues/947)", async () => {
      const backend = {
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      render(
        <ChatAgentsContext.Provider value={{ agents: THREE_AGENTS, self: "coco" }}>
          {inputNode(backend, makeDraft({ input: "@Maya and @Coco, is this too long?" }))}
        </ChatAgentsContext.Provider>
      );

      fireEvent.click(screen.getByText("send"));

      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(jest.mocked(backend.sendMessage).mock.calls[0][1]).toEqual({
        notes: [],
        urls: [],
        agents: ["Maya"],
      });
    });

    it("sends the notes and folders mentioned in the text with the attached ones, each once (https://github.com/Brevilabs/obsidian-copilot-private/issues/932)", async () => {
      const attached = makeFile("Attached.md");
      const mentioned = makeFile("Mentioned.md");
      mockMentionedNotes = [attached, mentioned];
      const backend = {
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      renderInput(backend, makeDraft({ contextNotes: [attached], contextFolders: ["Research"] }));

      fireEvent.click(screen.getByText("send with mentions"));

      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(jest.mocked(backend.sendMessage).mock.calls[0][1]).toEqual({
        notes: [attached, mentioned],
        urls: [],
        folders: ["Research", "Daily"],
      });
    });

    it("sends the active note as context when the text mentions it and its badge is off (https://github.com/Brevilabs/obsidian-copilot-private/issues/932)", async () => {
      const note = makeFile("Research.md");
      const backend = {
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      const app = { workspace: { getActiveFile: () => note } } as unknown as App;
      renderInput(backend, makeDraft({ input: "Summarize {activeNote}" }), { app });

      fireEvent.click(screen.getByText("send"));

      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(jest.mocked(backend.sendMessage).mock.calls[0][1]?.notes).toEqual([note]);
    });

    it("returns the folders of queued follow-ups to the composer, each once (https://github.com/logancyang/obsidian-copilot/issues/3858)", async () => {
      const { backend, getDraft, settleCancel } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      for (const [text, folders] of [
        ["look in here", ["Research"]],
        ["and here", ["Research", "Daily"]],
      ] as const) {
        act(() => {
          getDraft().setInput(text);
          getDraft().setContextFolders([...folders]);
        });
        fireEvent.click(screen.getByText("send"));
      }
      await waitFor(() => expect(getDraft().queue).toHaveLength(2));
      expect(getDraft().contextFolders).toEqual([]);

      await act(async () => fireEvent.click(screen.getByText("stop")));

      expect(getDraft().contextFolders).toEqual(["Research", "Daily"]);
      await act(async () => settleCancel());
    });

    it("returns messages the agent never read to the composer ahead of the draft, combined in send order with their notes and images (https://github.com/Brevilabs/obsidian-copilot-private/issues/747)", () => {
      const note = makeFile("Steer.md");
      const queued: QueuedPrompt[] = [
        { id: "a", text: "first", context: { notes: [note], urls: [] } },
        {
          id: "b",
          text: "second",
          promptContent: [{ type: "image", mimeType: "image/png", data: "AQID" }],
        },
      ];
      let withdrawn: readonly QueuedPrompt[] = [];
      const backend = {
        sendMessage: jest.fn(),
        cancel: jest.fn(),
        takeWithdrawnPrompts: jest.fn(() => {
          const taken = withdrawn;
          withdrawn = [];
          return taken;
        }),
      } as unknown as AgentChatBackend;
      const store = new AgentInputDraftStore(
        { vault: { on: () => ({}) }, workspace: { getActiveFile: () => null } } as unknown as App,
        () => true
      );
      let draft!: AgentInputDraftControls;
      function Composer({ queuedPrompts }: { queuedPrompts: readonly QueuedPrompt[] }) {
        draft = useAgentInputDrafts({ store, chatInputId: "input-1" });
        return inputNode(backend, draft, { queuedPrompts });
      }
      const view = render(<Composer queuedPrompts={queued} />);
      act(() => draft.setInput("current draft"));

      withdrawn = queued;
      view.rerender(<Composer queuedPrompts={[]} />);

      expect(draft.input).toBe("first\n\nsecond\n\ncurrent draft");
      expect(draft.contextNotes).toEqual([note]);
      expect(draft.images[0]).toMatchObject({ name: "queued-image-1.png" });
    });

    it("restores resolved commands and prepends queued images before draft images https://github.com/Brevilabs/obsidian-copilot-private/issues/485", async () => {
      const { getDraft, settleCancel } = setupCancellation();
      act(() => {
        getDraft().setLoading(true);
        getDraft().setInput("current draft");
        getDraft().setSelectedImages([image]);
        getDraft().setQueue([
          {
            id: "one",
            rawInput: "first",
            text: "first",
            context: {
              notes: [],
              urls: [],
              webTabs: [{ url: "https://example.com/report", title: "Report" }],
            },
          },
          {
            id: "two",
            rawInput: "/review",
            text: "Review the changes",
            promptContent: [{ type: "image", mimeType: "image/png", data: "BAUG" }],
          },
        ]);
      });
      await act(async () => fireEvent.click(screen.getByText("stop")));
      expect(getDraft().input).toBe("first\n\nReview the changes\n\ncurrent draft");
      expect(getDraft().images[0]).toMatchObject({ name: "queued-image-1.png" });
      expect(getDraft().images[1]).toBe(image);
      expect(mockPrependContent).toHaveBeenLastCalledWith("first\n\nReview the changes", [
        { url: "https://example.com/report", title: "Report" },
      ]);
      await act(async () => settleCancel());
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/667 restores a queued snapshot of the current page as the Active Web Tab badge instead of a second fixed badge", async () => {
      const current: WebTabContext = { url: "https://example.com/current", title: "Current" };
      const other: WebTabContext = { url: "https://example.com/other", title: "Other" };
      mockActiveWebTab = current;
      const { getDraft, settleCancel } = setupCancellation();
      act(() => {
        getDraft().setLoading(true);
        getDraft().setIncludeActiveWebTab(false);
        getDraft().setQueue([
          {
            id: "one",
            rawInput: "follow-up",
            text: "follow-up",
            context: { notes: [], urls: [], webTabs: [{ ...current, isActive: true }, other] },
          },
        ]);
      });

      await act(async () => fireEvent.click(screen.getByText("stop")));

      expect(mockPrependContent).toHaveBeenLastCalledWith("follow-up", [other]);
      expect(getDraft().includeActiveWebTab).toBe(true);
      await act(async () => settleCancel());
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/670 restores a queued copy of the active note as the Active Note badge instead of a second fixed badge", async () => {
      const active = makeFile("Active.md");
      const other = makeFile("Other.md");
      mockActiveFile = active;
      const { getDraft, settleCancel } = setupCancellation();
      act(() => {
        getDraft().setLoading(true);
        getDraft().setIncludeActiveNote(false);
        getDraft().setQueue([
          {
            id: "one",
            rawInput: "follow-up",
            text: "follow-up",
            context: { notes: [active, other], urls: [], webTabs: [] },
          },
        ]);
      });

      await act(async () => fireEvent.click(screen.getByText("stop")));

      expect(getDraft().contextNotes).toEqual([other]);
      expect(getDraft().includeActiveNote).toBe(true);
      await act(async () => settleCancel());
    });

    it("keeps a subsequent turn running when the previous cancellation resolves https://github.com/Brevilabs/obsidian-copilot-private/issues/365", async () => {
      const { backend, getDraft, settleCancel } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      await act(async () => fireEvent.click(screen.getByText("stop")));
      act(() => getDraft().setInput("new turn after Stop"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(2));
      expect(getDraft().loading).toBe(true);

      await act(async () => settleCancel());

      expect(getDraft().loading).toBe(true);
    });
    it("returns queued follow-ups to the composer but keeps the active turn running when cancellation fails https://github.com/Brevilabs/obsidian-copilot-private/issues/365 https://github.com/Brevilabs/obsidian-copilot-private/issues/485", async () => {
      const { backend, getDraft, settleTurn } = setupCancellation();
      jest.mocked(backend.cancel).mockRejectedValueOnce(new Error("Cancellation failed"));
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      act(() => getDraft().setInput("queued follow-up"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(getDraft().queue).toHaveLength(1));

      await act(async () => fireEvent.click(screen.getByText("stop")));

      expect(getDraft().queue).toHaveLength(0);
      expect(getDraft().input).toBe("queued follow-up");
      expect(getDraft().loading).toBe(true);
      await act(async () => settleTurn());
      expect(getDraft().loading).toBe(false);
      expect(backend.sendMessage).toHaveBeenCalledTimes(1);
    });

    it("sends queued follow-ups when the active turn finishes normally", async () => {
      const { backend, getDraft, settleTurn } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      act(() => getDraft().setInput("queued follow-up"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(getDraft().queue).toHaveLength(1));

      await act(async () => settleTurn());

      expect(backend.sendMessage).toHaveBeenCalledTimes(2);
      expect(getDraft().queue).toHaveLength(0);
      expect(getDraft().loading).toBe(true);
      await act(async () => settleTurn());
      expect(getDraft().loading).toBe(false);
    });
    it.each([
      {
        scenario: "a queued follow-up before it",
        queued: ["foo", "/compact"],
        firstBatch: "foo",
        secondBatch: "/compact",
      },
      {
        scenario: "a queued follow-up after it",
        queued: ["/compact", "foo"],
        firstBatch: "/compact",
        secondBatch: "foo",
      },
      {
        scenario: "arguments",
        queued: ["/compact keep the API"],
        firstBatch: "/compact keep the API",
        secondBatch: null,
      },
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/634 sends a queued /compact with $scenario as its own turn",
      async ({ queued, firstBatch, secondBatch }) => {
        const { backend, getDraft, settleTurn } = setupCancellation();
        act(() => getDraft().setInput("first turn"));
        fireEvent.click(screen.getByText("send"));
        await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
        for (const [index, text] of queued.entries()) {
          act(() => getDraft().setInput(text));
          fireEvent.click(screen.getByText("send"));
          await waitFor(() => expect(getDraft().queue).toHaveLength(index + 1));
        }

        await act(async () => settleTurn());

        const sentTexts = () => jest.mocked(backend.sendMessage).mock.calls.map((call) => call[0]);
        expect(sentTexts().slice(1)).toEqual([firstBatch]);
        expect(getDraft().queue).toHaveLength(secondBatch === null ? 0 : 1);
        if (secondBatch !== null) {
          await act(async () => settleTurn());
          expect(sentTexts().slice(1)).toEqual([firstBatch, secondBatch]);
          expect(getDraft().queue).toHaveLength(0);
        }
        await act(async () => settleTurn());
      }
    );

    it("joins queued follow-ups that surround no /compact into one turn", async () => {
      const { backend, getDraft, settleTurn } = setupCancellation();
      act(() => getDraft().setInput("first turn"));
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      for (const [index, text] of ["foo", "bar"].entries()) {
        act(() => getDraft().setInput(text));
        fireEvent.click(screen.getByText("send"));
        await waitFor(() => expect(getDraft().queue).toHaveLength(index + 1));
      }

      await act(async () => settleTurn());

      expect(jest.mocked(backend.sendMessage).mock.calls[1][0]).toBe("foo\n\nbar");
      await act(async () => settleTurn());
    });

    it("regression: clears draft.loading when the turn resolves after the composer unmounted", async () => {
      let resolveTurn!: () => void;
      const turn = new Promise<void>((resolve) => {
        resolveTurn = resolve;
      });
      const backend = {
        sendMessage: jest.fn(() => ({ turn })),
        cancel: jest.fn(),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      const draft = makeDraft();

      const { unmount } = renderInput(backend, draft);
      fireEvent.click(screen.getByText("send"));

      await waitFor(() => expect(draft.setLoading).toHaveBeenCalledWith(true));
      expect(backend.sendMessage).toHaveBeenCalledTimes(1);

      unmount();

      await act(async () => {
        resolveTurn();
        await turn;
      });

      await waitFor(() => expect(draft.setLoading).toHaveBeenCalledWith(false));
    });

    it("clears input-scoped context only when the logical chat input changes", () => {
      const clearSelection = jest.requireMock("@/selection/selectionStore")
        .clearSelection as jest.Mock;
      clearSelection.mockClear();
      const backend = {
        sendMessage: jest.fn(),
        cancel: jest.fn(),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      const draft = makeDraft();
      const view = renderInput(backend, draft);

      view.rerender(inputNode(backend, draft, { chatInputId: "input-1" }));
      expect(clearSelection).not.toHaveBeenCalled();
      view.rerender(inputNode(backend, draft, { chatInputId: "input-2" }));
      expect(clearSelection).toHaveBeenCalledTimes(1);
    });

    it("shows the running state while a plan-approved turn continues after the composer send settles (https://github.com/Brevilabs/obsidian-copilot-private/issues/41)", () => {
      const backend = {
        sendMessage: jest.fn(),
        cancel: jest.fn(),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      const draft = makeDraft({ loading: false });
      const view = renderInput(backend, draft, { isLoading: true, isReplyRunning: true });

      expect(screen.getByTestId("generating-state").textContent).toBe("running");
      view.rerender(inputNode(backend, draft, { isLoading: false, isReplyRunning: false }));
      expect(screen.getByTestId("generating-state").textContent).toBe("idle");
    });

    const makeBackend = () =>
      ({
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        cancel: jest.fn(),
        takeWithdrawnPrompts: () => [],
      }) as unknown as AgentChatBackend;

    const enqueuedItem = (setQueue: jest.Mock) => {
      const updater = setQueue.mock.calls[0][0] as (q: readonly unknown[]) => { id: string }[];
      return updater([])[0];
    };

    it("queues the message instead of sending it while a turn is in flight", async () => {
      const backend = makeBackend();
      const draft = makeDraft({ loading: true });

      renderInput(backend, draft);
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(draft.setQueue).toHaveBeenCalled());

      expect(backend.sendMessage).not.toHaveBeenCalled();
      expect(enqueuedItem(draft.setQueue as jest.Mock).id).toMatch(/^queued-/);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 hands a message sent while the agent works straight to a backend that takes mid-turn input, instead of holding it", async () => {
      const backend = makeBackend();
      const draft = makeDraft({ input: "only the first two", loading: true });

      renderInput(backend, draft, { acceptsMidTurnMessages: true });
      fireEvent.click(screen.getByText("send"));

      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(jest.mocked(backend.sendMessage).mock.calls[0][0]).toBe("only the first two");
      expect(jest.mocked(backend.sendMessage).mock.calls[0]).toHaveLength(3);
      expect(draft.setQueue).not.toHaveBeenCalled();
      expect(draft.setLoading).not.toHaveBeenCalled();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/747 returns a message the session refuses while the agent works to the composer and says it failed", async () => {
      jest.mocked(Notice).mockClear();
      const backend = {
        sendMessage: jest.fn(() => {
          throw new Error("Session is closed");
        }),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      let draft!: AgentInputDraftControls;
      const store = new AgentInputDraftStore(
        { vault: { on: () => ({}) }, workspace: { getActiveFile: () => null } } as unknown as App,
        () => true
      );
      function Composer() {
        draft = useAgentInputDrafts({ store, chatInputId: "input-1" });
        return inputNode(backend, draft, { isLoading: true, acceptsMidTurnMessages: true });
      }
      render(<Composer />);
      act(() => draft.setInput("keep this text"));

      fireEvent.click(screen.getByText("send"));

      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(Notice).toHaveBeenCalledWith("Failed to send message. Please try again.");
      expect(draft.input).toBe("keep this text");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/974 returns a message the chat refuses when idle, such as one to a locked teammate, to the composer with its notes and says it failed", async () => {
      jest.mocked(Notice).mockClear();
      const note = makeFile("Research.md");
      const backend = {
        sendMessage: jest.fn(() => {
          throw new Error("Copilot Teammates is locked.");
        }),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      let draft!: AgentInputDraftControls;
      const store = new AgentInputDraftStore(
        { vault: { on: () => ({}) }, workspace: { getActiveFile: () => null } } as unknown as App,
        () => true
      );
      function Composer() {
        draft = useAgentInputDrafts({ store, chatInputId: "input-1" });
        return inputNode(backend, draft);
      }
      render(<Composer />);
      act(() => {
        draft.setInput("keep this text");
        draft.setContextNotes([note]);
      });

      fireEvent.click(screen.getByText("send"));

      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(Notice).toHaveBeenCalledWith("Failed to send message. Please try again.");
      expect(draft.input).toBe("keep this text");
      expect(draft.contextNotes).toEqual([note]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/788 shows Stop only while the main reply runs, not while the chat waits on background subagents", () => {
      const draft = makeDraft({ loading: false });
      const backend = makeBackend();

      const { rerender } = render(
        inputNode(backend, draft, { isLoading: true, isReplyRunning: false })
      );
      expect(screen.getByTestId("generating-state").textContent).toBe("idle");

      rerender(inputNode(backend, draft, { isLoading: true, isReplyRunning: true }));
      expect(screen.getByTestId("generating-state").textContent).toBe("running");
    });

    it.each([
      { scenario: "/compact", input: "/compact" },
      { scenario: "anything while the chat is starting", input: "hello", isStarting: true },
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/509 holds $scenario until the agent finishes, even on a backend that takes mid-turn input",
      async ({ input, isStarting = false }) => {
        const backend = makeBackend();
        const draft = makeDraft({ input, loading: true });

        renderInput(backend, draft, { acceptsMidTurnMessages: true, isStarting });
        fireEvent.click(screen.getByText("send"));

        await waitFor(() => expect(draft.setQueue).toHaveBeenCalled());
        expect(backend.sendMessage).not.toHaveBeenCalled();
      }
    );

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 keeps held messages back until every message already handed to the agent has reached it", async () => {
      const backend = makeBackend();
      const held = { id: "queued-1", text: "/compact", rawInput: "/compact" };
      const queued = { id: "steer", text: "only the first two" };

      const { rerender } = renderInput(backend, makeDraft({ queue: [held] }), {
        queuedPrompts: [queued],
        acceptsMidTurnMessages: true,
      });
      expect(backend.sendMessage).not.toHaveBeenCalled();

      rerender(
        inputNode(backend, makeDraft({ queue: [held] }), {
          queuedPrompts: [],
          acceptsMidTurnMessages: true,
        })
      );

      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      expect(jest.mocked(backend.sendMessage).mock.calls[0][0]).toBe("/compact");
    });

    it("queues a message behind a plan-approved turn even after draft loading clears (https://github.com/Brevilabs/obsidian-copilot-private/issues/41)", async () => {
      const backend = makeBackend();
      const draft = makeDraft({ loading: false });

      renderInput(backend, draft, { isLoading: true });
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(draft.setQueue).toHaveBeenCalled());

      expect(backend.sendMessage).not.toHaveBeenCalled();
      expect(enqueuedItem(draft.setQueue as jest.Mock).id).toMatch(/^queued-/);
    });

    it("keeps queued images when the active model is known not to support vision", async () => {
      const backend = makeBackend();
      const draft = makeDraft({
        queue: [
          {
            id: "q1",
            text: "describe this",
            rawInput: "describe this",
            promptContent: [{ type: "image", mimeType: "image/png", data: "AA==" }],
          },
        ],
      });

      renderInput(backend, draft, {
        modelPickerOverride: {
          models: [
            {
              name: "text-only",
              provider: "agent",
              enabled: true,
              capabilities: [],
            },
          ],
          value: "text-only|agent",
          onChange: jest.fn(),
        },
      });
      await act(async () => {});

      expect(backend.sendMessage).not.toHaveBeenCalled();
      expect(draft.setQueue).not.toHaveBeenCalled();
    });

    it("regression: clears the composer before awaiting attached-image conversion (#211)", async () => {
      let resolveRead!: (buf: ArrayBuffer) => void;
      const slowImage = {
        type: "image/png",
        arrayBuffer: () =>
          new Promise<ArrayBuffer>((resolve) => {
            resolveRead = resolve;
          }),
      } as unknown as File;

      const backend = {
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        cancel: jest.fn(),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      const draft = makeDraft({ images: [slowImage] });

      renderInput(backend, draft);
      fireEvent.click(screen.getByText("send"));

      await waitFor(() => expect(draft.resetCompose).toHaveBeenCalledTimes(1));
      expect(backend.sendMessage).not.toHaveBeenCalled();

      await act(async () => {
        resolveRead(new ArrayBuffer(1));
        await Promise.resolve();
      });
      await waitFor(() => expect(backend.sendMessage).toHaveBeenCalledTimes(1));
      const promptContent = (backend.sendMessage as jest.Mock).mock.calls[0][2];
      expect(promptContent).toHaveLength(1);
      expect(promptContent[0].type).toBe("image");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/908 returns a message and its image to the chat's draft, ahead of anything typed since, instead of sending it to a chat that moved to another agent while the image was read", async () => {
      let resolveRead!: (buf: ArrayBuffer) => void;
      const slowImage = {
        type: "image/png",
        arrayBuffer: () =>
          new Promise<ArrayBuffer>((resolve) => {
            resolveRead = resolve;
          }),
      } as unknown as File;
      const backend = {
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        cancel: jest.fn(),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      const draft = makeDraft({ input: "What was the codeword?", images: [slowImage] });
      let moved = false;

      renderInput(backend, draft, { hasChatMovedFrom: (from) => moved && from === backend });
      fireEvent.click(screen.getByText("send"));
      await waitFor(() => expect(draft.resetCompose).toHaveBeenCalledTimes(1));
      moved = true;
      resolveRead(new Uint8Array([1, 2, 3]).buffer);

      await waitFor(() => expect(draft.setInput).toHaveBeenCalledTimes(1));
      const restoreText = (draft.setInput as jest.Mock).mock.calls[0][0];
      const restoreImages = (draft.setSelectedImages as jest.Mock).mock.calls[0][0];
      expect(restoreText("typed meanwhile")).toBe("What was the codeword?\n\ntyped meanwhile");
      expect(restoreImages([])).toEqual([slowImage]);
      expect(backend.sendMessage).not.toHaveBeenCalled();
    });

    it("drops a send when the composer is disabled (orphaned project)", async () => {
      const backend = {
        sendMessage: jest.fn(() => ({ turn: Promise.resolve() })),
        cancel: jest.fn(),
        takeWithdrawnPrompts: () => [],
      } as unknown as AgentChatBackend;
      const draft = makeDraft();

      renderInput(backend, draft, { disabled: true });
      fireEvent.click(screen.getByText("send"));
      await act(async () => {});

      expect(backend.sendMessage).not.toHaveBeenCalled();
      expect(draft.setLoading).not.toHaveBeenCalledWith(true);
      expect(draft.resetCompose).not.toHaveBeenCalled();
    });
  });
});
