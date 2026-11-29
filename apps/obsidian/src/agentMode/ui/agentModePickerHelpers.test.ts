import { buildAgentModePicker } from "./agentModePickerHelpers";
import type { CommandResult } from "@copilot/protocol/commands";
import type { ChatModeState } from "@copilot/protocol/session";
import { Notice } from "obsidian";

jest.mock("obsidian", () => ({
  Notice: jest.fn(),
  Modal: class {},
  App: class {},
}));

const MODES: ChatModeState = {
  current: "default",
  options: [
    { value: "default", label: "Default" },
    { value: "plan", label: "Plan" },
  ],
};

function answering(result: CommandResult) {
  return jest.fn(async () => result);
}

describe("agentModePickerHelpers", () => {
  describe("buildAgentModePicker()", () => {
    it("offers the chat's modes with its current one selected", () => {
      const picker = buildAgentModePicker({
        mode: MODES,
        canSwitchMode: null,
        command: answering({ ok: true }),
      });

      expect(picker).toMatchObject({ value: "default", options: MODES.options, disabled: false });
    });

    it("shows no picker for a chat that reports no modes, as while it starts", () => {
      expect(
        buildAgentModePicker({ mode: null, canSwitchMode: null, command: answering({ ok: true }) })
      ).toBeNull();
    });

    it("disables the picker only when the chat says it cannot switch mode", () => {
      const disabled = (canSwitchMode: boolean | null) =>
        buildAgentModePicker({ mode: MODES, canSwitchMode, command: answering({ ok: true }) })
          ?.disabled;

      expect([disabled(false), disabled(true), disabled(null)]).toEqual([true, false, false]);
    });

    it("asks the chat to switch to the chosen mode", () => {
      const command = answering({ ok: true });

      buildAgentModePicker({ mode: MODES, canSwitchMode: true, command })?.onChange("plan");

      expect(command).toHaveBeenCalledWith({ name: "selectMode", mode: "plan" });
    });

    it.each<[string, CommandResult, string[]]>([
      [
        "a switch the agent cannot make",
        { ok: false, code: "unsupported", message: "x" },
        ["This agent doesn't support switching mode switching."],
      ],
      [
        "a switch that failed",
        { ok: false, code: "failed", message: "x" },
        ["Failed to switch mode. Check the Copilot log for details."],
      ],
      ["a mode the host no longer offers", { ok: false, code: "invalid", message: "x" }, []],
      ["a client closed with the plugin", { ok: false, code: "disconnected", message: "x" }, []],
      ["a switch that happened", { ok: true }, []],
    ])("shows the notice the desktop showed for %s", async (_case, result, notices) => {
      const command = answering(result);
      jest.mocked(Notice).mockClear();

      buildAgentModePicker({ mode: MODES, canSwitchMode: true, command })?.onChange("plan");
      await command.mock.results[0].value;

      expect(jest.mocked(Notice).mock.calls.map(([text]) => text)).toEqual(notices);
    });
  });
});
