import { DEFAULT_SETTINGS } from "@/constants";
import { settingsAtom, settingsStore } from "@/settings/model";
import { openCopilotSettings } from "@/settings/openSettings";
import { BasicSettings } from "@/settings/v2/components/BasicSettings";
import { playNotificationSound } from "@/utils/notificationSound";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Notice, type App } from "obsidian";
import React from "react";

jest.mock("@/settings/v2/components/PlusSettings", () => ({
  PlusSettings: ({ onSeeFeatures }: { onSeeFeatures?: () => void }) => (
    <button type="button" onClick={onSeeFeatures}>
      See Plus features
    </button>
  ),
}));

jest.mock("@/settings/v2/components/AgentSettings", () => ({
  AgentSettings: () => <div data-testid="agents-section">agents</div>,
}));

jest.mock("@/settings/v2/components/QuickChatPanel", () => ({
  QuickChatPanel: () => <div>Quick Chat panel</div>,
}));

jest.mock("@/utils/notificationSound", () => ({ playNotificationSound: jest.fn() }));

const isDesktopRuntime = jest.fn<boolean, []>().mockReturnValue(true);
jest.mock("@/utils/desktopRuntime", () => ({ isDesktopRuntime: () => isDesktopRuntime() }));

jest.mock("@/context", () => {
  const app = {
    vault: { configDir: ".vault-config", getMarkdownFiles: () => [] },
    setting: { close: jest.fn() },
  };
  return {
    // eslint-disable-next-line @eslint-react/hooks-extra/no-unnecessary-use-prefix -- mocks the real hook; name must match the export
    useApp: () => app,
  };
});

const openAgentsFile = jest.fn<Promise<void>, unknown[]>().mockResolvedValue(undefined);
const readAgentsFile = jest.fn<Promise<string>, unknown[]>().mockResolvedValue("");
const writeAgentsFile = jest.fn<Promise<void>, unknown[]>().mockResolvedValue(undefined);
jest.mock("@/instructions/agentsFile", () => ({
  openAgentsFile: (...a: unknown[]): Promise<void> => openAgentsFile(...a),
  readAgentsFile: (...a: unknown[]): Promise<string> => readAgentsFile(...a),
  writeAgentsFile: (...a: unknown[]): Promise<void> => writeAgentsFile(...a),
}));

const applyCopilotRootChange = jest.fn<Promise<void>, unknown[]>().mockResolvedValue(undefined);
const copilotRootContainsNotes = jest.fn<boolean, unknown[]>().mockReturnValue(false);
const findCopilotRootFileConflict = jest.fn<string | null, unknown[]>().mockReturnValue(null);
jest.mock("@/settings/copilotRootChange", () => ({
  applyCopilotRootChange: (...a: unknown[]) => applyCopilotRootChange(...a),
  copilotRootContainsNotes: (...a: unknown[]) => copilotRootContainsNotes(...a),
  findCopilotRootFileConflict: (...a: unknown[]) => findCopilotRootFileConflict(...a),
}));

let capturedOnConfirm: (() => void) | null = null;
let capturedConfirmButtonText = "";
const modalCtor = jest.fn((onConfirm: () => void, confirmButtonText: string) => {
  capturedOnConfirm = onConfirm;
  capturedConfirmButtonText = confirmButtonText;
});
jest.mock("@/components/modals/ConfirmModal", () => ({
  ConfirmModal: class {
    open = jest.fn();
    constructor(
      _app: unknown,
      onConfirm: () => void,
      _content: unknown,
      _title: string,
      confirmButtonText: string
    ) {
      modalCtor(onConfirm, confirmButtonText);
    }
  },
}));

const rowOf = (title: string) =>
  within(screen.getByText(title, { selector: "div" }).parentElement!.parentElement!);

const applyFolder = () =>
  fireEvent.click(rowOf("Copilot folder location").getByRole("button", { name: "Apply" }));

const applyTemplate = (template: string) => {
  fireEvent.change(screen.getByRole("textbox", { name: "Chat note name template" }), {
    target: { value: template },
  });
  fireEvent.click(rowOf("Chat note name template").getByRole("button", { name: "Apply" }));
};

describe("BasicSettings", () => {
  describe("BasicSettings()", () => {
    beforeEach(() => {
      jest.clearAllMocks();
      capturedOnConfirm = null;
      capturedConfirmButtonText = "";
      settingsStore.set(settingsAtom, { ...DEFAULT_SETTINGS, copilotFolder: "copilot" });
      copilotRootContainsNotes.mockReturnValue(false);
      findCopilotRootFileConflict.mockReturnValue(null);
      isDesktopRuntime.mockReturnValue(true);
    });

    it("hands the license card its link to the Plus features (https://github.com/Brevilabs/obsidian-copilot-private/issues/1194)", async () => {
      const onSeePlusFeatures = jest.fn();
      render(<BasicSettings onSeePlusFeatures={onSeePlusFeatures} />);
      await screen.findByTestId("agents-section");

      fireEvent.click(screen.getByRole("button", { name: "See Plus features" }));
      expect(onSeePlusFeatures).toHaveBeenCalledTimes(1);
    });

    it("puts the Agents section above General so setup comes before preferences", async () => {
      render(<BasicSettings />);
      const agents = await screen.findByTestId("agents-section");
      const general = screen.getByText("General");
      expect(
        agents.compareDocumentPosition(general) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it("scrolls once to Enable tab management when settings open at it, after the agents above it show (https://github.com/Brevilabs/obsidian-copilot-private/issues/1200)", async () => {
      const scrolledTo: { text: string | null; agentsShown: boolean }[] = [];
      HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
        scrolledTo.push({
          text: this.textContent,
          agentsShown: screen.queryByTestId("agents-section") !== null,
        });
      };
      const settingsApp = { setting: { open: jest.fn(), openTabById: jest.fn() } };
      openCopilotSettings(settingsApp as unknown as App, window, "basic", "enableTabManagement");

      const { unmount } = render(<BasicSettings />);
      await screen.findByTestId("agents-section");
      const expected = [
        { text: "Enable tab managementShow a tab for each open chat.", agentsShown: true },
      ];
      await waitFor(() => expect(scrolledTo).toEqual(expected));

      unmount();
      render(<BasicSettings />);
      await screen.findByTestId("agents-section");
      expect(scrolledTo).toEqual(expected);
    });

    it("shows Quick Chat settings beside the desktop agent notice on mobile (https://github.com/Brevilabs/obsidian-copilot-private/issues/373)", async () => {
      isDesktopRuntime.mockReturnValue(false);
      render(<BasicSettings />);
      expect(screen.getByText("Agent settings are available on desktop.")).not.toBeNull();
      expect(screen.queryByTestId("agents-section")).toBeNull();
      expect(screen.getByText("Quick Chat")).not.toBeNull();
      expect(screen.getByText("Quick Chat panel")).not.toBeNull();
      expect(screen.getByText("General")).not.toBeNull();
      expect(screen.queryByText("Notification")).toBeNull();
    });

    it("lists the General settings with the choices first, then the switches, then saving and instructions (https://github.com/Brevilabs/obsidian-copilot-private/issues/1200)", async () => {
      render(<BasicSettings />);
      await screen.findByRole("textbox", { name: "Custom instructions" });
      const titles = [
        "Open plugin in",
        "Send shortcut",
        "Enable tab management",
        "Auto-attach active note",
        "Note selection toolbar",
        "Notification",
        "Sound",
        "Autosave chats as Markdown",
        "Chat note name template",
        "Copilot folder location",
        "Custom instructions",
      ];
      const shown = Array.from(document.querySelectorAll("div"), (el) => el.textContent ?? "");
      expect([...new Set(shown.filter((text) => titles.includes(text)))]).toEqual(titles);
    });

    it("mutes the chime when Notification is turned off, and hides the sound choice", () => {
      render(<BasicSettings />);

      fireEvent.click(rowOf("Notification").getByRole("switch"));

      expect(settingsStore.get(settingsAtom).agentMode.notificationSound).toBe(false);
      expect(screen.queryByText("Sound")).toBeNull();
    });

    it("plays a sound as soon as one is picked, and remembers the pick", () => {
      render(<BasicSettings />);

      fireEvent.change(rowOf("Sound").getByRole("combobox"), { target: { value: "doorbell" } });

      expect(settingsStore.get(settingsAtom).agentMode.notificationSoundId).toBe("doorbell");
      expect(playNotificationSound).toHaveBeenCalledWith("doorbell");
    });

    it("saves a chat note name template that has the date, time and topic", () => {
      render(<BasicSettings />);
      applyTemplate("{$topic} {$date} {$time}");
      expect(settingsStore.get(settingsAtom).defaultConversationNoteName).toBe(
        "{$topic} {$date} {$time}"
      );
    });

    it("keeps the saved chat note name template when a required part is missing", () => {
      render(<BasicSettings />);
      applyTemplate("{$topic}");
      expect(settingsStore.get(settingsAtom).defaultConversationNoteName).toBe(
        DEFAULT_SETTINGS.defaultConversationNoteName
      );
      expect(Notice).toHaveBeenCalledWith(expect.stringContaining("{$date}, {$time}"), 4000);
    });

    it("turns on tab management from its switch under General, which starts off (https://github.com/Brevilabs/obsidian-copilot-private/issues/1162)", () => {
      render(<BasicSettings />);
      expect(settingsStore.get(settingsAtom).enableTabManagement).toBe(false);

      fireEvent.click(rowOf("Enable tab management").getByRole("switch"));

      expect(settingsStore.get(settingsAtom).enableTabManagement).toBe(true);
    });

    it("turns off active-note auto-attach from its switch (https://github.com/logancyang/obsidian-copilot/issues/3663)", () => {
      render(<BasicSettings />);

      fireEvent.click(rowOf("Auto-attach active note").getByRole("switch"));

      expect(settingsStore.get(settingsAtom).autoAttachActiveNote).toBe(false);
    });

    it("turns off the note selection toolbar from its switch (https://github.com/Brevilabs/obsidian-copilot-private/issues/1105)", () => {
      render(<BasicSettings />);

      fireEvent.click(rowOf("Note selection toolbar").getByRole("switch"));

      expect(settingsStore.get(settingsAtom).noteSelectionToolbar).toBe(false);
    });

    it("binds the Copilot folder input to the persisted root", () => {
      render(<BasicSettings />);
      expect(screen.getByLabelText<HTMLInputElement>("Copilot folder").value).toBe("copilot");
    });

    it("rejects an invalid root on Apply without opening the confirm modal", () => {
      render(<BasicSettings />);
      fireEvent.change(screen.getByLabelText("Copilot folder"), { target: { value: "../escape" } });
      applyFolder();
      expect(Notice).toHaveBeenCalledTimes(1);
      expect(modalCtor).not.toHaveBeenCalled();
      expect(applyCopilotRootChange).not.toHaveBeenCalled();
    });

    it("rejects a root inside the vault's active config directory", () => {
      render(<BasicSettings />);
      fireEvent.change(screen.getByLabelText("Copilot folder"), {
        target: { value: ".vault-config/plugins" },
      });
      applyFolder();

      expect(Notice).toHaveBeenCalledTimes(1);
      expect(modalCtor).not.toHaveBeenCalled();
      expect(applyCopilotRootChange).not.toHaveBeenCalled();
    });

    it("rejects a root whose path is occupied by an existing file without opening the confirm modal", () => {
      findCopilotRootFileConflict.mockReturnValue("ai.txt");
      render(<BasicSettings />);
      fireEvent.change(screen.getByLabelText("Copilot folder"), { target: { value: "ai.txt" } });
      applyFolder();
      expect(Notice).toHaveBeenCalledTimes(1);
      expect(modalCtor).not.toHaveBeenCalled();
      expect(applyCopilotRootChange).not.toHaveBeenCalled();
    });

    it("opens a warning confirmation for a root that already contains Markdown", () => {
      copilotRootContainsNotes.mockReturnValue(true);
      render(<BasicSettings />);
      fireEvent.change(screen.getByLabelText("Copilot folder"), { target: { value: "existing" } });
      applyFolder();

      expect(modalCtor).toHaveBeenCalledTimes(1);
      expect(capturedConfirmButtonText).toBe("Use folder");
      expect(applyCopilotRootChange).not.toHaveBeenCalled();

      capturedOnConfirm?.();
      expect(applyCopilotRootChange).toHaveBeenCalledWith(expect.anything(), "existing");
    });

    it("still warns when the non-empty folder is a previously used Copilot root", () => {
      settingsStore.set(settingsAtom, {
        ...DEFAULT_SETTINGS,
        copilotFolder: "copilot",
        copilotRootHistory: ["copilot", "old-root"],
      });
      copilotRootContainsNotes.mockReturnValue(true);
      render(<BasicSettings />);
      fireEvent.change(screen.getByLabelText("Copilot folder"), { target: { value: "old-root" } });
      applyFolder();

      expect(copilotRootContainsNotes).toHaveBeenCalledWith(expect.anything(), "old-root");
      expect(modalCtor).toHaveBeenCalledTimes(1);
      expect(capturedConfirmButtonText).toBe("Use folder");
    });

    it("opens the confirm modal for a valid new root and applies the change on confirm", () => {
      render(<BasicSettings />);
      fireEvent.change(screen.getByLabelText("Copilot folder"), { target: { value: "ai" } });
      applyFolder();
      expect(modalCtor).toHaveBeenCalledTimes(1);
      expect(capturedConfirmButtonText).toBe("Change folder");
      expect(applyCopilotRootChange).not.toHaveBeenCalled();

      capturedOnConfirm?.();
      expect(applyCopilotRootChange).toHaveBeenCalledWith(expect.anything(), "ai");
    });

    it("does nothing when Apply is pressed with the current root unchanged", () => {
      render(<BasicSettings />);
      applyFolder();
      expect(modalCtor).not.toHaveBeenCalled();
      expect(applyCopilotRootChange).not.toHaveBeenCalled();
    });

    it("opens a blank vault AGENTS.md, never seeded from a Chat prompt", async () => {
      render(<BasicSettings />);
      fireEvent.click(await screen.findByRole("button", { name: /Open AGENTS.md/ }));
      await waitFor(() => expect(openAgentsFile).toHaveBeenCalledWith(expect.anything(), ""));
    });

    it("lands a pending edit before opening the file, so the open cannot race the save", async () => {
      render(<BasicSettings />);
      const editor = await screen.findByRole("textbox", { name: "Custom instructions" });
      fireEvent.change(editor, { target: { value: "Always cite." } });

      fireEvent.click(screen.getByRole("button", { name: /Open AGENTS.md/ }));

      await waitFor(() => expect(openAgentsFile).toHaveBeenCalledWith(expect.anything(), ""));
      expect(writeAgentsFile).toHaveBeenCalledWith(expect.anything(), "", "Always cite.");
      expect(writeAgentsFile.mock.invocationCallOrder[0]).toBeLessThan(
        openAgentsFile.mock.invocationCallOrder[0]
      );
    });

    it("shows what the vault AGENTS.md already says, so editing starts from the real file", async () => {
      readAgentsFile.mockResolvedValue("Cite every source.");
      render(<BasicSettings />);
      const editor = await screen.findByRole<HTMLTextAreaElement>("textbox", {
        name: "Custom instructions",
      });
      expect(editor.value).toBe("Cite every source.");
      expect(readAgentsFile).toHaveBeenCalledWith(expect.anything(), "");
    });

    it("saves an edit back to the vault AGENTS.md once typing settles", async () => {
      jest.useFakeTimers();
      try {
        render(<BasicSettings />);
        const editor = await screen.findByRole("textbox", { name: "Custom instructions" });
        fireEvent.change(editor, { target: { value: "Always cite." } });

        expect(writeAgentsFile).not.toHaveBeenCalled();
        await act(async () => {
          jest.advanceTimersByTime(1000);
        });

        expect(writeAgentsFile).toHaveBeenCalledWith(expect.anything(), "", "Always cite.");
      } finally {
        jest.useRealTimers();
      }
    });

    it("queues instruction writes so a slow save cannot land after — and overwrite — a newer one", async () => {
      jest.useFakeTimers();
      try {
        let settleFirst!: () => void;
        writeAgentsFile.mockImplementationOnce(
          () =>
            new Promise<void>((resolve) => {
              settleFirst = resolve;
            })
        );
        render(<BasicSettings />);
        const editor = await screen.findByRole("textbox", { name: "Custom instructions" });

        fireEvent.change(editor, { target: { value: "First" } });
        await act(async () => {
          jest.advanceTimersByTime(1000);
        });
        expect(writeAgentsFile).toHaveBeenCalledTimes(1);

        fireEvent.change(editor, { target: { value: "Second" } });
        await act(async () => {
          jest.advanceTimersByTime(1000);
        });
        expect(writeAgentsFile).toHaveBeenCalledTimes(1);

        settleFirst();
        await act(async () => {
          await Promise.resolve();
        });

        expect(writeAgentsFile).toHaveBeenCalledTimes(2);
        expect(writeAgentsFile).toHaveBeenLastCalledWith(expect.anything(), "", "Second");
      } finally {
        jest.useRealTimers();
      }
    });

    it("does not lose a pending edit when the tab closes mid-sentence", async () => {
      jest.useFakeTimers();
      try {
        const { unmount } = render(<BasicSettings />);
        const editor = await screen.findByRole("textbox", { name: "Custom instructions" });
        fireEvent.change(editor, { target: { value: "Half a thou" } });
        unmount();
        await act(async () => {
          await Promise.resolve();
        });

        expect(writeAgentsFile).toHaveBeenCalledWith(expect.anything(), "", "Half a thou");
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
